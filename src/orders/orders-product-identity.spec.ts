import {
  BadRequestException,
  ConflictException,
  ValidationPipe,
} from '@nestjs/common';
import { CreateOrderDto } from './dto/create-order.dto';
import { OrdersService } from './orders.service';

describe('CAT-V1 order product identity', () => {
  const customerId = 'customer-1';
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const otherId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const sku = 'KOPI-SUSU';
  const key = 'retry_123';

  const base: CreateOrderDto = {
    channel: 'ANTAR_KUY',
    pointName: 'Gerobak 503',
    pointAddress: 'Jakarta',
    note: 'Tanpa gula',
    items: [{ sku, qty: 2 }],
  };

  const identified: CreateOrderDto = {
    ...base,
    items: [{ sku, qty: 2, productId: id }],
  };

  function setup(recorded: any = null, legacy: any = null) {
    const tx = {
      $executeRaw: jest.fn().mockResolvedValue(undefined),
      orderIdempotency: {
        findUnique: jest.fn().mockResolvedValue(recorded),
        create: jest.fn().mockResolvedValue({ id: 'record-1' }),
      },
      customerOrder: {
        findFirst: jest.fn().mockResolvedValue(legacy),
        create: jest.fn().mockResolvedValue({
          id: 'new-order',
          status: 'CREATED',
          items: identified.items,
        }),
      },
      product: {
        findFirst: jest.fn().mockResolvedValue({
          id,
          sku,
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
      prisma,
      tx,
    };
  }

  function stored(productId: string | null = id) {
    return {
      ...base,
      id: 'existing-order',
      customerId,
      couponCode: null,
      items: [{ sku, qty: 2, productId }],
    };
  }

  async function requestHash(dto = base) {
    const h = setup();
    await h.service.createOrder(customerId, dto, key);
    return h.tx.orderIdempotency.create.mock.calls[0][0]
      .data.requestHash;
  }

  function expectNoWrites(h: ReturnType<typeof setup>) {
    expect(h.tx.customerOrder.create).not.toHaveBeenCalled();
    expect(h.tx.orderIdempotency.create).not.toHaveBeenCalled();
  }

  it('ID01 accepts SKU-only creation', async () => {
    const h = setup();
    await h.service.createOrder(customerId, base, key);
    expect(h.tx.customerOrder.create).toHaveBeenCalledTimes(1);
  });

  it('ID02 accepts matching UUID and SKU', async () => {
    const h = setup();
    await h.service.createOrder(customerId, identified, key);

    const data = h.tx.customerOrder.create.mock.calls[0][0].data;
    expect(data.items.create[0]).toEqual(
      expect.objectContaining({
        productId: id,
        sku,
        qty: 2,
        unitPrice: 15000,
        lineTotal: 30000,
      }),
    );
  });

  it('ID03 accepts uppercase UUID', async () => {
    const h = setup();
    await h.service.createOrder(customerId, {
      ...base,
      items: [{ sku, qty: 2, productId: id.toUpperCase() }],
    }, key);

    expect(h.tx.customerOrder.create).toHaveBeenCalledTimes(1);
  });

  it('ID04 rejects mismatched UUID before order creation', async () => {
    const h = setup();

    await expect(h.service.createOrder(customerId, {
      ...base,
      items: [{ sku, qty: 2, productId: otherId }],
    }, key)).rejects.toBeInstanceOf(BadRequestException);

    expectNoWrites(h);
  });

  it.each(['', 'not-a-uuid', ' ' + id, null, 123])(
    'ID05 rejects malformed identity %p before transaction',
    async (productId) => {
      const h = setup();

      await expect(h.service.createOrder(customerId, {
        ...base,
        items: [{ sku, qty: 2, productId: productId as any }],
      }, key)).rejects.toBeInstanceOf(BadRequestException);

      expect(h.prisma.$transaction).not.toHaveBeenCalled();
    },
  );

  it('ID06 rejects conflicting UUIDs for one SKU', async () => {
    const h = setup();

    await expect(h.service.createOrder(customerId, {
      ...base,
      items: [
        { sku, qty: 1, productId: id },
        { sku, qty: 1, productId: otherId },
      ],
    }, key)).rejects.toBeInstanceOf(BadRequestException);

    expect(h.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('ID07 rejects one UUID associated with multiple SKUs', async () => {
    const h = setup();

    await expect(h.service.createOrder(customerId, {
      ...base,
      items: [
        { sku, qty: 1, productId: id },
        { sku: 'LATTE', qty: 1, productId: id },
      ],
    }, key)).rejects.toBeInstanceOf(BadRequestException);

    expect(h.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('ID08 preserves hash compatibility with SKU-only orders', async () => {
    expect(await requestHash(identified)).toBe(await requestHash(base));
  });

  it('ID09 accepts recorded replay without current product lookup', async () => {
    const order = stored();
    const h = setup({ requestHash: await requestHash(), order });

    const result = await h.service.createOrder(customerId, identified, key);

    expect(result.order).toBe(order);
    expect(h.tx.product.findFirst).not.toHaveBeenCalled();
    expectNoWrites(h);
  });

  it('ID10 rejects recorded replay with conflicting UUID', async () => {
    const h = setup({
      requestHash: await requestHash(),
      order: stored(otherId),
    });

    await expect(
      h.service.createOrder(customerId, identified, key),
    ).rejects.toBeInstanceOf(ConflictException);

    expectNoWrites(h);
  });

  it('ID11 rejects unverifiable historical UUID', async () => {
    const h = setup({
      requestHash: await requestHash(),
      order: stored(null),
    });

    await expect(
      h.service.createOrder(customerId, identified, key),
    ).rejects.toBeInstanceOf(ConflictException);

    expectNoWrites(h);
  });

  it('ID12 preserves SKU-only historical replay', async () => {
    const order = stored(null);
    const h = setup({ requestHash: await requestHash(), order });

    expect(
      (await h.service.createOrder(customerId, base, key)).order,
    ).toBe(order);

    expectNoWrites(h);
  });

  it('ID13 accepts matching legacy replay', async () => {
    const order = {
      ...stored(),
      note: 'Tanpa gula [IDEM:retry_123]',
    };

    const h = setup(null, order);

    expect(
      (await h.service.createOrder(customerId, identified, key)).order,
    ).toBe(order);

    expect(h.tx.product.findFirst).not.toHaveBeenCalled();
    expectNoWrites(h);
  });

  it('ID14 rejects conflicting legacy replay', async () => {
    const h = setup(null, {
      ...stored(otherId),
      note: 'Tanpa gula [IDEM:retry_123]',
    });

    await expect(
      h.service.createOrder(customerId, identified, key),
    ).rejects.toBeInstanceOf(ConflictException);

    expectNoWrites(h);
  });

  it('ID15 rejects legacy replay with missing historical UUID', async () => {
    const h = setup(null, {
      ...stored(null),
      note: 'Tanpa gula [IDEM:retry_123]',
    });

    await expect(
      h.service.createOrder(customerId, identified, key),
    ).rejects.toBeInstanceOf(ConflictException);

    expectNoWrites(h);
  });

  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    forbidUnknownValues: true,
  });

  function validate(body: unknown) {
    return pipe.transform(body, {
      type: 'body',
      metatype: CreateOrderDto,
    });
  }

  it('ID16 DTO retains a valid nested UUID', async () => {
    const result = await validate(identified);
    expect(result.items[0].productId).toBe(id);
  });

  it('ID17 DTO accepts omitted UUID', async () => {
    const result = await validate(base);
    expect(result.items[0].productId).toBeUndefined();
  });

  it.each(['invalid', '', null, 123])(
    'ID18 DTO rejects malformed UUID %p',
    async (productId) => {
      await expect(validate({
        ...base,
        items: [{ sku, qty: 2, productId }],
      })).rejects.toBeInstanceOf(BadRequestException);
    },
  );
});
