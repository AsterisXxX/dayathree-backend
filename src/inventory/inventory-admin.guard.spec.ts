import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { InventoryAdminGuard } from './inventory-admin.guard';

describe('InventoryAdminGuard', () => {
  const userId = '11111111-1111-4111-8111-111111111111';

  function setup(role?: string, eligible = false) {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue(
        eligible ? [{ id: userId }] : [],
      ),
    };

    const prisma = {
      $transaction: jest.fn(
        async (callback: (client: typeof tx) => Promise<unknown>) =>
          callback(tx),
      ),
    };

    const request = {
      staff: role
        ? { userId, roles: [role] }
        : undefined,
    };

    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as ExecutionContext;

    const guard = new InventoryAdminGuard(
      prisma as unknown as PrismaService,
    );

    return { guard, context, prisma, tx };
  }

  it('rejects unauthenticated requests', async () => {
    const ctx = setup();

    await expect(
      ctx.guard.canActivate(ctx.context),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(ctx.prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each(['RIDER', 'CHECKER'])(
    'rejects %s without database ADMIN authority',
    async (role) => {
      const ctx = setup(role, false);

      await expect(
        ctx.guard.canActivate(ctx.context),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(ctx.tx.$queryRaw).toHaveBeenCalledTimes(1);
    },
  );

  it('rejects stale ADMIN claims without database authority', async () => {
    const ctx = setup('ADMIN', false);

    await expect(
      ctx.guard.canActivate(ctx.context),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows an eligible database administrator', async () => {
    const ctx = setup('ADMIN', true);

    await expect(
      ctx.guard.canActivate(ctx.context),
    ).resolves.toBe(true);

    expect(ctx.prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('does not swallow unexpected database failures', async () => {
    const ctx = setup('ADMIN', true);
    const failure = new Error('Synthetic database failure');

    ctx.tx.$queryRaw.mockRejectedValue(failure);

    await expect(
      ctx.guard.canActivate(ctx.context),
    ).rejects.toBe(failure);
  });
});
