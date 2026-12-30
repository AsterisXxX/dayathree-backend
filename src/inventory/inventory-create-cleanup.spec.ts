import { InventoryService } from './inventory.service';

describe('Inventory refill create regression', () => {
  const assignment = {
    id: 'assignment-1',
    pushcart: {
      id: 'cart-1',
      inventoryLocation: { id: 'location-1' },
    },
  };

  const dto = {
    kind: 'REFILL' as const,
    items: [{ productId: 'product-1', quantity: 5 }],
    expectedAssignmentId: 'assignment-1',
    expectedCartId: 'cart-1',
    expectedLocationId: 'location-1',
    location: 'Test Location',
  };

  function setup(assignments: unknown[] = [assignment]) {
    const tx = {
      riderPushcartAssignment: {
        findMany: jest.fn().mockResolvedValue(assignments),
      },
      refillRequest: {
        create: jest.fn().mockResolvedValue({ id: 'created' }),
      },
    };

    const service = Object.create(
      InventoryService.prototype,
    ) as InventoryService;

    const runSerializableWithRetry = jest.fn(
      async (work: (client: typeof tx) => Promise<unknown>) =>
        work(tx),
    );

    const resolveRefillItems = jest.fn().mockResolvedValue([
      { productId: 'product-1', quantity: 5 },
    ]);

    const fetchRefillRow = jest.fn().mockResolvedValue({
      id: 'created',
      status: 'PENDING',
    });

    Object.assign(service, {
      runSerializableWithRetry,
      resolveRefillItems,
      fetchRefillRow,
    });

    return {
      service,
      tx,
      runSerializableWithRetry,
      fetchRefillRow,
    };
  }

  it('creates refill inside the existing transaction', async () => {
    const ctx = setup();

    await ctx.service.createRefillRequest(
      'rider-1',
      dto,
    );

    expect(ctx.runSerializableWithRetry)
      .toHaveBeenCalledTimes(1);

    expect(ctx.tx.refillRequest.create)
      .toHaveBeenCalledWith({
        data: expect.objectContaining({
          id: expect.any(String),
          kind: 'REFILL',
          status: 'PENDING',
          riderUserId: 'rider-1',
          pushcartId: 'cart-1',
          location: 'Test Location',
          items: [
            { productId: 'product-1', quantity: 5 },
          ],
        }),
      });

    expect(ctx.fetchRefillRow)
      .toHaveBeenCalledTimes(1);
  });

  it('rejects changed or missing assignments', async () => {
    const ctx = setup([]);

    await expect(
      ctx.service.createRefillRequest('rider-1', dto),
    ).rejects.toThrow('RIDER_ASSIGNMENT_CHANGED');

    expect(ctx.tx.refillRequest.create)
      .not.toHaveBeenCalled();

    expect(ctx.fetchRefillRow)
      .not.toHaveBeenCalled();
  });

  it('rejects mismatched expected cart', async () => {
    const ctx = setup();

    await expect(
      ctx.service.createRefillRequest('rider-1', {
        ...dto,
        expectedCartId: 'wrong-cart',
      }),
    ).rejects.toThrow('RIDER_ASSIGNMENT_CHANGED');

    expect(ctx.tx.refillRequest.create)
      .not.toHaveBeenCalled();
  });
});
