import { Injectable } from '@nestjs/common';
import { InventoryStockBucket, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdjustStockDto,
  BalancesQueryDto,
  CreateBatchDto,
  CreateGrantDto,
  CreateProductDto,
  CreatePushcartDto,
  CreateStockBalanceDto,
  CreateWarehouseAssignmentDto,
  CreateWarehouseDto,
  MovementsQueryDto,
} from './dto/inventory.dto';
import { assertInventoryAdministrator } from './inventory-admin-authority';
import { InventoryAssignmentProvisioningService } from './inventory-assignment-provisioning.service';
import { InventoryGrantProvisioningService } from './inventory-grant-provisioning.service';
import { InventoryTransactionService } from './inventory-transaction.service';

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly txService: InventoryTransactionService,
    private readonly grantProvisioning: InventoryGrantProvisioningService,
    private readonly assignmentProvisioning: InventoryAssignmentProvisioningService,
  ) {}

  private parseDate(value: string): Date {
    const parsed = new Date(value);
    if (!Number.isFinite(parsed.getTime())) {
      throw new Error('INVENTORY_INVALID_DATE');
    }
    return parsed;
  }

  private async runSerializableWithRetry<T>(
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.$transaction(work, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          maxWait: 5000,
          timeout: 10000,
        });
      } catch (error) {
        const retryable =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          (error.code === 'P2034' ||
            (error.code === 'P2010' && error.meta?.code === '40001'));
        if (retryable && attempt < 2) {
          continue;
        }
        throw error;
      }
    }

    throw new Error('INVENTORY_RETRY_EXHAUSTED');
  }

  async myAssignments(userId: string) {
    const now = new Date();
    const [riderAssignments, warehouseAssignments] = await Promise.all([
      this.prisma.riderPushcartAssignment.findMany({
        where: {
          riderUserId: userId,
          revokedAt: null,
          startsAt: { lte: now },
          OR: [{ endsAt: null }, { endsAt: { gt: now } }],
          rider: { isActive: true },
          pushcart: { isActive: true },
        },
        select: {
          id: true,
          startsAt: true,
          endsAt: true,
          pushcart: {
            select: {
              id: true,
              code: true,
              name: true,
              inventoryLocation: { select: { id: true } },
            },
          },
        },
        orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
      }),
      this.prisma.warehouseStaffAssignment.findMany({
        where: {
          userId,
          revokedAt: null,
          startsAt: { lte: now },
          OR: [{ endsAt: null }, { endsAt: { gt: now } }],
          user: { isActive: true },
          warehouse: { isActive: true },
        },
        select: {
          id: true,
          startsAt: true,
          endsAt: true,
          warehouse: {
            select: {
              id: true,
              code: true,
              name: true,
              inventoryLocation: { select: { id: true } },
            },
          },
        },
        orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
      }),
    ]);
    return { riderAssignments, warehouseAssignments };
  }

  listProducts() {
    return this.prisma.product.findMany({ orderBy: { sku: 'asc' } });
  }

  createProduct(dto: CreateProductDto) {
    return this.prisma.product.create({
      data: {
        sku: dto.sku.trim(),
        name: dto.name.trim(),
        baseUnit: dto.baseUnit.trim(),
      },
    });
  }

  listWarehouses() {
    return this.prisma.warehouse.findMany({
      include: { inventoryLocation: true },
      orderBy: { code: 'asc' },
    });
  }

  createWarehouse(dto: CreateWarehouseDto) {
    return this.prisma.$transaction(async (tx) => {
      const warehouse = await tx.warehouse.create({
        data: { code: dto.code.trim(), name: dto.name.trim() },
      });
      const inventoryLocation = await tx.inventoryLocation.create({
        data: { warehouseId: warehouse.id },
      });
      return { ...warehouse, inventoryLocation };
    });
  }

  listPushcarts() {
    return this.prisma.pushcart.findMany({
      include: { inventoryLocation: true },
      orderBy: { code: 'asc' },
    });
  }

  createPushcart(dto: CreatePushcartDto) {
    return this.prisma.$transaction(async (tx) => {
      const pushcart = await tx.pushcart.create({
        data: { code: dto.code.trim(), name: dto.name.trim() },
      });
      const inventoryLocation = await tx.inventoryLocation.create({
        data: { pushcartId: pushcart.id },
      });
      return { ...pushcart, inventoryLocation };
    });
  }

  listLocations() {
    return this.prisma.inventoryLocation.findMany({
      include: { warehouse: true, pushcart: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  listBatches() {
    return this.prisma.inventoryBatch.findMany({
      include: { product: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  createBatch(dto: CreateBatchDto) {
    return this.prisma.inventoryBatch.create({
      data: {
        productId: dto.productId.toLowerCase(),
        batchCode: dto.batchCode.trim(),
        expiresAt: dto.expiresAt ? this.parseDate(dto.expiresAt) : null,
      },
      include: { product: true },
    });
  }

  listBalances(query: BalancesQueryDto) {
    const where: Prisma.StockBalanceWhereInput = {};
    if (query.locationId) {
      where.locationId = query.locationId.toLowerCase();
    }
    if (query.warehouseId) {
      where.location = { warehouseId: query.warehouseId.toLowerCase() };
    }
    if (query.productId) {
      where.batch = { productId: query.productId.toLowerCase() };
    }

    return this.prisma.stockBalance.findMany({
      where,
      include: {
        location: { include: { warehouse: true, pushcart: true } },
        batch: { include: { product: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: query.limit ?? 50,
    });
  }

  createInitialBalance(dto: CreateStockBalanceDto) {
    return this.prisma.stockBalance.create({
      data: {
        locationId: dto.locationId.toLowerCase(),
        batchId: dto.batchId.toLowerCase(),
        bucket: dto.bucket ?? InventoryStockBucket.AVAILABLE,
        quantityOnHand: 0,
        quantityHeld: 0,
      },
      include: {
        location: { include: { warehouse: true, pushcart: true } },
        batch: { include: { product: true } },
      },
    });
  }

  listMovements(query: MovementsQueryDto) {
    const where: Prisma.StockMovementWhereInput = {};
    if (query.balanceId) {
      where.balanceId = query.balanceId.toLowerCase();
    }
    if (query.locationId) {
      where.balance = { locationId: query.locationId.toLowerCase() };
    }

    return this.prisma.stockMovement.findMany({
      where,
      include: {
        actor: { select: { id: true, fullName: true, email: true } },
        balance: {
          include: {
            location: { include: { warehouse: true, pushcart: true } },
            batch: { include: { product: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: query.limit ?? 50,
    });
  }

  adjustStock(actorUserId: string, dto: AdjustStockDto) {
    return this.txService.adjustExistingBalance({
      operationKey: dto.operationKey.trim(),
      balanceId: dto.balanceId.toLowerCase(),
      deltaOnHand: dto.deltaOnHand,
      deltaHeld: dto.deltaHeld,
      reason: dto.reason.trim(),
      actorUserId,
    });
  }

  listGrants() {
    return this.prisma.inventoryPermissionGrant.findMany({
      include: {
        user: {
          select: { id: true, fullName: true, email: true, isActive: true },
        },
        grantedBy: { select: { id: true, fullName: true, email: true } },
        location: { include: { warehouse: true, pushcart: true } },
      },
      orderBy: { grantedAt: 'desc' },
      take: 100,
    });
  }

  createGrant(issuerUserId: string, dto: CreateGrantDto) {
    return this.grantProvisioning.createAdjustmentGrant({
      issuerUserId,
      subjectUserId: dto.subjectUserId,
      locationId: dto.locationId,
      startsAt: this.parseDate(dto.startsAt),
      endsAt: dto.endsAt ? this.parseDate(dto.endsAt) : null,
      reason: dto.reason,
    });
  }

  revokeGrant(issuerUserId: string, grantId: string) {
    const normalizedId = grantId.toLowerCase();
    return this.runSerializableWithRetry(async (tx) => {
      await assertInventoryAdministrator(tx, issuerUserId);

      const existing = await tx.inventoryPermissionGrant.findUnique({
        where: { id: normalizedId },
        select: { id: true, userId: true, revokedAt: true },
      });
      if (!existing) {
        throw new Error('INVENTORY_GRANT_NOT_FOUND');
      }

      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "users"
        WHERE "id" = ${existing.userId}::uuid
        FOR UPDATE
      `;

      const locked = await tx.inventoryPermissionGrant.findUnique({
        where: { id: normalizedId },
        select: { id: true, revokedAt: true },
      });
      if (!locked) {
        throw new Error('INVENTORY_GRANT_NOT_FOUND');
      }
      if (locked.revokedAt) {
        throw new Error('INVENTORY_GRANT_ALREADY_REVOKED');
      }

      return tx.inventoryPermissionGrant.update({
        where: { id: normalizedId },
        data: { revokedAt: new Date() },
      });
    });
  }

  listWarehouseAssignments() {
    return this.prisma.warehouseStaffAssignment.findMany({
      include: {
        user: {
          select: { id: true, fullName: true, email: true, isActive: true },
        },
        assignedBy: { select: { id: true, fullName: true, email: true } },
        warehouse: true,
      },
      orderBy: { startsAt: 'desc' },
      take: 100,
    });
  }

  createWarehouseAssignment(
    issuerUserId: string,
    dto: CreateWarehouseAssignmentDto,
  ) {
    return this.assignmentProvisioning.createWarehouseAssignment({
      issuerUserId,
      subjectUserId: dto.subjectUserId,
      warehouseId: dto.warehouseId,
      startsAt: this.parseDate(dto.startsAt),
      endsAt: dto.endsAt ? this.parseDate(dto.endsAt) : null,
    });
  }

  revokeWarehouseAssignment(issuerUserId: string, assignmentId: string) {
    const normalizedId = assignmentId.toLowerCase();
    return this.runSerializableWithRetry(async (tx) => {
      await assertInventoryAdministrator(tx, issuerUserId);

      const existing = await tx.warehouseStaffAssignment.findUnique({
        where: { id: normalizedId },
        select: { id: true, userId: true, revokedAt: true },
      });
      if (!existing) {
        throw new Error('INVENTORY_ASSIGNMENT_NOT_FOUND');
      }

      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "users"
        WHERE "id" = ${existing.userId}::uuid
        FOR UPDATE
      `;

      const locked = await tx.warehouseStaffAssignment.findUnique({
        where: { id: normalizedId },
        select: { id: true, revokedAt: true },
      });
      if (!locked) {
        throw new Error('INVENTORY_ASSIGNMENT_NOT_FOUND');
      }
      if (locked.revokedAt) {
        throw new Error('INVENTORY_ASSIGNMENT_ALREADY_REVOKED');
      }

      return tx.warehouseStaffAssignment.update({
        where: { id: normalizedId },
        data: { revokedAt: new Date() },
      });
    });
  }
}
