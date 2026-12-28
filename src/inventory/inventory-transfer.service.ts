import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  InventoryOperationType,
  InventoryStockBucket,
  Prisma,
  StockTransferStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type PrepareItem = { productId: string; quantity: number };
type ReceiveItem = { itemId: string; quantity: number };
type VerifyItem = { itemId: string; quantity: number; discrepancyReason?: string };

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

@Injectable()
export class InventoryTransferService {
  constructor(private readonly prisma: PrismaService) {}

  private async authorize(
    tx: Prisma.TransactionClient,
    userId: string,
    action: 'TRANSFER_DISPATCH' | 'TRANSFER_RECEIPT' | 'TRANSFER_VERIFICATION' | 'DISCREPANCY_SETTLEMENT',
    locationId: string,
  ) {
    const now = new Date();
    const grant = await tx.inventoryPermissionGrant.findFirst({
      where: {
        userId,
        action,
        locationId,
        revokedAt: null,
        grantedAt: { lte: now },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        user: { isActive: true },
      },
      select: { id: true },
    });
    if (!grant) throw new Error('INVENTORY_PERMISSION_DENIED');
  }

  private async operation(
    tx: Prisma.TransactionClient,
    key: string,
    type: InventoryOperationType,
    scopeKey: string,
    payload: unknown,
    actorUserId: string,
  ) {
    const hash = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
    const old = await tx.inventoryOperation.findUnique({ where: { operationKey: key } });
    if (old) {
      if (old.operationType !== type || old.scopeKey !== scopeKey || old.requestHash !== hash) {
        throw new Error('INVENTORY_IDEMPOTENCY_CONFLICT');
      }
      return { replayed: true, result: old.result };
    }
    await tx.inventoryOperation.create({
      data: { operationKey: key, operationType: type, scopeKey, requestHash: hash, actorUserId },
    });
    return { replayed: false, result: null };
  }

  private async movement(
    tx: Prisma.TransactionClient,
    args: {
      operationKey: string; index: number; balanceId: string; actorUserId: string;
      deltaOnHand: number; deltaHeld: number; onHandBefore: number; heldBefore: number;
      reason: string;
    },
  ) {
    const onHandAfter = args.onHandBefore + args.deltaOnHand;
    const heldAfter = args.heldBefore + args.deltaHeld;
    if (onHandAfter < 0 || heldAfter < 0 || heldAfter > onHandAfter) {
      throw new Error('INVENTORY_INSUFFICIENT_STOCK');
    }
    const updated = await tx.stockBalance.updateMany({
      where: {
        id: args.balanceId,
        quantityOnHand: args.onHandBefore,
        quantityHeld: args.heldBefore,
        bucket: InventoryStockBucket.AVAILABLE,
      },
      data: { quantityOnHand: onHandAfter, quantityHeld: heldAfter },
    });
    if (updated.count !== 1) throw new Error('INVENTORY_CONCURRENT_MODIFICATION');
    return tx.stockMovement.create({
      data: {
        balanceId: args.balanceId,
        actorUserId: args.actorUserId,
        eventKey: `${args.operationKey}:movement:${args.index}`,
        operationKey: args.operationKey,
        deltaOnHand: args.deltaOnHand,
        deltaHeld: args.deltaHeld,
        onHandBefore: args.onHandBefore,
        onHandAfter,
        heldBefore: args.heldBefore,
        heldAfter,
        reason: args.reason,
      },
    });
  }

