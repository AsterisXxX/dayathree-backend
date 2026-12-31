import {
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PasswordService } from '../auth/password.service';
import { PrismaService } from '../prisma/prisma.service';
import { CustomerAuthService } from './customer-auth.service';
import { CustomerSessionService } from './customer-session.service';

describe('CustomerAuthService', () => {
  const customer = {
    id: 'customer-1',
    email: 'customer@example.invalid',
    phone: '6281234567890',
    fullName: 'Customer Test',
  };

  const input = {
    email: ' CUSTOMER@EXAMPLE.INVALID ',
    phone: '081234567890',
    password: 'SyntheticTestPassword123!',
    fullName: ' Customer Test ',
  };

  const session = {
    token: 'a'.repeat(64),
    expiresAt: new Date('2030-01-01T00:00:00Z'),
  };

  function setup() {
    const tx = {
      customer: {
        create: jest.fn().mockResolvedValue(customer),
      },
    };

    const prisma = {
      customer: {
        create: jest.fn(),
        findUnique: jest.fn().mockResolvedValue({
          ...customer,
          passwordHash: 'stored-hash',
          isActive: true,
        }),
      },
      $transaction: jest.fn(
        async (callback: (client: typeof tx) => Promise<unknown>) =>
          callback(tx),
      ),
    };

    const passwords = {
      hash: jest.fn().mockResolvedValue('stored-hash'),
      verify: jest.fn().mockResolvedValue(true),
      getDummyHash: jest.fn().mockResolvedValue('dummy-hash'),
    };

    const sessions = {
      create: jest.fn().mockResolvedValue(session),
      revoke: jest.fn().mockResolvedValue(undefined),
    };

    const service = new CustomerAuthService(
      prisma as unknown as PrismaService,
      passwords as unknown as PasswordService,
      sessions as unknown as CustomerSessionService,
    );

    return { service, prisma, passwords, sessions, tx };
  }

  it('registers a customer and returns the session', async () => {
    const ctx = setup();

    await expect(ctx.service.register(input)).resolves.toEqual({
      customer: { ...customer, role: 'CUSTOMER' },
      ...session,
    });

    expect(ctx.passwords.hash).toHaveBeenCalledWith(input.password);
  });

  it('normalizes registration fields before persistence', async () => {
    const ctx = setup();

    await ctx.service.register(input);

    expect(ctx.tx.customer.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          email: customer.email,
          phone: customer.phone,
          fullName: customer.fullName,
          passwordHash: 'stored-hash',
        },
      }),
    );
  });

  it('uses the same transaction for customer and session creation', async () => {
    const ctx = setup();

    await ctx.service.register(input);

    expect(ctx.prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(ctx.prisma.customer.create).not.toHaveBeenCalled();
    expect(ctx.sessions.create).toHaveBeenCalledWith(
      customer.id,
      ctx.tx,
    );
  });

  it('rejects duplicate customer accounts', async () => {
    const ctx = setup();

    ctx.tx.customer.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError(
        'Unique constraint violation',
        {
          code: 'P2002',
          clientVersion: 'test',
        },
      ),
    );

    await expect(ctx.service.register(input)).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(ctx.sessions.create).not.toHaveBeenCalled();
  });

  it('propagates session failure from the registration transaction', async () => {
    const ctx = setup();
    const failure = new Error('Synthetic session creation failure');

    ctx.sessions.create.mockRejectedValue(failure);

    await expect(ctx.service.register(input)).rejects.toBe(failure);

    expect(ctx.prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(ctx.sessions.create).toHaveBeenCalledWith(
      customer.id,
      ctx.tx,
    );
  });

  it('logs in with normalized email', async () => {
    const ctx = setup();

    await expect(
      ctx.service.login(input.email, input.password),
    ).resolves.toEqual({
      customer: { ...customer, role: 'CUSTOMER' },
      ...session,
    });

    expect(ctx.prisma.customer.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: customer.email },
      }),
    );

    expect(ctx.sessions.create).toHaveBeenCalledWith(customer.id);
  });

  it('logs in with normalized phone number', async () => {
    const ctx = setup();

    await ctx.service.login(input.phone, input.password);

    expect(ctx.prisma.customer.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { phone: customer.phone },
      }),
    );
  });

  it('rejects an incorrect password without creating a session', async () => {
    const ctx = setup();

    ctx.passwords.verify.mockResolvedValue(false);

    await expect(
      ctx.service.login(customer.email, 'wrong-password'),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(ctx.sessions.create).not.toHaveBeenCalled();
  });

  it('rejects inactive customer accounts', async () => {
    const ctx = setup();

    ctx.prisma.customer.findUnique.mockResolvedValue({
      ...customer,
      passwordHash: 'stored-hash',
      isActive: false,
    });

    await expect(
      ctx.service.login(customer.email, input.password),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(ctx.passwords.verify).toHaveBeenCalledWith(
      'dummy-hash',
      input.password,
    );

    expect(ctx.sessions.create).not.toHaveBeenCalled();
  });

  it('rejects unknown customer accounts using dummy hash verification', async () => {
    const ctx = setup();

    ctx.prisma.customer.findUnique.mockResolvedValue(null);

    await expect(
      ctx.service.login(customer.email, input.password),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(ctx.passwords.verify).toHaveBeenCalledWith(
      'dummy-hash',
      input.password,
    );

    expect(ctx.sessions.create).not.toHaveBeenCalled();
  });

  it('delegates logout to session revocation', async () => {
    const ctx = setup();

    await ctx.service.logout(session.token);

    expect(ctx.sessions.revoke).toHaveBeenCalledWith(session.token);
  });
});
