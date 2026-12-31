import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  MenuController,
  parseCatalogDemand,
} from './menu.controller';
import { MenuService } from './menu.service';

describe('CAT-V1 demand contract', () => {
  it('accepts valid demand', () => {
    expect(
      parseCatalogDemand({
        items: [{ sku: 'COFFEE', qty: 2 }],
      }),
    ).toEqual([{ sku: 'COFFEE', qty: 2 }]);
  });

  it('aggregates duplicate SKU demand', () => {
    expect(
      parseCatalogDemand({
        items: [
          { sku: 'COFFEE', qty: 2 },
          { sku: 'COFFEE', qty: 3 },
        ],
      }),
    ).toEqual([{ sku: 'COFFEE', qty: 5 }]);
  });

  it.each([
    null,
    [],
    {},
    { items: [] },
    { items: 'invalid' },
    { items: [{ sku: '', qty: 1 }] },
    { items: [{ sku: ' COFFEE', qty: 1 }] },
    { items: [{ sku: 'X'.repeat(65), qty: 1 }] },
    { items: [{ sku: 'COFFEE', qty: 0 }] },
    { items: [{ sku: 'COFFEE', qty: -1 }] },
    { items: [{ sku: 'COFFEE', qty: 1.5 }] },
    { items: [{ sku: 'COFFEE', qty: '2' }] },
    { items: [{ sku: 'COFFEE', qty: Infinity }] },
    {
      items: [
        { sku: 'COFFEE', qty: 1, price: 1 },
      ],
    },
    {
      items: [{ sku: 'COFFEE', qty: 1 }],
      extra: true,
    },
    {
      items: Array.from(
        { length: 101 },
        () => ({ sku: 'COFFEE', qty: 1 }),
      ),
    },
    {
      items: [
        { sku: 'COFFEE', qty: Number.MAX_SAFE_INTEGER },
        { sku: 'COFFEE', qty: 1 },
      ],
    },
  ])('rejects malformed demand %#', (body) => {
    expect(() => parseCatalogDemand(body))
      .toThrow(BadRequestException);
  });
});