  async prepare(actorUserId: string, input: {
    operationKey: string; referenceCode: string; warehouseId: string; pushcartId: string; items: PrepareItem[];
  }) {
    if (!UUID.test(actorUserId) || !UUID.test(input.warehouseId) || !UUID.test(input.pushcartId) ||
        !input.operationKey?.trim() || input.operationKey.length > 110 ||
        !input.referenceCode?.trim() || input.referenceCode.length > 64 ||
        !Array.isArray(input.items) || input.items.length < 1 || input.items.length > 100) {
      throw new Error('INVALID_INVENTORY_COMMAND');
    }
    const warehouseId = input.warehouseId.toLowerCase();
    const pushcartId = input.pushcartId.toLowerCase();
    const items = input.items.map((item) => ({
      productId: item.productId?.toLowerCase(), quantity: item.quantity,
    }));
    if (items.some((x) => !UUID.test(x.productId ?? '') || !Number.isSafeInteger(x.quantity) || x.quantity <= 0) ||
        new Set(items.map((x) => x.productId)).size !== items.length) {
      throw new Error('INVALID_INVENTORY_COMMAND');
    }
    const payload = { warehouseId, pushcartId, items };
    const hash = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.inventoryOperation.findUnique({ where: { operationKey: input.operationKey } });
      if (existing) {
        if (existing.operationType !== InventoryOperationType.TRANSFER_PREPARATION ||
            existing.scopeKey !== `warehouse:${warehouseId}` || existing.requestHash !== hash ||
            !existing.result || typeof existing.result !== 'object' || Array.isArray(existing.result)) {
          throw new Error('INVENTORY_IDEMPOTENCY_CONFLICT');
        }
        const result = existing.result as { transferId?: string };
        if (!result.transferId) throw new Error('INVENTORY_REPLAY_RESULT_INVALID');
        return { transfer: await tx.stockTransfer.findUniqueOrThrow({ where: { id: result.transferId }, include: { items: true } }), replayed: true };
      }
      const warehouse = await tx.warehouse.findFirst({ where: { id: warehouseId, isActive: true }, include: { inventoryLocation: true } });
      const pushcart = await tx.pushcart.findFirst({ where: { id: pushcartId, isActive: true }, include: { inventoryLocation: true } });
      if (!warehouse?.inventoryLocation || !pushcart?.inventoryLocation) throw new Error('INVENTORY_TRANSFER_LOCATION_INVALID');
      await this.authorize(tx, actorUserId, 'TRANSFER_DISPATCH', warehouse.inventoryLocation.id);
      await tx.inventoryOperation.create({
        data: { operationKey: input.operationKey, operationType: InventoryOperationType.TRANSFER_PREPARATION,
          scopeKey: `warehouse:${warehouseId}`, requestHash: hash, actorUserId },
      });
      const transfer = await tx.stockTransfer.create({
        data: { referenceCode: input.referenceCode.trim(), warehouseId, pushcartId, createdById: actorUserId, status: StockTransferStatus.PREPARED },
      });
      let index = 0;
      for (const line of items) {
        const balances = await tx.stockBalance.findMany({
          where: { locationId: warehouse.inventoryLocation.id, bucket: InventoryStockBucket.AVAILABLE,
            batch: { productId: line.productId, OR: [{ expiresAt: null }, { expiresAt: { gte: new Date() } }] } },
          include: { batch: true },
          orderBy: [{ batch: { expiresAt: { sort: 'asc', nulls: 'last' } } }, { batch: { createdAt: 'asc' } }, { id: 'asc' }],
        });
        let remaining = line.quantity;
        for (const balance of balances) {
          const available = balance.quantityOnHand - balance.quantityHeld;
          if (available <= 0) continue;
          const take = Math.min(available, remaining);
          await this.movement(tx, {
            operationKey: input.operationKey, index: index++, balanceId: balance.id, actorUserId,
            deltaOnHand: 0, deltaHeld: take, onHandBefore: balance.quantityOnHand,
            heldBefore: balance.quantityHeld, reason: 'TRANSFER_PREPARE',
          });
          await tx.stockTransferItem.create({ data: { transferId: transfer.id, batchId: balance.batchId, preparedQuantity: take } });
          remaining -= take;
          if (remaining === 0) break;
        }
        if (remaining > 0) throw new Error('INVENTORY_INSUFFICIENT_STOCK');
      }
      await tx.inventoryOperation.update({
        where: { operationKey: input.operationKey }, data: { result: { transferId: transfer.id } },
      });
      return { transfer: await tx.stockTransfer.findUniqueOrThrow({ where: { id: transfer.id }, include: { items: true } }), replayed: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 5000, timeout: 15000 });
  }

  async dispatch(actorUserId: string, transferId: string, operationKey: string) {
    return this.prisma.$transaction(async (tx) => {
      const transfer = await tx.stockTransfer.findUnique({ where: { id: transferId }, include: { items: true, warehouse: { include: { inventoryLocation: true } } } });
      if (!transfer || !transfer.warehouse.inventoryLocation) throw new Error('INVENTORY_TRANSFER_NOT_FOUND');
      await this.authorize(tx, actorUserId, 'TRANSFER_DISPATCH', transfer.warehouse.inventoryLocation.id);
      const op = await this.operation(tx, operationKey, InventoryOperationType.TRANSFER_DISPATCH, `transfer:${transferId}`, { transferId }, actorUserId);
      if (op.replayed) return { transfer, replayed: true };
      if (transfer.status !== StockTransferStatus.PREPARED) throw new Error('INVENTORY_TRANSFER_STATE_INVALID');
      for (let i = 0; i < transfer.items.length; i++) {
        const item = transfer.items[i];
        const balance = await tx.stockBalance.findUniqueOrThrow({ where: { locationId_batchId_bucket: {
          locationId: transfer.warehouse.inventoryLocation.id, batchId: item.batchId, bucket: InventoryStockBucket.AVAILABLE,
        } } });
        await this.movement(tx, { operationKey, index: i, balanceId: balance.id, actorUserId,
          deltaOnHand: -item.preparedQuantity, deltaHeld: -item.preparedQuantity,
          onHandBefore: balance.quantityOnHand, heldBefore: balance.quantityHeld, reason: 'TRANSFER_DISPATCH' });
        await tx.stockTransferItem.update({ where: { id: item.id }, data: { dispatchedQuantity: item.preparedQuantity } });
      }
      const updated = await tx.stockTransfer.update({ where: { id: transferId }, data: {
        status: StockTransferStatus.IN_TRANSIT, dispatchedById: actorUserId, dispatchedAt: new Date(),
      }, include: { items: true } });
      return { transfer: updated, replayed: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 5000, timeout: 15000 });
  }

  async receive(actorUserId: string, transferId: string, items: ReceiveItem[]) {
    return this.prisma.$transaction(async (tx) => {
      const transfer = await tx.stockTransfer.findUnique({ where: { id: transferId }, include: { items: true, pushcart: { include: { inventoryLocation: true } } } });
      if (!transfer) throw new Error('INVENTORY_TRANSFER_NOT_FOUND');
      if (transfer.status !== StockTransferStatus.IN_TRANSIT || !transfer.pushcart.inventoryLocation) throw new Error('INVENTORY_TRANSFER_STATE_INVALID');
      await this.authorize(tx, actorUserId, 'TRANSFER_RECEIPT', transfer.pushcart.inventoryLocation.id);
      if (items.length !== transfer.items.length || items.some((x) => !Number.isSafeInteger(x.quantity) || x.quantity < 0)) throw new Error('INVALID_INVENTORY_COMMAND');
      for (const item of transfer.items) {
        const input = items.find((x) => x.itemId === item.id);
        if (!input || input.quantity > (item.dispatchedQuantity ?? 0)) throw new Error('INVENTORY_TRANSFER_QUANTITY_INVALID');
        await tx.stockTransferItem.update({ where: { id: item.id }, data: { receivedQuantity: input.quantity } });
      }
      return { transfer: await tx.stockTransfer.update({ where: { id: transferId }, data: {
        status: StockTransferStatus.RECEIVED, receivedById: actorUserId, receivedAt: new Date(),
      }, include: { items: true } }) };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async verify(actorUserId: string, transferId: string, items: VerifyItem[]) {
    return this.prisma.$transaction(async (tx) => {
      const transfer = await tx.stockTransfer.findUnique({ where: { id: transferId }, include: { items: true, pushcart: { include: { inventoryLocation: true } } } });
      if (!transfer) throw new Error('INVENTORY_TRANSFER_NOT_FOUND');
      if (transfer.status !== StockTransferStatus.RECEIVED || !transfer.pushcart.inventoryLocation) throw new Error('INVENTORY_TRANSFER_STATE_INVALID');
      await this.authorize(tx, actorUserId, 'TRANSFER_VERIFICATION', transfer.pushcart.inventoryLocation.id);
      if (items.length !== transfer.items.length) throw new Error('INVALID_INVENTORY_COMMAND');
      for (const item of transfer.items) {
        const input = items.find((x) => x.itemId === item.id);
        if (!input || !Number.isSafeInteger(input.quantity) || input.quantity < 0 ||
            input.quantity > (item.receivedQuantity ?? 0) ||
            (input.quantity !== item.dispatchedQuantity && !input.discrepancyReason?.trim())) {
          throw new Error('INVENTORY_TRANSFER_QUANTITY_INVALID');
        }
        await tx.stockTransferItem.update({ where: { id: item.id }, data: {
          verifiedQuantity: input.quantity, discrepancyReason: input.discrepancyReason?.trim() || null,
        } });
      }
      return { transfer: await tx.stockTransfer.update({ where: { id: transferId }, data: {
        status: StockTransferStatus.VERIFIED, verifiedById: actorUserId, verifiedAt: new Date(),
      }, include: { items: true } }) };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async settle(actorUserId: string, transferId: string, operationKey: string) {
    return this.prisma.$transaction(async (tx) => {
      const transfer = await tx.stockTransfer.findUnique({ where: { id: transferId }, include: { items: true, pushcart: { include: { inventoryLocation: true } } } });
      if (!transfer || !transfer.pushcart.inventoryLocation) throw new Error('INVENTORY_TRANSFER_NOT_FOUND');
      await this.authorize(tx, actorUserId, 'DISCREPANCY_SETTLEMENT', transfer.pushcart.inventoryLocation.id);
      const op = await this.operation(tx, operationKey, InventoryOperationType.TRANSFER_ACCEPTANCE, `transfer:${transferId}`,
        { transferId, items: transfer.items.map((i) => [i.id, i.verifiedQuantity]) }, actorUserId);
      if (op.replayed) return { transfer, replayed: true };
      if (transfer.status !== StockTransferStatus.VERIFIED) throw new Error('INVENTORY_TRANSFER_STATE_INVALID');
      if (transfer.items.some((item) => item.verifiedQuantity === null || item.verifiedQuantity !== item.dispatchedQuantity)) {
        throw new Error('INVENTORY_TRANSFER_DISCREPANCY_REQUIRES_RESOLUTION');
      }
      for (let i = 0; i < transfer.items.length; i++) {
        const item = transfer.items[i];
        const quantity = item.verifiedQuantity ?? 0;
        if (quantity <= 0) continue;
        const balance = await tx.stockBalance.upsert({
          where: { locationId_batchId_bucket: { locationId: transfer.pushcart.inventoryLocation.id, batchId: item.batchId, bucket: InventoryStockBucket.AVAILABLE } },
          create: { locationId: transfer.pushcart.inventoryLocation.id, batchId: item.batchId, bucket: InventoryStockBucket.AVAILABLE, quantityOnHand: 0, quantityHeld: 0 },
          update: {},
        });
        const movement = await this.movement(tx, { operationKey, index: i, balanceId: balance.id, actorUserId,
          deltaOnHand: quantity, deltaHeld: 0, onHandBefore: balance.quantityOnHand, heldBefore: balance.quantityHeld, reason: 'TRANSFER_ACCEPTANCE' });
        await tx.stockTransferAcceptance.create({ data: {
          transferItemId: item.id, quantity, operationKey, stockMovementId: movement.id, settledById: actorUserId,
        } });
      }
      const updated = await tx.stockTransfer.update({ where: { id: transferId }, data: { status: StockTransferStatus.COMPLETED }, include: { items: true } });
      await tx.inventoryOperation.update({ where: { operationKey }, data: { result: { transferId } } });
      return { transfer: updated, replayed: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 5000, timeout: 15000 });
  }

  list() {
    return this.prisma.stockTransfer.findMany({
      include: { warehouse: true, pushcart: true, items: { include: { batch: { include: { product: true } } } } },
      orderBy: { createdAt: 'desc' }, take: 100,
    });
  }
}
