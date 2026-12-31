import {
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomUUID, randomInt } from 'node:crypto';
import { PrismaService } from '../src/prisma/prisma.service';
import { PasswordService } from '../src/auth/password.service';
import { CustomerAuthService } from '../src/customer-auth/customer-auth.service';
import { CustomerSessionService } from '../src/customer-auth/customer-session.service';

describe('Customer authentication PostgreSQL integration', () => {
  let prisma: PrismaService;
  let passwords: PasswordService;
  let sessions: CustomerSessionService;
  let auth: CustomerAuthService;
  let targetVerified = false;

  const runId = randomUUID();

  const email = `auth-int-${runId}@example.invalid`;
  const rollbackEmail = `auth-rollback-${runId}@example.invalid`;
  const duplicatePhoneEmail = `auth-duplicate-${runId}@example.invalid`;

  const testEmails = [
    email,
    rollbackEmail,
    duplicatePhoneEmail,
  ];

  const phone = `628${randomInt(100000000, 999999999)}`;
  const rollbackPhone = `${phone}1`;
  const alternatePhone = `${phone}2`;

  const password = `Synthetic-${runId}!`;

  const input = {
    email,
    phone,
    password,
    fullName: 'Temporary Integration Customer',
  };

  const hashToken = (token: string) =>
    createHash('sha256').update(token).digest('hex');

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? '');

    if (
      url.hostname !== '127.0.0.1' ||
      url.port !== '55433' ||
      url.pathname !== '/dayathree_cleanup_test' ||
      url.searchParams.get('schema') !== 'public' ||
      process.env.NODE_ENV !== 'test'
    ) {
      throw new Error('BLOCKED: Unexpected database target');
    }

    prisma = new PrismaService();
    await prisma.$connect();

    const target = await prisma.$queryRaw<
      Array<{ db: string; schema: string }>
    >`
      SELECT
        current_database() AS db,
        current_schema() AS schema
    `;

    if (
      target[0]?.db !== 'dayathree_cleanup_test' ||
      target[0]?.schema !== 'public'
    ) {
      throw new Error('BLOCKED: Database identity mismatch');
    }

    expect(await prisma.customer.count()).toBe(0);
    expect(await prisma.customerSession.count()).toBe(0);

    targetVerified = true;

    passwords = new PasswordService();
    await passwords.onModuleInit();

    sessions = new CustomerSessionService(prisma);
    auth = new CustomerAuthService(
      prisma,
      passwords,
      sessions,
    );
  }, 30000);

  afterAll(async () => {
    try {
      if (targetVerified) {
        await prisma.customer.deleteMany({
          where: { email: { in: testEmails } },
        });

        expect(await prisma.customer.count()).toBe(0);
        expect(await prisma.customerSession.count()).toBe(0);

        console.log('SYNTHETIC_DATA_CLEANUP=PASS');
      }
    } finally {
      await prisma?.$disconnect();
    }
  }, 30000);

  it('registers atomically and enforces the session lifecycle', async () => {
    const registered = await auth.register(input);

    expect(registered.customer.email).toBe(email);
    expect(registered.customer.role).toBe('CUSTOMER');

    const customerId = registered.customer.id;

    const storedCustomer = await prisma.customer.findUniqueOrThrow({
      where: { id: customerId },
    });

    const storedSession = await prisma.customerSession.findUniqueOrThrow({
      where: {
        tokenHash: hashToken(registered.token),
      },
    });

    expect(storedCustomer.passwordHash).not.toBe(password);
    expect(
      await passwords.verify(storedCustomer.passwordHash, password),
    ).toBe(true);

    expect(storedSession.customerId).toBe(customerId);
    expect(storedSession.tokenHash).not.toBe(registered.token);

    console.log('REGISTRATION_PERSISTENCE=PASS');
    console.log('PASSWORD_AND_TOKEN_HASH=PASS');

    await expect(
      auth.register({
        ...input,
        phone: alternatePhone,
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    await expect(
      auth.register({
        ...input,
        email: duplicatePhoneEmail,
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(await prisma.customer.count()).toBe(1);
    expect(await prisma.customerSession.count()).toBe(1);

    console.log('DUPLICATE_EMAIL_AND_PHONE=PASS');

    // Inject a real PostgreSQL unique constraint violation
    // through the transaction client supplied by register().
    const createSpy = jest.spyOn(sessions, 'create');

    let transactionCustomerObserved = false;
    let databaseConstraintObserved = false;

    createSpy.mockImplementationOnce(
      async (id, db) => {
        if (!db) {
          throw new Error('TRANSACTION_CLIENT_MISSING');
        }

        const pendingCustomer = await db.customer.findUnique({
          where: { id },
        });

        expect(pendingCustomer?.email).toBe(rollbackEmail);
        transactionCustomerObserved = true;

        try {
          await db.customerSession.create({
            data: {
              customerId: id,
              tokenHash: storedSession.tokenHash,
              expiresAt: new Date(Date.now() + 60000),
            },
          });
        } catch (error) {
          databaseConstraintObserved =
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === 'P2002';

          throw error;
        }

        throw new Error('EXPECTED_UNIQUE_CONSTRAINT_FAILURE');
      },
    );

    try {
      await expect(
        auth.register({
          ...input,
          email: rollbackEmail,
          phone: rollbackPhone,
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    } finally {
      createSpy.mockRestore();
    }

    expect(transactionCustomerObserved).toBe(true);
    expect(databaseConstraintObserved).toBe(true);

    expect(
      await prisma.customer.findUnique({
        where: { email: rollbackEmail },
      }),
    ).toBeNull();

    expect(
      await prisma.customer.findUnique({
        where: { phone: rollbackPhone },
      }),
    ).toBeNull();

    expect(await prisma.customer.count()).toBe(1);
    expect(await prisma.customerSession.count()).toBe(1);

    console.log('POSTGRESQL_CONSTRAINT_FAILURE=PASS');
    console.log('ATOMIC_REGISTRATION_ROLLBACK=PASS');

    const identity = await sessions.validate(registered.token);

    expect(identity).toMatchObject({
      customerId,
      email,
      role: 'CUSTOMER',
    });

    console.log('SESSION_IDENTITY=PASS');

    const expired = await sessions.create(customerId);

    await prisma.customerSession.update({
      where: { tokenHash: hashToken(expired.token) },
      data: {
        expiresAt: new Date(Date.now() - 60000),
      },
    });

    expect(await sessions.validate(expired.token)).toBeNull();

    console.log('SESSION_EXPIRATION=PASS');

    await prisma.customer.update({
      where: { id: customerId },
      data: { isActive: false },
    });

    expect(
      await sessions.validate(registered.token),
    ).toBeNull();

    await expect(
      sessions.create(customerId),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    await prisma.customer.update({
      where: { id: customerId },
      data: { isActive: true },
    });

    console.log('INACTIVE_CUSTOMER_REJECTION=PASS');

    await sessions.revoke(registered.token);

    expect(
      await sessions.validate(registered.token),
    ).toBeNull();

    console.log('SESSION_REVOCATION=PASS');
  }, 30000);
});
