import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { assertInventoryAdministrator } from './inventory-admin-authority';

const UUID =
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type CreateWarehouseAssignment = {
  issuerUserId: string;
  subjectUserId: string;
  warehouseId: string;
  startsAt: Date;
  endsAt: Date | null;
};

@Injectable()
export class InventoryAssignmentProvisioningService {
  constructor(private readonly prisma: PrismaService) {}

  async createWarehouseAssignment(
    command: CreateWarehouseAssignment,
  ) {
    const { startsAt, endsAt } = command;

    if (
      typeof command.issuerUserId !== 'string' ||
      typeof command.subjectUserId !== 'string' ||
      typeof command.warehouseId !== 'string' ||
      !UUID.test(command.issuerUserId) ||
      !UUID.test(command.subjectUserId) ||
      !UUID.test(command.warehouseId) ||
      !(startsAt instanceof Date) ||
      !Number.isFinite(startsAt.getTime()) ||
      (endsAt !== null && (
        !(endsAt instanceof Date) ||
        !Number.isFinite(endsAt.getTime()) ||
        endsAt <= startsAt
      ))
    ) {
      throw new Error('INVENTORY_ASSIGNMENT_INVALID_COMMAND');
    }

    const issuerUserId = command.issuerUserId.toLowerCase();
    const subjectUserId = command.subjectUserId.toLowerCase();
    const warehouseId = command.warehouseId.toLowerCase();

    if (issuerUserId === subjectUserId) {
      throw new Error('INVENTORY_ADMIN_SELF_ASSIGNMENT_DENIED');
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            // 1. Verify administrator authority.
            await assertInventoryAdministrator(
              tx,
              issuerUserId,
            );

            // 2. Lock target user.
            // Coordinates with stock authorization and
            // other administrative provisioning operations.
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
              throw new Error(
                'INVENTORY_ASSIGNMENT_SUBJECT_DENIED',
              );
            }

            // 3. Lock and validate active warehouse.
            const warehouses = await tx.$queryRaw<
              Array<{ id: string }>
            >`
              SELECT "id"
              FROM "warehouses"
              WHERE "id" = ${warehouseId}::uuid
                AND "is_active" = TRUE
              FOR SHARE
            `;

            if (warehouses.length !== 1) {
              throw new Error(
                'INVENTORY_ASSIGNMENT_WAREHOUSE_DENIED',
              );
            }

            // 4. Reject overlapping unrevoked intervals.
            const overlap =
              await tx.warehouseStaffAssignment.findFirst({
                where: {
                  userId: subjectUserId,
                  warehouseId,
                  revokedAt: null,
                  ...(endsAt === null
                    ? {}
                    : { startsAt: { lt: endsAt } }),
                  OR: [
                    { endsAt: null },
                    { endsAt: { gt: startsAt } },
                  ],
                },
                orderBy: { id: 'asc' },
                select: { id: true },
              });

            if (overlap) {
              throw new Error(
                'INVENTORY_ASSIGNMENT_INTERVAL_OVERLAP',
              );
            }

            // 5. Persist assignment with administrator identity.
            return tx.warehouseStaffAssignment.create({
              data: {
                userId: subjectUserId,
                warehouseId,
                assignedById: issuerUserId,
                startsAt,
                endsAt,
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

    throw new Error(
      'INVENTORY_ASSIGNMENT_RETRY_EXHAUSTED',
    );
  }
}
