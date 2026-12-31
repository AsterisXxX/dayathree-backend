import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  buildCatalogEligibility,
  findEligibleCatalogPushcarts,
} from './catalog-eligibility.engine';

interface RequestedMenuItem {
  sku: string;
  qty: number;
}

@Injectable()
export class MenuService {
  private readonly logger = new Logger(MenuService.name);

  constructor(private readonly prisma: PrismaService) {}

  private async readCatalog() {
    return this.prisma.$transaction(
      async (tx) => {
        const now = new Date();

        const products = await tx.product.findMany({
          where: { isActive: true },
          orderBy: [
            { category: 'asc' },
            { name: 'asc' },
            { id: 'asc' },
          ],
          select: {
            id: true,
            sku: true,
            name: true,
            category: true,
            price: true,
            baseUnit: true,
            isActive: true,
          },
        });

        const pushcarts = await tx.pushcart.findMany({
          select: {
            id: true,
            code: true,
            isActive: true,
          },
        });

        // Do not filter out inactive riders or carts before
        // overlap detection in the eligibility engine.
        const assignments =
          await tx.riderPushcartAssignment.findMany({
            where: {
              revokedAt: null,
              startsAt: { lte: now },
              OR: [
                { endsAt: null },
                { endsAt: { gt: now } },
              ],
            },
            select: {
              id: true,
              riderUserId: true,
              pushcartId: true,
              startsAt: true,
              endsAt: true,
              revokedAt: true,
              rider: {
                select: {
                  isActive: true,
                  roles: {
                    select: {
                      role: {
                        select: { code: true },
                      },
                    },
                  },
                },
              },
            },
          });

        const balances = await tx.stockBalance.findMany({
          where: {
            location: {
              pushcartId: { not: null },
            },
            batch: {
              productId: {
                in: products.map((product) => product.id),
              },
            },
          },
          select: {
            id: true,
            locationId: true,
            batchId: true,
            bucket: true,
            quantityOnHand: true,
            quantityHeld: true,
            location: {
              select: {
                pushcartId: true,
                warehouseId: true,
              },
            },
            batch: {
              select: {
                productId: true,
                expiresAt: true,
              },
            },
          },
        });

        const eligibility = buildCatalogEligibility({
          now,
          activeProductIds: products.map((p) => p.id),
          pushcarts,
          assignments: assignments.map((row) => ({
            id: row.id,
            riderUserId: row.riderUserId,
            pushcartId: row.pushcartId,
            startsAt: row.startsAt,
            endsAt: row.endsAt,
            revokedAt: row.revokedAt,
            riderActive: row.rider.isActive,
            riderRoles: row.rider.roles.map(
              (entry) => entry.role.code,
            ),
          })),
          balances: balances.map((row) => ({
            id: row.id,
            locationId: row.locationId,
            batchId: row.batchId,
            bucket: row.bucket,
            quantityOnHand: row.quantityOnHand,
            quantityHeld: row.quantityHeld,
            pushcartId: row.location.pushcartId,
            warehouseId: row.location.warehouseId,
            productId: row.batch.productId,
            expiresAt: row.batch.expiresAt,
          })),
        });

        return {
          snapshotAt: now.toISOString(),
          products,
          eligibility,
        };
      },
      {
        isolationLevel:
          Prisma.TransactionIsolationLevel.RepeatableRead,
      },
    );
  }

  private reportDiagnostics(
    diagnostics: {
      ambiguousAssignments: number;
      invalidAssignments: number;
      duplicateBalances: number;
    },
  ): void {
    if (
      diagnostics.ambiguousAssignments > 0 ||
      diagnostics.invalidAssignments > 0 ||
      diagnostics.duplicateBalances > 0
    ) {
      this.logger.warn(
        `Catalog integrity exclusions: ${JSON.stringify(diagnostics)}`,
      );
    }
  }

  async listActiveMenu() {
    const snapshot = await this.readCatalog();

    this.reportDiagnostics(snapshot.eligibility.diagnostics);

    return {
      snapshotAt: snapshot.snapshotAt,
      businessDate: snapshot.eligibility.businessDate,
      availabilityScope: 'ELIGIBLE_PUSHCARTS',
      items: snapshot.products.map((product) => {
        const availableQuantity =
          snapshot.eligibility.quantities.get(product.id) ?? 0;

        return {
          ...product,
          availableQuantity,
          isAvailable: availableQuantity > 0,
        };
      }),
    };
  }

  async listEligiblePushcarts(
    items: readonly RequestedMenuItem[],
  ) {
    const snapshot = await this.readCatalog();

    this.reportDiagnostics(snapshot.eligibility.diagnostics);

    const productsBySku = new Map(
      snapshot.products.map((product) => [
        product.sku,
        product.id,
      ]),
    );

    const demand = items.map((item) => {
      const productId = productsBySku.get(item.sku);

      if (!productId) {
        throw new BadRequestException(
          'Unknown or inactive product SKU',
        );
      }

      return { productId, qty: item.qty };
    });

    return {
      snapshotAt: snapshot.snapshotAt,
      eligiblePushcarts: findEligibleCatalogPushcarts(
        snapshot.eligibility,
        demand,
      ),
    };
  }
}
