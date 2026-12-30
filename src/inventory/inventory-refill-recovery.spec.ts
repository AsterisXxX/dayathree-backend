import { InventoryService } from './inventory.service';

describe('Refill approval partial failure recovery', () => {
  const requestId = '3730cafa-1111-4111-8111-111111111111';
  const transferId = '4840cafa-2222-4222-8222-222222222222';

  it('recovers after preparation succeeds but linking fails', async () => {
    const row = {
      id: requestId,
      kind: 'REFILL',
      status: 'APPROVED',
      pushcartId: 'cart-1',
      warehouseId: 'warehouse-1',
      transferId: null as string | null,
      referenceCode: 'RFL-' + requestId.replace(/-/g, '').toUpperCase(),
      handover: 'Rider ambil',
      note: null,
      items: [
        {
          productId: 'product-1',
          productName: 'Kopi Susu',
          quantity: 5,
        },
      ],
    };

    let failLinkOnce = true;

    const updateMany = jest.fn(async ({ where, data }: any) => {
      if (where.id !== row.id || where.status !== row.status) {
        return { count: 0 };
      }

      if ('transferId' in where && where.transferId !== row.transferId) {
        return { count: 0 };
      }

      if (data.transferId && failLinkOnce) {
        failLinkOnce = false;
        return { count: 0 };
      }

      Object.assign(row, data);
      return { count: 1 };
    });

    const prepare = jest.fn().mockResolvedValue({
      transfer: { id: transferId, status: 'PREPARED' },
      replayed: false,
    });

    const dispatch = jest.fn().mockResolvedValue({
      transfer: { id: transferId, status: 'IN_TRANSIT' },
    });

    const service = Object.create(
      InventoryService.prototype,
    ) as InventoryService;

    Object.assign(service, {
      prisma: {
        refillRequest: { updateMany },
      },
      getActiveWarehouseForActor: jest.fn().mockResolvedValue({
        id: 'warehouse-1',
      }),
      fetchRefillRow: jest.fn(async () => ({
        ...row,
        items: row.items.map((x) => ({ ...x })),
      })),
    });

    const transfers = { prepare, dispatch } as any;
    const dto = {
      items: [{ productName: 'Kopi Susu', quantity: 5 }],
    } as any;

    await expect(
      service.approveRefillRequest('checker-1', requestId, dto, transfers),
    ).rejects.toThrow('REFILL_TRANSFER_LINK_CONFLICT');

    expect(row.status).toBe('APPROVED');
    expect(row.transferId).toBeNull();
    expect(dispatch).not.toHaveBeenCalled();

    // Simulate an idempotent replay returning the same transfer.
    prepare.mockResolvedValue({
      transfer: { id: transferId, status: 'PREPARED' },
      replayed: true,
    });

    const result = await service.approveRefillRequest(
      'checker-1',
      requestId,
      dto,
      transfers,
    );

    expect(result.status).toBe('DISPATCHED');
    expect(result.transferId).toBe(transferId);
    expect(prepare).toHaveBeenCalledTimes(2);
    expect(dispatch).toHaveBeenCalledTimes(1);

    expect(prepare.mock.calls[0][1]).toEqual(prepare.mock.calls[1][1]);

    expect(dispatch).toHaveBeenCalledWith(
      'checker-1',
      transferId,
      `refill-disp-${requestId}`,
    );
  });
});
