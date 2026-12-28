import { createHash } from 'node:crypto';
import { InventoryOperationType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { InventoryTransactionService } from './inventory-transaction.service';

describe('BE004 InventoryTransactionService Validation', () => {
  const actorUserId = '11111111-1111-4111-8111-11111111111a';
  const balanceId = '44444444-4444-4444-8444-444444444444';
  const locationId = '33333333-3333-4333-8333-333333333333';
  const warehouseId = '55555555-5555-4555-8555-555555555555';
  const grantId = '66666666-6666-4666-8666-666666666666';
  const assignmentId = '77777777-7777-4777-8777-777777777777';

  function makeReplayService(operationKey: string, reason: string) {
    const expectedHash = createHash('sha256')
      .update(
        JSON.stringify({
          operationType: 'STOCK_ADJUSTMENT',
          balanceId,
          deltaOnHand: 5,
          deltaHeld: 0,
          reason,
          actorUserId: actorUserId.toLowerCase(),
        }),
      )
      .digest('hex');

    const tx = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ isActive: true }),
      },
      stockBalance: {
        findUnique: jest.fn().mockResolvedValue({ locationId }),
      },
      inventoryLocation: {
        findUnique: jest.fn().mockResolvedValue({
          warehouseId,
          pushcartId: null,
          warehouse: { isActive: true },
        }),
      },
      inventoryPermissionGrant: {
        findMany: jest.fn().mockResolvedValue([{ id: grantId }]),
      },
      warehouseStaffAssignment: {
        findMany: jest.fn().mockResolvedValue([{ id: assignmentId }]),
      },
      $queryRaw: jest
        .fn()
        .mockResolvedValueOnce([{ id: actorUserId.toLowerCase() }])
        .mockResolvedValueOnce([{ id: warehouseId }])
        .mockResolvedValueOnce([{ id: grantId }])
        .mockResolvedValueOnce([{ id: assignmentId }]),
      inventoryOperation: {
        findUnique: jest.fn().mockResolvedValue({
          operationKey,
          operationType: InventoryOperationType.STOCK_ADJUSTMENT,
          scopeKey: `balance:${balanceId}`,
          requestHash: expectedHash,
          result: {
            movementId: 'mov-001',
            balanceId,
            onHandAfter: 15,
            heldAfter: 0,
          },
        }),
      },
    };

    const transaction = jest.fn(
      async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
    );

    const service = new InventoryTransactionService({
      $transaction: transaction,
    } as unknown as PrismaService);

    return { service, transaction };
  }

  it('rejects empty/whitespace reason without opening a transaction', async () => {
    const { service, transaction } = makeReplayService('op-001', 'valid');

    await expect(
      service.adjustExistingBalance({
        operationKey: 'op-001',
        balanceId,
        deltaOnHand: 5,
        deltaHeld: 0,
        reason: '   ',
        actorUserId,
      }),
    ).rejects.toThrow('INVALID_INVENTORY_COMMAND');

    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects reason exceeding varchar(100) without opening a transaction', async () => {
    const { service, transaction } = makeReplayService('op-002', 'valid');

    await expect(
      service.adjustExistingBalance({
        operationKey: 'op-002',
        balanceId,
        deltaOnHand: 5,
        deltaHeld: 0,
        reason: 'r'.repeat(101),
        actorUserId,
      }),
    ).rejects.toThrow('INVALID_INVENTORY_COMMAND');

    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects operationKey when derived :movement:0 eventKey exceeds varchar(150)', async () => {
    const opKey = 'k'.repeat(140);
    const { service, transaction } = makeReplayService(opKey, 'valid');

    await expect(
      service.adjustExistingBalance({
        operationKey: opKey,
        balanceId,
        deltaOnHand: 5,
        deltaHeld: 0,
        reason: 'Cycle count adjustment',
        actorUserId,
      }),
    ).rejects.toThrow('INVALID_OPERATION_IDENTITY');

    expect(transaction).not.toHaveBeenCalled();
  });

  it('accepts boundary lengths (reason=100, operationKey=139) and normalizes actorUserId casing for replay hash', async () => {
    const opKey = 'k'.repeat(139);
    const reason = 'r'.repeat(100);
    const { service } = makeReplayService(opKey, reason);

    const result = await service.adjustExistingBalance({
      operationKey: opKey,
      balanceId,
      deltaOnHand: 5,
      deltaHeld: 0,
      reason,
      actorUserId: actorUserId.toUpperCase(),
    });

    expect(result).toEqual({
      operationKey: opKey,
      movementId: 'mov-001',
      balanceId,
      onHandAfter: 15,
      heldAfter: 0,
      replayed: true,
    });
  });
});
