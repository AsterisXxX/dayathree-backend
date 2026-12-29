import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/session.guard';
import { PrismaService } from '../prisma/prisma.service';
import { assertInventoryAdministrator } from './inventory-admin-authority';

@Injectable()
export class InventoryAdminGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();

    const userId = request.staff?.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        await assertInventoryAdministrator(tx, userId);
      });
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === 'INVENTORY_ADMIN_DENIED'
      ) {
        throw new ForbiddenException('INVENTORY_ADMIN_DENIED');
      }
      throw error;
    }

    return true;
  }
}
