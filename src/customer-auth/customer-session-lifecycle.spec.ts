import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CustomerSessionService } from './customer-session.service';

describe('Customer session lifecycle', () => {
  const token = 'b'.repeat(64);

  const tokenHash = createHash('sha256')
    .update(token)
    .digest('hex');

  function setup() {
    const db = {
      customerSession: {
        findFirst: jest.fn().mockResolvedValue(null),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };

    const service = new CustomerSessionService(
      db as unknown as PrismaService,
    );

    return { service, db };
  }

  it('validates a session using its hash and active session filters', async () => {
    const { service, db } = setup();

    const customer = {
      id: 'customer-1',
      email: 'customer@example.invalid',
      phone: '6281234567890',
      fullName: 'Test Customer',
    };

    db.customerSession.findFirst.mockResolvedValue({
      id: 'session-1',
      customer,
    });

    await expect(service.validate(token)).resolves.toEqual({
      sessionId: 'session-1',
      customerId: customer.id,
      email: customer.email,
      phone: customer.phone,
      fullName: customer.fullName,
      role: 'CUSTOMER',
    });

    expect(db.customerSession.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          tokenHash,
          revokedAt: null,
          expiresAt: { gt: expect.any(Date) },
          customer: { isActive: true },
        },
      }),
    );
  });

  it('rejects sessions excluded by active-session filters', async () => {
    const { service } = setup();

    await expect(service.validate(token)).resolves.toBeNull();
  });

  it('revokes only the matching non-revoked session', async () => {
    const { service, db } = setup();

    await service.revoke(token);

    expect(db.customerSession.updateMany).toHaveBeenCalledWith({
      where: {
        tokenHash,
        revokedAt: null,
      },
      data: {
        revokedAt: expect.any(Date),
      },
    });
  });

  it('supports repeated revocation without throwing', async () => {
    const { service, db } = setup();

    db.customerSession.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.revoke(token)).resolves.toBeUndefined();
  });

  it('ignores malformed tokens during revocation', async () => {
    const { service, db } = setup();

    await service.revoke('invalid-token');

    expect(db.customerSession.updateMany).not.toHaveBeenCalled();
  });
});
