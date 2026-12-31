import {
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AuthenticatedCustomerRequest,
  CustomerSessionGuard,
} from './customer-session.guard';
import { CustomerSessionService } from './customer-session.service';

describe('CustomerSessionGuard', () => {
  const token = 'a'.repeat(64);

  const identity = {
    sessionId: 'session-1',
    customerId: 'customer-1',
    email: 'customer@example.invalid',
    phone: '6281234567890',
    fullName: 'Test Customer',
    role: 'CUSTOMER',
  };

  function setup(authorization?: string) {
    const sessions = {
      validate: jest.fn().mockResolvedValue(identity),
    };

    const request = {
      headers: { authorization },
    } as AuthenticatedCustomerRequest;

    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as ExecutionContext;

    const guard = new CustomerSessionGuard(
      sessions as unknown as CustomerSessionService,
    );

    return { guard, context, request, sessions };
  }

  it('accepts a valid customer session', async () => {
    const ctx = setup(`Bearer ${token}`);

    await expect(
      ctx.guard.canActivate(ctx.context),
    ).resolves.toBe(true);

    expect(ctx.sessions.validate).toHaveBeenCalledWith(token);
    expect(ctx.request.customer).toEqual(identity);
    expect(ctx.request.customerToken).toBe(token);
  });

  it.each([
    undefined,
    '',
    'Basic abc123',
    'Bearer invalid',
    `bearer ${token}`,
    `Bearer ${'a'.repeat(63)}`,
    `Bearer ${'a'.repeat(65)}`,
    `Bearer ${'g'.repeat(64)}`,
  ])('rejects malformed authorization: %s', async (header) => {
    const ctx = setup(header);

    await expect(
      ctx.guard.canActivate(ctx.context),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(ctx.sessions.validate).not.toHaveBeenCalled();
    expect(ctx.request.customer).toBeUndefined();
  });

  it('rejects an invalid or inactive customer session', async () => {
    const ctx = setup(`Bearer ${token}`);

    ctx.sessions.validate.mockResolvedValue(null);

    await expect(
      ctx.guard.canActivate(ctx.context),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(ctx.request.customer).toBeUndefined();
  });
});
