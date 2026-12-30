import { ConflictException } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { PrismaService } from '../prisma/prisma.service';

describe('OrdersService - checkout idempotency', () => {
  const customerId = '11111111-1111-4111-8111-111111111111';

  const dto = (note = 'Catatan QA') => ({
    channel: 'ANTAR_KUY',
    pointName: 'Titik QA',
    pointAddress: 'Alamat pengujian',
    note,
    items: [{ sku: 'KOPI-SUSU', qty: 1 }],
  });

  function setup() {
    const records = new Map<string, any>();
    let sequence = 0;

    const tx = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      orderIdempotency: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          return Promise.resolve(
            records.get(
              `${where.customerId_key.customerId}:${where.customerId_key.key}`,
            ) ?? null,
          );
        }),
        create: jest.fn().mockImplementation(({ data }) => {
          const order = createdOrders.find((o) => o.id === data.orderId);
          records.set(`${data.customerId}:${data.key}`, {
            ...data,
            order,
          });
          return Promise.resolve(data);
        }),
      },
      customerOrder: {
        create: jest.fn().mockImplementation(({ data }) => {
          if (data.note && data.note.length > 255) {
            throw new Error('P2000: note exceeds varchar(255)');
          }
          const order = { id: `order-${++sequence}`, ...data };
          createdOrders.push(order);
          return Promise.resolve(order);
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

    const createdOrders: any[] = [];

    const prisma = {
      $transaction: jest.fn().mockImplementation(async (fn) => fn(tx)),
    };

    return {
      service: new OrdersService(
        prisma as unknown as PrismaService,
      ),
      tx,
    };
  }

  it('preserves 255-character note without metadata', async () => {
    const { service, tx } = setup();
    const note = 'A'.repeat(255);

    await service.createOrder(
      customerId,
      dto(note),
      'qa-key-note',
    );

    expect(tx.customerOrder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ note }),
      }),
    );
    expect(tx.orderIdempotency.create).toHaveBeenCalledTimes(1);
  });

  it('returns the same order on identical retry', async () => {
    const { service, tx } = setup();

    const first = await service.createOrder(
      customerId, dto(), 'qa-key-retry',
    );
    const second = await service.createOrder(
      customerId, dto(), 'qa-key-retry',
    );

    expect(second.order.id).toBe(first.order.id);
    expect(tx.customerOrder.create).toHaveBeenCalledTimes(1);
  });

  it('rejects a changed payload using the same key', async () => {
    const { service, tx } = setup();

    await service.createOrder(
      customerId, dto(), 'qa-key-conflict',
    );

    await expect(
      service.createOrder(
        customerId,
        dto('Catatan berbeda'),
        'qa-key-conflict',
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.customerOrder.create).toHaveBeenCalledTimes(1);
  });

  it('creates separate orders with different keys', async () => {
    const { service, tx } = setup();

    const first = await service.createOrder(
      customerId, dto(), 'key-1',
    );
    const second = await service.createOrder(
      customerId, dto(), 'key-2',
    );

    expect(first.order.id).not.toBe(second.order.id);
    expect(tx.customerOrder.create).toHaveBeenCalledTimes(2);
  });

  it('rejects keys longer than 128 characters', async () => {
    const { service, tx } = setup();

    await expect(
      service.createOrder(
        customerId, dto(), 'x'.repeat(129),
      ),
    ).rejects.toThrow('Idempotency key maksimal 128 karakter');

    expect(tx.customerOrder.create).not.toHaveBeenCalled();
  });
});
