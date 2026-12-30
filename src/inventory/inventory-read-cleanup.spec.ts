import { InventoryService } from './inventory.service';

describe('Inventory refill read cleanup regression', () => {
  const record = {
    id: 'refill-1',
    kind: 'REFILL',
    status: 'COMPLETED',
    riderUserId: 'rider-1',
    pushcartId: 'cart-1',
    warehouseId: 'warehouse-1',
    transferId: 'transfer-1',
    referenceCode: 'RFL-001',
    items: [{ productId: 'product-1', quantity: 5 }],
    handover: 'Rider ambil',
    location: 'Taman Suropati',
    note: null,
    rejectReason: null,
    createdAt: new Date('2026-12-30T10:00:00Z'),
    updatedAt: new Date('2026-12-30T11:00:00Z'),
    rider: { fullName: 'Test Rider' },
    pushcart: { code: '503', name: 'Gerobak 503' },
    transfer: { status: 'COMPLETED' },
  };

  function setup() {
    const prisma = {
      refillRequest: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
      },
      stockBalance: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    const service = Object.create(
      InventoryService.prototype,
    ) as InventoryService;

    Object.assign(service, { prisma });

    return { service: service as any, prisma };
  }

  it('preserves refill detail response fields', async () => {
    const { service, prisma } = setup();

    prisma.refillRequest.findUnique.mockResolvedValue(record);

    const result = await service.fetchRefillRow('refill-1');

    expect(result).toMatchObject({
      id: 'refill-1',
      riderName: 'Test Rider',
      pushcartCode: '503',
      pushcartName: 'Gerobak 503',
      referenceCode: 'RFL-001',
      transferStatus: 'COMPLETED',
    });

    expect(result.rider).toBeUndefined();
    expect(result.pushcart).toBeUndefined();
    expect(result.transfer).toBeUndefined();

    expect(prisma.refillRequest.findUnique)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'refill-1' },
        }),
      );
  });

  it('returns null for a missing refill', async () => {
    const { service, prisma } = setup();

    prisma.refillRequest.findUnique.mockResolvedValue(null);

    await expect(
      service.fetchRefillRow('missing'),
    ).resolves.toBeNull();
  });

  it('scopes Rider requests to assigned pushcart', async () => {
    const { service, prisma } = setup();

    service.getActiveWarehouseForActor =
      jest.fn().mockResolvedValue(null);

    service.getActivePushcartForActor =
      jest.fn().mockResolvedValue({ id: 'cart-1' });

    prisma.refillRequest.findMany.mockResolvedValue([record]);

    const result = await service.listRefillRequests(
      'rider-1',
      'REFILL',
    );

    expect(prisma.refillRequest.findMany)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            kind: 'REFILL',
            pushcartId: 'cart-1',
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
      );

    expect(result.data[0]).toMatchObject({
      riderName: 'Test Rider',
      pushcartCode: '503',
      transferStatus: 'COMPLETED',
    });

    expect(result.warehouseStock).toEqual({});
  });

  it('allows authorized warehouse scope and stock summary', async () => {
    const { service, prisma } = setup();

    service.getActiveWarehouseForActor =
      jest.fn().mockResolvedValue({
        id: 'warehouse-1',
        inventoryLocation: { id: 'location-1' },
      });

    prisma.refillRequest.findMany.mockResolvedValue([record]);

    prisma.stockBalance.findMany.mockResolvedValue([
      {
        quantityOnHand: 12,
        quantityHeld: 2,
        batch: {
          product: { name: 'Kopi Susu' },
        },
      },
    ]);

    const result = await service.listRefillRequests(
      'checker-1',
      'TOMORROW',
    );

    expect(prisma.refillRequest.findMany)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          where: { kind: 'TOMORROW' },
          take: 100,
        }),
      );

    expect(prisma.stockBalance.findMany)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            locationId: 'location-1',
          }),
        }),
      );

    expect(result.warehouseStock).toEqual({
      'Kopi Susu': 10,
    });
  });
});
