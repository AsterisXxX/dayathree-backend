import { UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CustomerSessionService } from './customer-session.service';

describe('CustomerSessionService', () => {
  function setup() {
    const db = {
      customer: {
        findUnique: jest.fn().mockResolvedValue({
          isActive: true,
        }),
      },
      customerSession: {
        create: jest.fn().mockResolvedValue({}),
        findFirst: jest.fn().mockResolvedValue(null),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };

    const service = new CustomerSessionService(
      db as unknown as PrismaService,
    );

    return { service, db };
  }

  it('creates a random token and persists only its hash', async () => {
    const { service, db } = setup();

    const before = Date.now();
    const result = await service.create('customer-1');
    const after = Date.now();

    const duration = 24 * 60 * 60 * 1000;

    expect(result.token).toMatch(/^[a-f0-9]{64}$/);

    expect(result.expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + duration,
    );

    expect(result.expiresAt.getTime()).toBeLessThanOrEqual(
      after + duration,
    );

    const tokenHash = createHash('sha256')
      .update(result.token)
      .digest('hex');

    expect(db.customerSession.create).toHaveBeenCalledWith({
      data: {
        customerId: 'customer-1',
        tokenHash,
        expiresAt: result.expiresAt,
      },
    });

    expect(tokenHash).not.toBe(result.token);
  });

  it('uses the supplied transaction client for all session writes', async () => {
    const { service, db } = setup();

    const tx = {
      customer: {
        findUnique: jest.fn().mockResolvedValue({
          isActive: true,
        }),
      },
      customerSession: {
        create: jest.fn().mockResolvedValue({}),
      },
    };

    await service.create(
      'customer-1',
      tx as unknown as Prisma.TransactionClient,
    );

    expect(tx.customer.findUnique).toHaveBeenCalledTimes(1);
    expect(tx.customerSession.create).toHaveBeenCalledTimes(1);

    expect(db.customer.findUnique).not.toHaveBeenCalled();
    expect(db.customerSession.create).not.toHaveBeenCalled();
  });

  it('rejects inactive customer accounts before creating a session', async () => {
    const { service, db } = setup();

    db.customer.findUnique.mockResolvedValue({
      isActive: false,
    });

    await expect(
      service.create('customer-1'),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(db.customerSession.create).not.toHaveBeenCalled();
  });

  it('rejects malformed tokens without querying the database', async () => {
    const { service, db } = setup();

    await expect(service.validate('invalid-token')).resolves.toBeNull();

    expect(db.customerSession.findFirst).not.toHaveBeenCalled();
  });
});
