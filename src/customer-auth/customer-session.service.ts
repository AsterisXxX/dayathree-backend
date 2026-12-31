import { Injectable, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';

const SESSION_DURATION_MS = 24 * 60 * 60 * 1000;
const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

@Injectable()
export class CustomerSessionService {
  constructor(private readonly prisma: PrismaService) {}

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  async create(
    customerId: string,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    const customer = await db.customer.findUnique({
      where: { id: customerId },
      select: { isActive: true },
    });

    if (!customer?.isActive) {
      throw new UnauthorizedException('Invalid customer account');
    }

    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

    await db.customerSession.create({
      data: {
        customerId,
        tokenHash: this.hashToken(token),
        expiresAt,
      },
    });

    return { token, expiresAt };
  }

  async validate(token: string) {
    if (!TOKEN_PATTERN.test(token)) {
      return null;
    }

    const session = await this.prisma.customerSession.findFirst({
      where: {
        tokenHash: this.hashToken(token),
        revokedAt: null,
        expiresAt: { gt: new Date() },
        customer: { isActive: true },
      },
      select: {
        id: true,
        customer: {
          select: {
            id: true,
            email: true,
            phone: true,
            fullName: true,
          },
        },
      },
    });

    if (!session) {
      return null;
    }

    return {
      sessionId: session.id,
      customerId: session.customer.id,
      email: session.customer.email,
      phone: session.customer.phone,
      fullName: session.customer.fullName,
      role: 'CUSTOMER' as const,
    };
  }

  async revoke(token: string): Promise<void> {
    if (!TOKEN_PATTERN.test(token)) {
      return;
    }

    await this.prisma.customerSession.updateMany({
      where: {
        tokenHash: this.hashToken(token),
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }
}
