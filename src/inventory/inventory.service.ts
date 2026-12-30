import { randomUUID } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import type { InventoryTransferService } from './inventory-transfer.service';
import {
  ApproveRefillRequestDto,
  CreateRefillRequestDto,
  RejectRefillRequestDto,
} from './dto/refill-request.dto';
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

  private async getActiveWarehouseForActor(actorUserId: string) {
    const now = new Date();
    const assignment = await this.prisma.warehouseStaffAssignment.findFirst({
      where: {
        userId: actorUserId,
        revokedAt: null,
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      },
      select: { warehouseId: true },
      orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
    });
    if (!assignment) return null;
    return this.prisma.warehouse.findFirst({
      where: { id: assignment.warehouseId, isActive: true },
      include: { inventoryLocation: true },
    });
  }

  private async getActivePushcartForActor(actorUserId: string) {
    const now = new Date();
    const assignment = await this.prisma.riderPushcartAssignment.findFirst({
      where: {
        riderUserId: actorUserId,
        revokedAt: null,
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
        rider: { isActive: true },
        pushcart: { isActive: true },
      },
      select: {
        pushcart: {
          select: { id: true, code: true, name: true },
        },
      },
      orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
    });
    return assignment?.pushcart ?? null;
  }

  private async resolveRefillItems(
    rawItems: Array<{ productName: string; quantity: number }>,
  ) {
    const products = await this.prisma.product.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
    });
    const byName = new Map<string, { id: string; name: string }>();
    for (const prod of products) {
      byName.set(prod.name.toLowerCase().trim(), prod);
    }
    const merged = new Map<
      string,
      { productId: string; productName: string; quantity: number }
    >();
    for (const line of rawItems) {
      const prod = byName.get(line.productName.toLowerCase().trim());
      if (!prod || !Number.isSafeInteger(line.quantity) || line.quantity <= 0) {
        throw new Error('INVALID_INVENTORY_COMMAND');
      }
      const prev = merged.get(prod.id);
      if (prev) {
        prev.quantity += line.quantity;
      } else {
        merged.set(prod.id, {
          productId: prod.id,
          productName: prod.name,
          quantity: line.quantity,
        });
      }
    }
    if (merged.size === 0) throw new Error('INVALID_INVENTORY_COMMAND');
    return Array.from(merged.values());
  }

  private async fetchRefillRow(id: string) {
    const row = await this.prisma.refillRequest.findUnique({
      where: { id },
      include: {
        rider: {
          select: { fullName: true },
        },
        pushcart: {
          select: { code: true, name: true },
        },
        transfer: {
          select: { status: true },
        },
      },
    });

    if (!row) return null;

    const { rider, pushcart, transfer, ...data } = row;

    return {
      ...data,
      riderName: rider.fullName,
      pushcartCode: pushcart.code,
      pushcartName: pushcart.name,
      transferStatus: transfer?.status ?? null,
    };
  }

  async listRefillRequests(actorUserId: string, kind?: string) {
    const cleanKind =
      kind === 'REFILL' || kind === 'TOMORROW' ? kind : undefined;
    const wh = await this.getActiveWarehouseForActor(actorUserId);
    let pushcartId: string | undefined;

    if (!wh) {
      const cart = await this.getActivePushcartForActor(actorUserId);
      if (!cart) throw new Error('INVENTORY_PERMISSION_DENIED');
      pushcartId = cart.id;
    }

    const records = await this.prisma.refillRequest.findMany({
      where: {
        ...(cleanKind ? { kind: cleanKind } : {}),
        ...(pushcartId ? { pushcartId } : {}),
      },
      include: {
        rider: { select: { fullName: true } },
        pushcart: { select: { code: true, name: true } },
        transfer: { select: { status: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const rows = records.map((row) => {
      const { rider, pushcart, transfer, ...data } = row;
      return {
        ...data,
        riderName: rider.fullName,
        pushcartCode: pushcart.code,
        pushcartName: pushcart.name,
        transferStatus: transfer?.status ?? null,
      };
    });

    const warehouseStock: Record<string, number> = {};
    if (wh?.inventoryLocation) {
      const balances = await this.prisma.stockBalance.findMany({
        where: {
          locationId: wh.inventoryLocation.id,
          bucket: InventoryStockBucket.AVAILABLE,
          batch: {
            OR: [{ expiresAt: null }, { expiresAt: { gte: new Date() } }],
          },
        },
        select: {
          quantityOnHand: true,
          quantityHeld: true,
          batch: { select: { product: { select: { name: true } } } },
        },
      });
      for (const b of balances) {
        const name = b.batch.product.name;
        const avail = Math.max(0, b.quantityOnHand - b.quantityHeld);
        warehouseStock[name] = (warehouseStock[name] ?? 0) + avail;
      }
    }

    return { data: rows, warehouseStock };
  }

  async createRefillRequest(actorUserId: string, dto: CreateRefillRequestDto) {
    const items = await this.resolveRefillItems(dto.items);
    const id = randomUUID();
    const location = dto.location?.trim() || 'Taman Suropati';

    await this.runSerializableWithRetry(async (tx) => {
      const now = new Date();
      const rows = await tx.riderPushcartAssignment.findMany({
        where: {
          riderUserId: actorUserId,
          revokedAt: null,
          startsAt: { lte: now },
          OR: [{ endsAt: null }, { endsAt: { gt: now } }],
          rider: { isActive: true },
          pushcart: { isActive: true },
        },
        select: {
          id: true,
          pushcart: {
            select: {
              id: true,
              inventoryLocation: { select: { id: true } },
            },
          },
        },
        take: 2,
      });
      if (rows.length !== 1) {
        throw new ConflictException('RIDER_ASSIGNMENT_CHANGED');
      }
      const [assignment] = rows;
      const cart = assignment.pushcart;
      if (
        assignment.id !== dto.expectedAssignmentId ||
        cart.id !== dto.expectedCartId ||
        !cart.inventoryLocation ||
        cart.inventoryLocation.id !== dto.expectedLocationId
      ) {
        throw new ConflictException('RIDER_ASSIGNMENT_CHANGED');
      }
      await tx.refillRequest.create({
        data: {
          id,
          kind: dto.kind,
          status: 'PENDING',
          riderUserId: actorUserId,
          pushcartId: cart.id,
          items,
          location,
        },
      });
    });
    return this.fetchRefillRow(id);
  }

  async approveRefillRequest(
    actorUserId: string,
    requestId: string,
    dto: ApproveRefillRequestDto,
    transfers: InventoryTransferService,
  ) {
    const wh = await this.getActiveWarehouseForActor(actorUserId);
    if (!wh) throw new Error('INVENTORY_WAREHOUSE_SCOPE_DENIED');

    const row = await this.fetchRefillRow(requestId);
    if (!row) throw new Error('INVENTORY_TRANSFER_NOT_FOUND');

    if (!['PENDING', 'APPROVED', 'DISPATCHED'].includes(row.status)) {
      throw new Error('INVENTORY_TRANSFER_STATE_INVALID');
    }

    if (row.status !== 'PENDING' && row.warehouseId !== wh.id) {
      throw new Error('INVENTORY_PERMISSION_DENIED');
    }

    const refCode =
      row.referenceCode ??
      `${row.kind === 'REFILL' ? 'RFL' : 'BSK'}-${requestId.replace(/-/g, '').toUpperCase()}`;

    const canonical = (
      values: Array<{ productName: string; quantity: number }>,
    ) => {
      const merged = new Map<string, number>();
      for (const item of values) {
        const name = item.productName.toLowerCase().trim();
        const total = (merged.get(name) ?? 0) + item.quantity;
        if (!name || !Number.isSafeInteger(total) || total <= 0) {
          throw new Error('INVALID_INVENTORY_COMMAND');
        }
        merged.set(name, total);
      }
      return [...merged.entries()].sort(([a], [b]) => a.localeCompare(b));
    };

    const incoming = canonical(dto.items);
    let items: Array<{
      productId: string;
      productName: string;
      quantity: number;
    }>;

    if (row.status === 'PENDING') {
      items = (await this.resolveRefillItems(dto.items)).sort((a, b) =>
        a.productId.localeCompare(b.productId),
      );

      const result = await this.prisma.refillRequest.updateMany({
        where: { id: requestId, status: 'PENDING' },
        data: {
          status: 'APPROVED',
          warehouseId: wh.id,
          referenceCode: refCode,
          items,
          handover: dto.handover?.trim() || 'Rider ambil',
          note: dto.note?.trim() || null,
          updatedAt: new Date(),
        },
      });

      if (result.count !== 1) {
        throw new ConflictException('REFILL_DECISION_CHANGED_RETRY');
      }
    } else {
      items = row.items as typeof items;

      if (
        !Array.isArray(items) ||
        JSON.stringify(incoming) !== JSON.stringify(canonical(items))
      ) {
        throw new ConflictException('REFILL_APPROVAL_PAYLOAD_CHANGED');
      }

      if (dto.handover && dto.handover.trim() !== row.handover) {
        throw new ConflictException('REFILL_APPROVAL_PAYLOAD_CHANGED');
      }

      if (dto.note !== undefined && (dto.note.trim() || null) !== row.note) {
        throw new ConflictException('REFILL_APPROVAL_PAYLOAD_CHANGED');
      }
    }

    if (row.status === 'DISPATCHED') {
      return row;
    }

    let transferId: string | null = row.transferId ?? null;

    if (!transferId) {
      const prep = await transfers.prepare(actorUserId, {
        operationKey: `refill-prep-${requestId}`,
        referenceCode: refCode,
        warehouseId: wh.id,
        pushcartId: row.pushcartId,
        items: items.map((x) => ({
          productId: x.productId,
          quantity: x.quantity,
        })),
      });

      transferId = prep.transfer.id;

      const linked = await this.prisma.refillRequest.updateMany({
        where: {
          id: requestId,
          status: 'APPROVED',
          warehouseId: wh.id,
          transferId: null,
        },
        data: {
          transferId,
          updatedAt: new Date(),
        },
      });

      if (linked.count !== 1) {
        const current = await this.fetchRefillRow(requestId);
        if (current?.transferId !== transferId) {
          throw new ConflictException('REFILL_TRANSFER_LINK_CONFLICT');
        }
      }
    }

    if (row.kind === 'TOMORROW') {
      return this.fetchRefillRow(requestId);
    }

    await transfers.dispatch(
      actorUserId,
      transferId,
      `refill-disp-${requestId}`,
    );

    const updated = await this.prisma.refillRequest.updateMany({
      where: {
        id: requestId,
        status: 'APPROVED',
        transferId,
      },
      data: {
        status: 'DISPATCHED',
        updatedAt: new Date(),
      },
    });

    if (updated.count !== 1) {
      const current = await this.fetchRefillRow(requestId);
      if (
        current?.status !== 'DISPATCHED' ||
        current.transferId !== transferId
      ) {
        throw new ConflictException('REFILL_STATUS_CONFLICT');
      }
    }

    return this.fetchRefillRow(requestId);
  }

  async rejectRefillRequest(
    actorUserId: string,
    requestId: string,
    dto: RejectRefillRequestDto,
  ) {
    const wh = await this.getActiveWarehouseForActor(actorUserId);
    if (!wh) throw new Error('INVENTORY_WAREHOUSE_SCOPE_DENIED');

    const result = await this.prisma.refillRequest.updateMany({
      where: { id: requestId, status: 'PENDING' },
      data: {
        status: 'REJECTED',
        warehouseId: wh.id,
        rejectReason: dto.reason?.trim() || 'Ditolak Checker',
        updatedAt: new Date(),
      },
    });

    if (result.count !== 1) {
      const current = await this.fetchRefillRow(requestId);
      if (!current) throw new Error('INVENTORY_TRANSFER_NOT_FOUND');
      throw new ConflictException('REFILL_DECISION_ALREADY_TAKEN');
    }

    return this.fetchRefillRow(requestId);
  }

  async receiveRefillRequest(
    actorUserId: string,
    requestId: string,
    transfers: InventoryTransferService,
  ) {
    const cart = await this.getActivePushcartForActor(actorUserId);
    if (!cart) throw new Error('INVENTORY_PERMISSION_DENIED');

    const row = await this.fetchRefillRow(requestId);
    if (!row) throw new Error('INVENTORY_TRANSFER_NOT_FOUND');
    if (row.pushcartId !== cart.id) {
      throw new Error('INVENTORY_PERMISSION_DENIED');
    }
    if (!row.transferId) {
      throw new Error('INVENTORY_TRANSFER_STATE_INVALID');
    }
    if (
      !['DISPATCHED', 'RECEIVED', 'COMPLETED'].includes(row.status)
    ) {
      throw new Error('INVENTORY_TRANSFER_STATE_INVALID');
    }

    const transfer = await this.prisma.stockTransfer.findUnique({
      where: { id: row.transferId },
      include: { items: true },
    });
    if (!transfer) throw new Error('INVENTORY_TRANSFER_NOT_FOUND');

    if (row.status === 'RECEIVED') {
      if (
        !['RECEIVED', 'VERIFIED', 'COMPLETED'].includes(
          transfer.status,
        )
      ) {
        throw new ConflictException(
          'REFILL_RECEIVE_TRANSFER_STATE_CONFLICT',
        );
      }
      return row;
    }
    if (row.status === 'COMPLETED') {
      if (transfer.status !== 'COMPLETED') {
        throw new ConflictException(
          'REFILL_RECEIVE_TRANSFER_STATE_CONFLICT',
        );
      }
      return row;
    }

    if (transfer.status === 'IN_TRANSIT') {
      try {
        await transfers.receive(
          actorUserId,
          row.transferId,
          transfer.items.map((item) => ({
            itemId: item.id,
            quantity: item.preparedQuantity,
          })),
        );
      } catch (error) {
        const retryable =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          (error.code === 'P2034' ||
            (error.code === 'P2010' && error.meta?.code === '40001'));

        if (!retryable) throw error;

        const currentTransfer = await this.prisma.stockTransfer.findUnique({
          where: { id: row.transferId },
        });

        if (
          !currentTransfer ||
          !['RECEIVED', 'VERIFIED', 'COMPLETED'].includes(
            currentTransfer.status,
          )
        ) {
          throw error;
        }
      }
    } else if (
      !['RECEIVED', 'VERIFIED', 'COMPLETED'].includes(transfer.status)
    ) {
      throw new Error('INVENTORY_TRANSFER_STATE_INVALID');
    }

    const updated = await this.prisma.refillRequest.updateMany({
      where: {
        id: requestId,
        status: 'DISPATCHED',
        transferId: row.transferId,
      },
      data: { status: 'RECEIVED' },
    });
    if (updated.count !== 1) {
      const current = await this.fetchRefillRow(requestId);
      if (
        !current ||
        current.transferId !== row.transferId ||
        !['RECEIVED', 'COMPLETED'].includes(current.status)
      ) {
        throw new ConflictException('REFILL_RECEIVE_STATE_CONFLICT');
      }
      return current;
    }
    return this.fetchRefillRow(requestId);
  }

  async completeRefillRequest(
    actorUserId: string,
    requestId: string,
    transfers: InventoryTransferService,
  ) {
    const wh = await this.getActiveWarehouseForActor(actorUserId);
    if (!wh) throw new Error('INVENTORY_WAREHOUSE_SCOPE_DENIED');

    const row = await this.fetchRefillRow(requestId);
    if (!row || !row.transferId)
      throw new Error('INVENTORY_TRANSFER_NOT_FOUND');
    if (row.warehouseId !== wh.id) {
      throw new Error('INVENTORY_WAREHOUSE_SCOPE_DENIED');
    }
    if (row.status === 'COMPLETED') {
      const settledTransfer = await this.prisma.stockTransfer.findUnique({
        where: { id: row.transferId },
      });
      if (!settledTransfer || settledTransfer.status !== 'COMPLETED') {
        throw new ConflictException(
          'REFILL_COMPLETE_TRANSFER_STATE_CONFLICT',
        );
      }
      return row;
    }
    if (row.status !== 'RECEIVED') {
      throw new ConflictException('REFILL_COMPLETE_STATE_INVALID');
    }

    let transfer = await this.prisma.stockTransfer.findUnique({
      where: { id: row.transferId },
      include: { items: true },
    });
    if (!transfer) throw new Error('INVENTORY_TRANSFER_NOT_FOUND');

    if (transfer.status === 'IN_TRANSIT') {
      throw new ConflictException(
        'Menunggu Rider mengonfirmasi penerimaan terlebih dahulu',
      );
    }

    const isSerializationConflict = (error: unknown) =>
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === 'P2034' ||
        (error.code === 'P2010' && error.meta?.code === '40001'));

    if (transfer.status === 'RECEIVED') {
      try {
        await transfers.verify(
          actorUserId,
          row.transferId,
          transfer.items.map((item) => {
            const rawQty = (item as unknown as Record<string, unknown>)[
              'receivedQuantity'
            ];
            const qty =
              typeof rawQty === 'number' ? rawQty : item.preparedQuantity;
            return { itemId: item.id, quantity: qty };
          }),
        );
      } catch (error) {
        if (!isSerializationConflict(error)) throw error;
        const latest = await this.prisma.stockTransfer.findUnique({
          where: { id: row.transferId },
        });
        if (
          !latest ||
          !['VERIFIED', 'COMPLETED'].includes(latest.status)
        ) {
          throw error;
        }
      }

      transfer = await this.prisma.stockTransfer.findUnique({
        where: { id: row.transferId },
        include: { items: true },
      });
    }

    if (transfer && transfer.status === 'VERIFIED') {
      try {
        await transfers.settle(
          actorUserId,
          row.transferId,
          `refill-settle-${requestId}`,
        );
      } catch (error) {
        if (!isSerializationConflict(error)) throw error;
        const latest = await this.prisma.stockTransfer.findUnique({
          where: { id: row.transferId },
        });
        if (!latest || latest.status !== 'COMPLETED') {
          throw error;
        }
      }
    } else if (!transfer || transfer.status !== 'COMPLETED') {
      throw new Error('INVENTORY_TRANSFER_STATE_INVALID');
    }

    const settledTransfer = await this.prisma.stockTransfer.findUnique({
      where: { id: row.transferId },
    });
    if (!settledTransfer || settledTransfer.status !== 'COMPLETED') {
      throw new ConflictException(
        'REFILL_COMPLETE_TRANSFER_STATE_CONFLICT',
      );
    }

    const completed = await this.prisma.refillRequest.updateMany({
      where: {
        id: requestId,
        status: 'RECEIVED',
        transferId: row.transferId,
      },
      data: { status: 'COMPLETED' },
    });
    if (completed.count !== 1) {
      const current = await this.fetchRefillRow(requestId);
      if (
        !current ||
        current.transferId !== row.transferId ||
        current.status !== 'COMPLETED'
      ) {
        throw new ConflictException('REFILL_COMPLETE_STATE_CONFLICT');
      }
      return current;
    }
    return this.fetchRefillRow(requestId);
  }
}
