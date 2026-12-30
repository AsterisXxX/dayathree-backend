import { InventoryService } from './inventory.service';

describe('Refill approval retry after persisted claim', () => {
  const requestId = '3730cafa-1111-4111-8111-111111111111';

  function setup(kind: 'REFILL' | 'TOMORROW') {
    const row = {
      id: requestId,
      kind,
      status: 'PENDING',
      pushcartId: 'cart-1',
      warehouseId: null as string | null,
      transferId: null as string | null,
      referenceCode: null as string | null,
      handover: 'Rider ambil',
      note: null as string | null,
      items: [] as Array<{
        productId: string;
        productName: string;
        quantity: number;
      }>,
    };

    const prepare = jest
      .fn()
      .mockRejectedValue(new Error('SIMULATED_PREPARE_FAILURE'));

    const updateMany = jest
      .fn()
      .mockImplementation(async ({ where, data }: any) => {
        if (where.id !== requestId) return { count: 0 };
        if (where.status !== row.status) return { count: 0 };

        Object.assign(row, data);
        return { count: 1 };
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
      fetchRefillRow: jest.fn().mockImplementation(async () => ({
        ...row,
        items: row.items.map((item) => ({ ...item })),
      })),
      resolveRefillItems: jest.fn().mockResolvedValue([
        {
          productId: 'product-1',
          productName: 'Kopi Susu',
          quantity: 5,
        },
      ]),
    });

    return {
      service,
      row,
      prepare,
      updateMany,
      transfers: { prepare } as any,
    };
  }

  it.each(['REFILL', 'TOMORROW'] as const)(
    'reuses persisted approval intent for %s',
    async (kind) => {
      const ctx = setup(kind);

      const dto = {
        items: [{ productName: 'Kopi Susu', quantity: 5 }],
      } as any;

      await expect(
        (ctx.service as any).approveRefillRequest(
          'checker-1',
          requestId,
          dto,
          ctx.transfers,
        ),
      ).rejects.toThrow('SIMULATED_PREPARE_FAILURE');

      expect(ctx.row.status).toBe('APPROVED');
      expect(ctx.row.warehouseId).toBe('warehouse-1');
      expect(ctx.row.items).toHaveLength(1);
      expect(ctx.updateMany).toHaveBeenCalledTimes(1);

      await expect(
        (ctx.service as any).approveRefillRequest(
          'checker-1',
          requestId,
          dto,
          ctx.transfers,
        ),
      ).rejects.toThrow('SIMULATED_PREPARE_FAILURE');

      expect(ctx.prepare).toHaveBeenCalledTimes(2);

      const first = ctx.prepare.mock.calls[0][1];
      const second = ctx.prepare.mock.calls[1][1];

      expect(first).toEqual(second);

      expect(first.operationKey).toBe(`refill-prep-${requestId}`);

      expect(first.referenceCode).toBe(
        `${kind === 'REFILL' ? 'RFL' : 'BSK'}-` +
          requestId.replace(/-/g, '').toUpperCase(),
      );

      expect(first.items).toEqual([{ productId: 'product-1', quantity: 5 }]);

      expect(ctx.row.status).toBe('APPROVED');
    },
  );
});
