import { InventoryService } from './inventory.service';

describe('Refill approval reference stability', () => {
  const requestId = '3730cafa-1111-4111-8111-111111111111';

  function setup(kind: 'REFILL' | 'TOMORROW') {
    const service = Object.create(
      InventoryService.prototype,
    ) as InventoryService;

    const prepare = jest.fn().mockRejectedValue(
      new Error('SIMULATED_PREPARE_FAILURE'),
    );

    Object.assign(service, {
      getActiveWarehouseForActor: jest.fn().mockResolvedValue({
        id: 'warehouse-1',
      }),
      fetchRefillRow: jest.fn().mockResolvedValue({
        id: requestId,
        kind,
        status: 'PENDING',
        pushcartId: 'cart-1',
        transferId: null,
        referenceCode: null,
        handover: 'Rider ambil',
      }),
      resolveRefillItems: jest.fn().mockResolvedValue([
        { productId: 'product-1', quantity: 5 },
      ]),
    });

    return {
      service,
      prepare,
      transfers: { prepare } as any,
    };
  }

  it.each(['REFILL', 'TOMORROW'] as const)(
    'uses stable reference and operation key for %s retries',
    async (kind) => {
      const ctx = setup(kind);
      const dto = {
        items: [{ productId: 'product-1', quantity: 5 }],
      } as any;

      for (let i = 0; i < 2; i++) {
        await expect(
          (ctx.service as any).approveRefillRequest(
            'checker-1',
            requestId,
            dto,
            ctx.transfers,
          ),
        ).rejects.toThrow('SIMULATED_PREPARE_FAILURE');
      }

      expect(ctx.prepare).toHaveBeenCalledTimes(2);

      const first = ctx.prepare.mock.calls[0][1];
      const second = ctx.prepare.mock.calls[1][1];

      expect(first).toEqual(second);
      expect(first.operationKey).toBe(
        `refill-prep-${requestId}`,
      );
      expect(first.referenceCode).toBe(
        `${kind === 'REFILL' ? 'RFL' : 'BSK'}-` +
        requestId.replace(/-/g, '').toUpperCase(),
      );
    },
  );
});
