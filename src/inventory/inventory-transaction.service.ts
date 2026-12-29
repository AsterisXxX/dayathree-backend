import { Injectable } from '@nestjs/common';
import { assertStockAdjustmentAuthorized } from './inventory-adjustment-authorization';
import { createHash } from 'node:crypto';
import {
  InventoryOperationType,
  InventoryStockBucket,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  calculateStockChange,
  validateOperationCommand,
} from './inventory-contract';

export type StockAdjustmentCommand = {
  operationKey: string;
  balanceId: string;
  deltaOnHand: number;
  deltaHeld: number;
  reason: string;
  actorUserId: string | null;
};

export type StockAdjustmentResult = {
  operationKey: string;
  movementId: string;
  balanceId: string;
  onHandAfter: number;
  heldAfter: number;
  replayed: boolean;
};

type StoredResult = {
  movementId: string;
  balanceId: string;
  onHandAfter: number;
  heldAfter: number;
};

@Injectable()
export class InventoryTransactionService {
  constructor(private readonly prisma: PrismaService) {}

  private isPrismaError(
    error: unknown,
    code: string,
  ): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === code
    );
  }

  private readReplay(
    record: {
      operationKey: string;
      operationType: InventoryOperationType;
      scopeKey: string;
      requestHash: string;
      result: Prisma.JsonValue | null;
    },
    requestHash: string,
    scopeKey: string,
  ): StockAdjustmentResult {
    if (
      record.requestHash !== requestHash ||
      record.scopeKey !== scopeKey ||
      record.operationType !==
        InventoryOperationType.STOCK_ADJUSTMENT
    ) {
      throw new Error('INVENTORY_IDEMPOTENCY_CONFLICT');
    }

    const value = record.result;

    if (
      !value ||
      typeof value !== 'object' ||
      Array.isArray(value)
    ) {
      throw new Error('INVENTORY_REPLAY_RESULT_INVALID');
    }

    const result = value as StoredResult;

    if (
      typeof result.movementId !== 'string' ||
      typeof result.balanceId !== 'string' ||
      !Number.isSafeInteger(result.onHandAfter) ||
      !Number.isSafeInteger(result.heldAfter)
    ) {
      throw new Error('INVENTORY_REPLAY_RESULT_INVALID');
    }

    return {
      operationKey: record.operationKey,
      movementId: result.movementId,
      balanceId: result.balanceId,
      onHandAfter: result.onHandAfter,
      heldAfter: result.heldAfter,
      replayed: true,
    };
  }

  async adjustExistingBalance(
    command: StockAdjustmentCommand,
  ): Promise<StockAdjustmentResult> {
    if (
      typeof command.balanceId !== 'string' ||
      !command.balanceId.trim() ||
      typeof command.reason !== 'string' ||
      !command.reason.trim() ||
      command.reason.length > 100
    ) {
      throw new Error('INVALID_INVENTORY_COMMAND');
    }

    if (
      typeof command.actorUserId !== 'string' ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(
        command.actorUserId,
      )
    ) {
      throw new Error('INVENTORY_ACTOR_REQUIRED');
    }

    const actorUserId = command.actorUserId.toLowerCase();

    const payload = {
      operationType: 'STOCK_ADJUSTMENT',
      balanceId: command.balanceId,
      deltaOnHand: command.deltaOnHand,
      deltaHeld: command.deltaHeld,
      reason: command.reason,
      actorUserId,
    };

    const requestHash = createHash('sha256')
      .update(JSON.stringify(payload))
      .digest('hex');

    const scopeKey = `balance:${command.balanceId}`;

    validateOperationCommand({
      operationKey: command.operationKey,
      scopeKey,
      requestHash,
    });

    const movementEventKey = `${command.operationKey}:movement:0`;
    if (movementEventKey.length > 150) {
      throw new Error('INVALID_OPERATION_IDENTITY');
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            const actor = await tx.user.findUnique({
              where: { id: actorUserId },
              select: { isActive: true },
            });

            if (!actor?.isActive) {
              throw new Error('INVENTORY_ACTOR_NOT_ACTIVE');
            }

            const targetBalance = await tx.stockBalance.findUnique({
              where: { id: command.balanceId },
              select: { locationId: true },
            });

            if (!targetBalance) {
              throw new Error('STOCK_BALANCE_NOT_FOUND');
            }

            await assertStockAdjustmentAuthorized(
              tx,
              actorUserId,
              targetBalance.locationId,
            );

            const existing =
              await tx.inventoryOperation.findUnique({
                where: {
                  operationKey: command.operationKey,
                },
              });

            if (existing) {
              return this.readReplay(
                existing,
                requestHash,
                scopeKey,
              );
            }

            const balance = await tx.stockBalance.findUnique({
              where: { id: command.balanceId },
            });

            if (!balance) {
              throw new Error('STOCK_BALANCE_NOT_FOUND');
            }

            if (
              balance.bucket !==
              InventoryStockBucket.AVAILABLE
            ) {
              throw new Error('STOCK_BUCKET_NOT_ALLOWED');
            }

            const next = calculateStockChange({
              onHandBefore: balance.quantityOnHand,
              heldBefore: balance.quantityHeld,
              deltaOnHand: command.deltaOnHand,
              deltaHeld: command.deltaHeld,
            });

            await tx.inventoryOperation.create({
              data: {
                operationKey: command.operationKey,
                operationType:
                  InventoryOperationType.STOCK_ADJUSTMENT,
                scopeKey,
                requestHash,
                actorUserId,
              },
            });

            const updated = await tx.stockBalance.updateMany({
              where: {
                id: balance.id,
                bucket: InventoryStockBucket.AVAILABLE,
                quantityOnHand: balance.quantityOnHand,
                quantityHeld: balance.quantityHeld,
              },
              data: {
                quantityOnHand: next.onHandAfter,
                quantityHeld: next.heldAfter,
              },
            });

            if (updated.count !== 1) {
              throw new Error(
                'INVENTORY_CONCURRENT_MODIFICATION',
              );
            }

            const movement = await tx.stockMovement.create({
              data: {
                balanceId: balance.id,
                actorUserId,
                operationKey: command.operationKey,
                eventKey: movementEventKey,
                deltaOnHand: command.deltaOnHand,
                deltaHeld: command.deltaHeld,
                onHandBefore: balance.quantityOnHand,
                onHandAfter: next.onHandAfter,
                heldBefore: balance.quantityHeld,
                heldAfter: next.heldAfter,
                reason: command.reason,
              },
            });

            const storedResult: StoredResult = {
              movementId: movement.id,
              balanceId: balance.id,
              onHandAfter: next.onHandAfter,
              heldAfter: next.heldAfter,
            };

            await tx.inventoryOperation.update({
              where: {
                operationKey: command.operationKey,
              },
              data: {
                result: storedResult,
              },
            });

            return {
              operationKey: command.operationKey,
              ...storedResult,
              replayed: false,
            };
          },
          {
            isolationLevel:
              Prisma.TransactionIsolationLevel.Serializable,
            maxWait: 5000,
            timeout: 10000,
          },
        );
      } catch (error) {
        if (this.isPrismaError(error, 'P2002')) {
          let replay: StockAdjustmentResult | null;
          try {
            replay = await this.prisma.$transaction(
              async (tx) => {
                const actor = await tx.user.findUnique({
                  where: { id: actorUserId },
                  select: { isActive: true },
                });

                if (!actor?.isActive) {
                  throw new Error(
                    'INVENTORY_ACTOR_NOT_ACTIVE',
                  );
                }

                const targetBalance = await tx.stockBalance.findUnique({
                  where: { id: command.balanceId },
                  select: { locationId: true },
                });

                if (!targetBalance) {
                  throw new Error('STOCK_BALANCE_NOT_FOUND');
                }

                await assertStockAdjustmentAuthorized(
                  tx,
                  actorUserId,
                  targetBalance.locationId,
                );

                const existing =
                  await tx.inventoryOperation.findUnique({
                    where: {
                      operationKey: command.operationKey,
                    },
                  });

                return existing
                  ? this.readReplay(
                      existing,
                      requestHash,
                      scopeKey,
                    )
                  : null;
              },
              {
                isolationLevel:
                  Prisma.TransactionIsolationLevel.Serializable,
                maxWait: 5000,
                timeout: 10000,
              },
            );
          } catch (recoveryError) {
            const recoveryRetryable =
              this.isPrismaError(recoveryError, 'P2034') ||
              (
                this.isPrismaError(recoveryError, 'P2010') &&
                recoveryError.meta?.code === '40001'
              );

            if (recoveryRetryable && attempt < 2) {
              continue;
            }

            throw recoveryError;
          }

          if (replay) {
            return replay;
          }
        }

        const retryable =
          this.isPrismaError(error, 'P2034') ||
          (
            this.isPrismaError(error, 'P2010') &&
            error.meta?.code === '40001'
          ) ||
          (
            error instanceof Error &&
            error.message ===
              'INVENTORY_CONCURRENT_MODIFICATION'
          );

        if (retryable && attempt < 2) {
          continue;
        }

        throw error;
      }
    }

    throw new Error('INVENTORY_RETRY_EXHAUSTED');
  }
}
