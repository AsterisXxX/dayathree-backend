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

  const existingOrder = {
    id: 'existing-order',
    customerId,
    channel: 'ANTAR_KUY',
    pointName: 'Gerobak 503',
    pointAddress: 'Jakarta',
    note: 'Tanpa gula',
    couponCode: 'KUYHEMAT',
    items: [{ sku: 'KOPI-SUSU', qty: 2 }],
  };

  const legacyOrder = {
    ...existingOrder,
    note: 'Tanpa gula [IDEM:retry_123]',
  };

  function setup(
    options: {
      recorded?: any;
      legacy?: any;
    } = {},
  ) {
    const tx = {
      $executeRaw: jest.fn().mockResolvedValue(undefined),
      orderIdempotency: {
        findUnique: jest.fn().mockResolvedValue(options.recorded ?? null),
        create: jest.fn().mockResolvedValue({ id: 'record-1' }),
      },
      customerOrder: {
        findFirst: jest.fn().mockResolvedValue(options.legacy ?? null),
        create: jest.fn().mockResolvedValue({
          id: 'new-order',
          status: 'CREATED',
          note: dto.note,
          items: dto.items,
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

    return {
      service: new OrdersService(prisma as any),
      tx,
      prisma,
    };
  }

  it('creates a new order with separate idempotency record', async () => {
    const { service, tx } = setup();

    const result = await service.createOrder(customerId, dto, 'retry_123');

    expect(result.order.id).toBe('new-order');
    expect(tx.customerOrder.create).toHaveBeenCalledTimes(1);
    expect(tx.orderIdempotency.create).toHaveBeenCalledTimes(1);

    const orderData = tx.customerOrder.create.mock.calls[0][0].data;
    expect(orderData.note).toBe('Tanpa gula');

    const recordData = tx.orderIdempotency.create.mock.calls[0][0].data;
    expect(recordData).toEqual(
      expect.objectContaining({
        customerId,
        key: 'retry_123',
        orderId: 'new-order',
        requestHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
    );
  });

  it('returns an existing order for an identical table replay', async () => {
    const first = setup();
    await first.service.createOrder(customerId, dto, 'retry_123');

    const requestHash =
      first.tx.orderIdempotency.create.mock.calls[0][0].data.requestHash;

    const { service, tx } = setup({
      recorded: { requestHash, order: existingOrder },
    });

    const result = await service.createOrder(customerId, dto, 'retry_123');

    expect(result.order).toBe(existingOrder);
    expect(tx.customerOrder.create).not.toHaveBeenCalled();
    expect(tx.customerOrder.findFirst).not.toHaveBeenCalled();
    expect(tx.orderIdempotency.create).not.toHaveBeenCalled();
  });

  it('rejects a different payload using an existing key', async () => {
    const { service, tx } = setup({
      recorded: { requestHash: 'different-hash', order: existingOrder },
    });

    await expect(
      service.createOrder(customerId, dto, 'retry_123'),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.customerOrder.create).not.toHaveBeenCalled();
  });

  it('recognizes an identical legacy replay', async () => {
    const { service, tx } = setup({ legacy: legacyOrder });

    const result = await service.createOrder(customerId, dto, 'retry_123');

    expect(result.order).toBe(legacyOrder);
    expect(tx.customerOrder.create).not.toHaveBeenCalled();
    expect(tx.orderIdempotency.create).not.toHaveBeenCalled();
  });

  it('rejects a conflicting legacy replay', async () => {
    const { service, tx } = setup({ legacy: legacyOrder });

    await expect(
      service.createOrder(
        customerId,
        { ...dto, items: [{ sku: 'KOPI-SUSU', qty: 3 }] },
        'retry_123',
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.customerOrder.create).not.toHaveBeenCalled();
  });

  it('rejects invalid keys before opening a transaction', async () => {
    const { service, prisma } = setup();

    await expect(
      service.createOrder(customerId, dto, 'invalid key'),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('accepts a 64-character idempotency key', async () => {
    const { service, tx } = setup();
    const key = 'a'.repeat(64);

    await service.createOrder(customerId, dto, key);

    expect(tx.orderIdempotency.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ key }),
    });
  });

  it('rejects a 65-character idempotency key before transaction', async () => {
    const { service, prisma } = setup();

    await expect(
      service.createOrder(customerId, dto, 'a'.repeat(65)),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('creates independent orders for different idempotency keys', async () => {
    const { service, tx } = setup();

    await service.createOrder(customerId, dto, 'checkout_a');
    await service.createOrder(customerId, dto, 'checkout_b');

    expect(tx.customerOrder.create).toHaveBeenCalledTimes(2);
    expect(tx.orderIdempotency.create).toHaveBeenCalledTimes(2);

    const keys = tx.orderIdempotency.create.mock.calls.map(
      (call: any) => call[0].data.key,
    );
    expect(keys).toEqual(['checkout_a', 'checkout_b']);
  });

  it('accepts a full 255-character customer note', async () => {
    const { service, tx } = setup();
    const note = 'x'.repeat(255);

    await service.createOrder(customerId, { ...dto, note }, 'retry_123');

    expect(tx.customerOrder.create.mock.calls[0][0].data.note).toBe(note);
  });

  it('rejects notes longer than 255 characters', async () => {
    const { service, prisma } = setup();

    await expect(
      service.createOrder(
        customerId,
        { ...dto, note: 'x'.repeat(256) },
        'retry_123',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects empty items before opening a transaction', async () => {
    const { service, prisma } = setup();

    await expect(
      service.createOrder(customerId, { ...dto, items: [] }, 'retry_123'),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('does not create an idempotency record without a key', async () => {
    const { service, tx } = setup();

    await service.createOrder(customerId, dto);

    expect(tx.orderIdempotency.findUnique).not.toHaveBeenCalled();
    expect(tx.orderIdempotency.create).not.toHaveBeenCalled();
    expect(tx.customerOrder.create).toHaveBeenCalledTimes(1);
  });

  it('normalizes duplicate SKU quantities consistently', async () => {
    const first = setup();

    await first.service.createOrder(
      customerId,
      {
        ...dto,
        items: [
          { sku: 'KOPI-SUSU', qty: 1 },
          { sku: 'kopi-susu', qty: 1 },
        ],
      },
      'retry_123',
    );

    const requestHash =
      first.tx.orderIdempotency.create.mock.calls[0][0].data.requestHash;

    const second = setup({
      recorded: { requestHash, order: existingOrder },
    });

    const result = await second.service.createOrder(
      customerId,
      dto,
      'retry_123',
    );

    expect(result.order).toBe(existingOrder);
    expect(second.tx.customerOrder.create).not.toHaveBeenCalled();
  });
});
