import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { assertInventoryAdministrator } from './inventory-admin-authority';

const UUID =
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type CreateAdjustmentGrant = {
  // Trusted internal/session identity only. Never accept from a request body.
  issuerUserId: string;
  subjectUserId: string;
  locationId: string;
  startsAt: Date;
  endsAt: Date | null;
  reason: string;
};

@Injectable()
export class InventoryGrantProvisioningService {
  constructor(private readonly prisma: PrismaService) {}

  async createAdjustmentGrant(command: CreateAdjustmentGrant) {
    const { startsAt, endsAt, reason } = command;

    if (
      typeof command.issuerUserId !== 'string' ||
      typeof command.subjectUserId !== 'string' ||
      typeof command.locationId !== 'string' ||
      !UUID.test(command.issuerUserId) ||
      !UUID.test(command.subjectUserId) ||
      !UUID.test(command.locationId) ||
      !(startsAt instanceof Date) ||
      !Number.isFinite(startsAt.getTime()) ||
      (endsAt !== null && (
        !(endsAt instanceof Date) ||
        !Number.isFinite(endsAt.getTime()) ||
        endsAt <= startsAt
      )) ||
      typeof reason !== 'string' ||
      !reason.trim() ||
      reason.length > 500
    ) {
      throw new Error('INVENTORY_GRANT_INVALID_COMMAND');
    }

    const issuerUserId = command.issuerUserId.toLowerCase();
    const subjectUserId = command.subjectUserId.toLowerCase();
    const locationId = command.locationId.toLowerCase();

    // Administrative self-provisioning is prohibited.
    if (issuerUserId === subjectUserId) {
      throw new Error('INVENTORY_ADMIN_SELF_GRANT_DENIED');
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            // Lock issuer + ADMIN assignment within this transaction.
            await assertInventoryAdministrator(tx, issuerUserId);

            // Stable coordination row. Competes with the FOR SHARE
            // held by InventoryTransactionService.
            const subjects = await tx.$queryRaw<
              Array<{ id: string }>
            >`
              SELECT "id"
              FROM "users"
              WHERE "id" = ${subjectUserId}::uuid
                AND "is_active" = TRUE
              FOR UPDATE
            `;

            if (subjects.length !== 1) {
              throw new Error('INVENTORY_GRANT_SUBJECT_DENIED');
            }

            const location =
              await tx.inventoryLocation.findUnique({
                where: { id: locationId },
                select: {
                  warehouseId: true,
                  pushcartId: true,
                  warehouse: {
                    select: { isActive: true },
                  },
                },
              });

            if (
              !location?.warehouseId ||
              location.pushcartId ||
              !location.warehouse?.isActive
            ) {
              throw new Error('INVENTORY_GRANT_SCOPE_DENIED');
            }

            // Lock active warehouse to coordinate with future deactivation.
            const lockedWarehouses = await tx.$queryRaw<
              Array<{ id: string }>
            >`
              SELECT "id"
              FROM "warehouses"
              WHERE "id" = ${location.warehouseId}::uuid
                AND "is_active" = TRUE
              FOR SHARE
            `;

            if (lockedWarehouses.length !== 1) {
              throw new Error('INVENTORY_GRANT_SCOPE_DENIED');
            }

            // Half-open interval overlap:
            // existing.start < new.end AND
            // existing.end > new.start.
            const overlap =
              await tx.inventoryPermissionGrant.findFirst({
                where: {
                  userId: subjectUserId,
                  action: 'STOCK_ADJUSTMENT',
                  locationId,
                  revokedAt: null,
                  ...(endsAt === null
                    ? {}
                    : { grantedAt: { lt: endsAt } }),
                  OR: [
                    { expiresAt: null },
                    { expiresAt: { gt: startsAt } },
                  ],
                },
                select: { id: true },
              });

            if (overlap) {
              throw new Error('INVENTORY_GRANT_INTERVAL_OVERLAP');
            }

            return tx.inventoryPermissionGrant.create({
              data: {
                userId: subjectUserId,
                action: 'STOCK_ADJUSTMENT',
                locationId,
                grantedById: issuerUserId,
                grantedAt: startsAt,
                expiresAt: endsAt,
                reason: reason.trim(),
              },
            });
          },
          {
            isolationLevel:
              Prisma.TransactionIsolationLevel.Serializable,
            maxWait: 5000,
            timeout: 10000,
          },
        );
      } catch (error) {
        const retryable =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          (
            error.code === 'P2034' ||
            (
              error.code === 'P2010' &&
              error.meta?.code === '40001'
            )
          );

        if (retryable && attempt < 2) {
          continue;
        }

        throw error;
      }
    }

    throw new Error('INVENTORY_GRANT_RETRY_EXHAUSTED');
  }
}