describe('CAT-V1 Prisma adapter', () => {
  const product = {
    id: 'product-1',
    sku: 'COFFEE',
    name: 'Coffee',
    category: 'Kopi',
    price: 15000,
    baseUnit: 'cup',
    isActive: true,
  };

  const soldOut = {
    ...product,
    id: 'product-2',
    sku: 'MATCHA',
    name: 'Matcha',
  };

  const cart = {
    id: 'cart-1',
    code: '503',
    isActive: true,
  };

  const assignment = {
    id: 'assignment-1',
    riderUserId: 'rider-1',
    pushcartId: cart.id,
    startsAt: new Date('2020-01-01T00:00:00Z'),
    endsAt: null,
    revokedAt: null,
    rider: {
      isActive: true,
      roles: [{ role: { code: 'RIDER' } }],
    },
  };

  const balance = {
    id: 'balance-1',
    locationId: 'location-1',
    batchId: 'batch-1',
    bucket: 'AVAILABLE',
    quantityOnHand: 10,
    quantityHeld: 3,
    location: {
      pushcartId: cart.id,
      warehouseId: null,
    },
    batch: {
      productId: product.id,
      expiresAt: null,
    },
  };

  function fixture() {
    const tx = {
      product: {
        findMany: jest.fn().mockResolvedValue(
          [product, soldOut],
        ),
      },
      pushcart: {
        findMany: jest.fn().mockResolvedValue([cart]),
      },
      riderPushcartAssignment: {
        findMany: jest.fn().mockResolvedValue(
          [assignment],
        ),
      },
      stockBalance: {
        findMany: jest.fn().mockResolvedValue(
          [balance],
        ),
      },
    };

    const transaction = jest.fn(
      async (
        callback: (client: typeof tx) => Promise<unknown>,
        _options: unknown,
      ) => callback(tx),
    );

    const prisma = {
      $transaction: transaction,
    } as unknown as PrismaService;

    const service = new MenuService(prisma);

    return {
      tx,
      transaction,
      service,
      controller: new MenuController(service),
    };
  }

  it('returns CAT-V1 metadata and authoritative stock', async () => {
    const { controller } = fixture();
    const result = await controller.getMenu();

    expect(result.availabilityScope)
      .toBe('ELIGIBLE_PUSHCARTS');

    expect(result.snapshotAt)
      .toMatch(/Z$/);

    expect(result.businessDate)
      .toMatch(/^\d{4}-\d{2}-\d{2}$/);

    expect(result.items).toEqual([
      {
        ...product,
        availableQuantity: 7,
        isAvailable: true,
      },
      {
        ...soldOut,
        availableQuantity: 0,
        isAvailable: false,
      },
    ]);
  });

  it('uses consistent read transaction', async () => {
    const { service, transaction } = fixture();

    await service.listActiveMenu();

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(transaction).toHaveBeenCalledWith(
      expect.any(Function),
      {
        isolationLevel:
          Prisma.TransactionIsolationLevel.RepeatableRead,
      },
    );
  });

  it('requests active products only', async () => {
    const { service, tx } = fixture();

    await service.listActiveMenu();

    expect(tx.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isActive: true },
      }),
    );
  });

  it('does not hide assignment conflicts in query', async () => {
    const { service, tx } = fixture();

    await service.listActiveMenu();

    const query =
      tx.riderPushcartAssignment.findMany.mock.calls[0][0];

    expect(query.where.revokedAt).toBeNull();
    expect(query.where).not.toHaveProperty('rider');
    expect(query.where).not.toHaveProperty('pushcart');
  });

  it('returns empty catalog without dummy products', async () => {
    const { service, tx } = fixture();

    tx.product.findMany.mockResolvedValue([]);

    expect((await service.listActiveMenu()).items)
      .toEqual([]);
  });

  it('excludes warehouse stock', async () => {
    const { service, tx } = fixture();

    tx.stockBalance.findMany.mockResolvedValue([
      {
        ...balance,
        location: {
          pushcartId: null,
          warehouseId: 'warehouse-1',
        },
      },
    ]);

    const result = await service.listActiveMenu();

    expect(result.items[0].availableQuantity).toBe(0);
  });

  it('excludes inactive rider stock', async () => {
    const { service, tx } = fixture();

    tx.riderPushcartAssignment.findMany.mockResolvedValue([
      {
        ...assignment,
        rider: {
          ...assignment.rider,
          isActive: false,
        },
      },
    ]);

    const result = await service.listActiveMenu();

    expect(result.items[0].availableQuantity).toBe(0);
  });

  it('returns only public eligible cart identity', async () => {
    const { controller } = fixture();

    const result = await controller.getEligiblePushcarts({
      items: [{ sku: 'COFFEE', qty: 7 }],
    });

    expect(result.eligiblePushcarts).toEqual([
      { id: cart.id, code: cart.code },
    ]);

    expect(Object.keys(result).sort()).toEqual([
      'eligiblePushcarts',
      'snapshotAt',
    ]);
  });

  it('rejects insufficient cart stock', async () => {
    const { controller } = fixture();

    const result = await controller.getEligiblePushcarts({
      items: [{ sku: 'COFFEE', qty: 8 }],
    });

    expect(result.eligiblePushcarts).toEqual([]);
  });

  it('rejects mixed demand with unavailable product', async () => {
    const { controller } = fixture();

    const result = await controller.getEligiblePushcarts({
      items: [
        { sku: 'COFFEE', qty: 1 },
        { sku: 'MATCHA', qty: 1 },
      ],
    });

    expect(result.eligiblePushcarts).toEqual([]);
  });

  it('rejects unknown or inactive SKU', async () => {
    const { controller } = fixture();

    await expect(
      controller.getEligiblePushcarts({
        items: [{ sku: 'UNKNOWN', qty: 1 }],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('propagates database failure without fake catalog', async () => {
    const { service, tx } = fixture();

    tx.product.findMany.mockRejectedValue(
      new Error('Database unavailable'),
    );

    await expect(service.listActiveMenu())
      .rejects.toThrow('Database unavailable');
  });
});
