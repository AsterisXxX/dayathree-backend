import { Prisma } from '@prisma/client';
import { InventoryService } from './inventory.service';

describe('Refill receive and completion lifecycle', () => {
  const requestId = '3730cafa-1111-4111-8111-111111111111';
  const transferId = '4840cafa-2222-4222-8222-222222222222';

  function setup(
    refillStatus: string,
    transferStatus: string,
  ) {
    const row = {
      id: requestId,
      kind: 'REFILL',
      status: refillStatus,
      pushcartId: 'cart-1',
      warehouseId: 'warehouse-1',
      transferId,
    };

    const transfer = {
      id: transferId,
      status: transferStatus,
      items: [{
        id: 'item-1',
        preparedQuantity: 5,
        receivedQuantity: 5,
      }],
    };

    const updateMany = jest.fn(async ({ where, data }: any) => {
      if (
        where.id !== row.id ||
        where.status !== row.status ||
        where.transferId !== row.transferId
      ) {
        return { count: 0 };
      }
      Object.assign(row, data);
      return { count: 1 };
    });

    const service = Object.create(
      InventoryService.prototype,
    ) as InventoryService;

    Object.assign(service, {
      prisma: {
        stockTransfer: {
          findUnique: jest.fn(async () => ({
            ...transfer,
            items: transfer.items.map(item => ({ ...item })),
          })),
        },
        refillRequest: { updateMany },
      },
      getActivePushcartForActor: jest.fn()
        .mockResolvedValue({ id: 'cart-1' }),
      getActiveWarehouseForActor: jest.fn()
        .mockResolvedValue({ id: 'warehouse-1' }),
      fetchRefillRow: jest.fn(async () => ({ ...row })),
    });

    const transfers = {
      receive: jest.fn(async () => {
        transfer.status = 'RECEIVED';
      }),
      verify: jest.fn(async () => {
        transfer.status = 'VERIFIED';
      }),
      settle: jest.fn(async () => {
        transfer.status = 'COMPLETED';
      }),
    };

    return { service, row, transfer, transfers, updateMany };
  }

  it('receives an in-transit transfer once', async () => {
    const ctx = setup('DISPATCHED', 'IN_TRANSIT');

    const result = await ctx.service.receiveRefillRequest(
      'rider-1', requestId, ctx.transfers as any,
    );

    expect(result?.status).toBe('RECEIVED');
    expect(ctx.transfers.receive).toHaveBeenCalledTimes(1);
    expect(ctx.updateMany).toHaveBeenCalledTimes(1);
  });

  it('recovers when transfer is already received', async () => {
    const ctx = setup('DISPATCHED', 'RECEIVED');

    const result = await ctx.service.receiveRefillRequest(
      'rider-1', requestId, ctx.transfers as any,
    );

    expect(result?.status).toBe('RECEIVED');
    expect(ctx.transfers.receive).not.toHaveBeenCalled();
  });

  it('verifies and settles after Rider receipt', async () => {
    const ctx = setup('RECEIVED', 'RECEIVED');

    const result = await ctx.service.completeRefillRequest(
      'checker-1', requestId, ctx.transfers as any,
    );

    expect(result?.status).toBe('COMPLETED');
    expect(ctx.transfers.verify).toHaveBeenCalledTimes(1);
    expect(ctx.transfers.settle).toHaveBeenCalledTimes(1);
  });

  it('recovers after transfer settlement', async () => {
    const ctx = setup('RECEIVED', 'COMPLETED');

    const result = await ctx.service.completeRefillRequest(
      'checker-1', requestId, ctx.transfers as any,
    );

    expect(result?.status).toBe('COMPLETED');
    expect(ctx.transfers.verify).not.toHaveBeenCalled();
    expect(ctx.transfers.settle).not.toHaveBeenCalled();
  });

  it('rejects received replay if transfer is still in transit', async () => {
    const ctx = setup('RECEIVED', 'IN_TRANSIT');

    await expect(ctx.service.receiveRefillRequest(
      'rider-1', requestId, ctx.transfers as any,
    )).rejects.toThrow('REFILL_RECEIVE_TRANSFER_STATE_CONFLICT');

    expect(ctx.transfers.receive).not.toHaveBeenCalled();
  });

  it('rejects completed replay if transfer is not completed', async () => {
    const ctx = setup('COMPLETED', 'VERIFIED');

    await expect(ctx.service.receiveRefillRequest(
      'rider-1', requestId, ctx.transfers as any,
    )).rejects.toThrow('REFILL_RECEIVE_TRANSFER_STATE_CONFLICT');

    expect(ctx.transfers.receive).not.toHaveBeenCalled();
  });

  it('rejects Checker from a different warehouse', async () => {
    const ctx = setup('RECEIVED', 'RECEIVED');

    Object.assign(ctx.service, {
      getActiveWarehouseForActor: jest.fn()
        .mockResolvedValue({ id: 'warehouse-2' }),
    });

    await expect(ctx.service.completeRefillRequest(
      'checker-1', requestId, ctx.transfers as any,
    )).rejects.toThrow('INVENTORY_WAREHOUSE_SCOPE_DENIED');

    expect(ctx.transfers.verify).not.toHaveBeenCalled();
    expect(ctx.transfers.settle).not.toHaveBeenCalled();
    expect(ctx.updateMany).not.toHaveBeenCalled();
  });

  it('does not accept the same concurrent receipt twice', async () => {
    const ctx = setup('DISPATCHED', 'IN_TRANSIT');

    let releaseFirst!: () => void;
    let firstStarted!: () => void;

    const firstStartedPromise = new Promise<void>((resolve) => {
      firstStarted = resolve;
    });
    const releasePromise = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    let successfulReceipts = 0;

    ctx.transfers.receive.mockImplementation(async () => {
      if (successfulReceipts === 0) {
        successfulReceipts++;
        firstStarted();
        await releasePromise;
        ctx.transfer.status = 'RECEIVED';
        return;
      }
      throw new Error('INVENTORY_TRANSFER_STATE_INVALID');
    });

    const first = ctx.service.receiveRefillRequest(
      'rider-1', requestId, ctx.transfers as any,
    );

    await firstStartedPromise;

    const second = ctx.service.receiveRefillRequest(
      'rider-1', requestId, ctx.transfers as any,
    );

    releaseFirst();

    const results = await Promise.allSettled([first, second]);

    expect(results.every(r => r.status === 'fulfilled'))
      .toBe(true);
    expect(successfulReceipts).toBe(1);
    expect(ctx.transfers.receive).toHaveBeenCalledTimes(1);
    expect(ctx.row.status).toBe('RECEIVED');
  });

  it('recovers P2034 when another receipt committed', async () => {
    const ctx = setup('DISPATCHED', 'IN_TRANSIT');

    ctx.transfers.receive.mockImplementation(async () => {
      ctx.transfer.status = 'RECEIVED';
      throw new Prisma.PrismaClientKnownRequestError(
        'Serialization conflict',
        { code: 'P2034', clientVersion: 'test' },
      );
    });

    const result = await ctx.service.receiveRefillRequest(
      'rider-1', requestId, ctx.transfers as any,
    );

    expect(result?.status).toBe('RECEIVED');
    expect(ctx.transfers.receive).toHaveBeenCalledTimes(1);
    expect(ctx.updateMany).toHaveBeenCalledTimes(1);
  });

  it('propagates P2034 if transfer remains in transit', async () => {
    const ctx = setup('DISPATCHED', 'IN_TRANSIT');

    ctx.transfers.receive.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError(
        'Serialization conflict',
        { code: 'P2034', clientVersion: 'test' },
      ),
    );

    await expect(ctx.service.receiveRefillRequest(
      'rider-1', requestId, ctx.transfers as any,
    )).rejects.toMatchObject({ code: 'P2034' });

    expect(ctx.row.status).toBe('DISPATCHED');
    expect(ctx.updateMany).not.toHaveBeenCalled();
  });

  it('does not mask receipt authorization failures', async () => {
    const ctx = setup('DISPATCHED', 'IN_TRANSIT');

    ctx.transfers.receive.mockRejectedValue(
      new Error('INVENTORY_PERMISSION_DENIED'),
    );

    await expect(ctx.service.receiveRefillRequest(
      'rider-1', requestId, ctx.transfers as any,
    )).rejects.toThrow('INVENTORY_PERMISSION_DENIED');

    expect(ctx.row.status).toBe('DISPATCHED');
    expect(ctx.updateMany).not.toHaveBeenCalled();
  });

  it('recovers when another Checker verified the transfer', async () => {
    const ctx = setup('RECEIVED', 'RECEIVED');

    ctx.transfers.verify.mockImplementation(async () => {
      ctx.transfer.status = 'VERIFIED';
      throw new Prisma.PrismaClientKnownRequestError(
        'Serialization conflict',
        { code: 'P2034', clientVersion: 'test' },
      );
    });

    const result = await ctx.service.completeRefillRequest(
      'checker-1', requestId, ctx.transfers as any,
    );

    expect(result?.status).toBe('COMPLETED');
    expect(ctx.transfers.verify).toHaveBeenCalledTimes(1);
    expect(ctx.transfers.settle).toHaveBeenCalledTimes(1);
  });

  it('recovers when another Checker settled the transfer', async () => {
    const ctx = setup('RECEIVED', 'VERIFIED');

    ctx.transfers.settle.mockImplementation(async () => {
      ctx.transfer.status = 'COMPLETED';
      throw new Prisma.PrismaClientKnownRequestError(
        'Serialization conflict',
        { code: 'P2034', clientVersion: 'test' },
      );
    });

    const result = await ctx.service.completeRefillRequest(
      'checker-1', requestId, ctx.transfers as any,
    );

    expect(result?.status).toBe('COMPLETED');
    expect(ctx.transfers.settle).toHaveBeenCalledTimes(1);
  });

  it('propagates verify conflict when transfer is unchanged', async () => {
    const ctx = setup('RECEIVED', 'RECEIVED');

    ctx.transfers.verify.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError(
        'Serialization conflict',
        { code: 'P2034', clientVersion: 'test' },
      ),
    );

    await expect(ctx.service.completeRefillRequest(
      'checker-1', requestId, ctx.transfers as any,
    )).rejects.toMatchObject({ code: 'P2034' });

    expect(ctx.transfers.settle).not.toHaveBeenCalled();
    expect(ctx.updateMany).not.toHaveBeenCalled();
  });

  it('does not mask Checker authorization failures', async () => {
    const ctx = setup('RECEIVED', 'RECEIVED');

    ctx.transfers.verify.mockRejectedValue(
      new Error('INVENTORY_PERMISSION_DENIED'),
    );

    await expect(ctx.service.completeRefillRequest(
      'checker-1', requestId, ctx.transfers as any,
    )).rejects.toThrow('INVENTORY_PERMISSION_DENIED');

    expect(ctx.transfers.settle).not.toHaveBeenCalled();
    expect(ctx.updateMany).not.toHaveBeenCalled();
  });

  it('rejects completed replay when transfer is not settled', async () => {
    const ctx = setup('COMPLETED', 'VERIFIED');

    await expect(ctx.service.completeRefillRequest(
      'checker-1', requestId, ctx.transfers as any,
    )).rejects.toThrow('REFILL_COMPLETE_TRANSFER_STATE_CONFLICT');

    expect(ctx.transfers.verify).not.toHaveBeenCalled();
    expect(ctx.transfers.settle).not.toHaveBeenCalled();
  });

  it('requires confirmed settlement before completing refill', async () => {
    const ctx = setup('RECEIVED', 'VERIFIED');

    ctx.transfers.settle.mockResolvedValue({
      replayed: true,
    });

    await expect(ctx.service.completeRefillRequest(
      'checker-1', requestId, ctx.transfers as any,
    )).rejects.toThrow('REFILL_COMPLETE_TRANSFER_STATE_CONFLICT');

    expect(ctx.row.status).toBe('RECEIVED');
    expect(ctx.updateMany).not.toHaveBeenCalled();
  });

  it('rejects completion before Rider receipt', async () => {
    const ctx = setup('DISPATCHED', 'IN_TRANSIT');

    await expect(ctx.service.completeRefillRequest(
      'checker-1', requestId, ctx.transfers as any,
    )).rejects.toThrow('REFILL_COMPLETE_STATE_INVALID');

    expect(ctx.transfers.verify).not.toHaveBeenCalled();
    expect(ctx.transfers.settle).not.toHaveBeenCalled();
  });
});
