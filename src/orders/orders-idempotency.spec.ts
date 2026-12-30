import { BadRequestException, ConflictException } from '@nestjs/common';
import { OrdersService } from './orders.service';

describe('OrdersService idempotency cleanup', () => {
  const customerId = 'customer-1';

  const dto = {
    channel: 'ANTAR_KUY',
    pointName: 'Gerobak 503',
    pointAddress: 'Jakarta',
    note: 'Tanpa gula',
    couponCode: 'KUYHEMAT',
    items: [{ sku: 'KOPI-SUSU', qty: 2 }],
  };

  function setup(existing: any = null) {
    const tx = {
      $executeRaw: jest.fn().mockResolvedValue(undefined),
      customerOrder: {
        findFirst: jest.fn().mockResolvedValue(existing),
        create: jest.fn().mockResolvedValue({
          id: 'new-order',
          status: 'CREATED',
        }),
      },
      product: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'product-1',
          sku: 'KOPI-SUSU',
          name: 'Kopi Susu',
          price: 15000,
          isActive: true,
        }),
      },
    };

    const prisma = {
      $transaction: jest.fn(async (fn: any) => fn(tx)),
    };

    const service = new OrdersService(prisma as any);

    return { service, tx, prisma };
  }

  const existingOrder = {
    id: 'existing-order',
    customerId,
    channel: 'ANTAR_KUY',
    pointName: 'Gerobak 503',
    pointAddress: 'Jakarta',
    note: 'Tanpa gula [IDEM:retry_123]',
    couponCode: 'KUYHEMAT',
    items: [{ sku: 'KOPI-SUSU', qty: 2 }],
  };

  it('returns an existing order for an identical replay', async () => {
    const { service, tx } = setup(existingOrder);

    const result = await service.createOrder(customerId, dto, 'retry_123');

    expect(result.order).toBe(existingOrder);
    expect(tx.customerOrder.create).not.toHaveBeenCalled();
    expect(tx.customerOrder.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          customerId,
          OR: [
            { note: '[IDEM:retry_123]' },
            { note: { endsWith: ' [IDEM:retry_123]' } },
          ],
        }),
      }),
    );
  });

  it('rejects replay with different quantities', async () => {
    const { service, tx } = setup(existingOrder);

    await expect(
      service.createOrder(
        customerId,
        { ...dto, items: [{ sku: 'KOPI-SUSU', qty: 3 }] },
        'retry_123',
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.customerOrder.create).not.toHaveBeenCalled();
  });

  it('rejects invalid idempotency keys', async () => {
    const { service, prisma } = setup();

    await expect(
      service.createOrder(customerId, dto, 'invalid key'),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects notes exceeding the database column limit', async () => {
    const { service, prisma } = setup();

    await expect(
      service.createOrder(
        customerId,
        { ...dto, note: 'x'.repeat(250) },
        'retry_123',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects reserved idempotency markers in notes', async () => {
    const { service, prisma } = setup();

    await expect(
      service.createOrder(
        customerId,
        { ...dto, note: 'test [IDEM:other]' },
        'retry_123',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('creates a new order when no matching key exists', async () => {
    const { service, tx } = setup();

    const result = await service.createOrder(customerId, dto, 'retry_123');

    expect(result.order.id).toBe('new-order');
    expect(tx.customerOrder.create).toHaveBeenCalledTimes(1);

    const data = tx.customerOrder.create.mock.calls[0][0].data;
    expect(data.note).toBe('Tanpa gula [IDEM:retry_123]');
    expect(data.status).toBe('CREATED');
  });
});
