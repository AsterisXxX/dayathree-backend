import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PasswordService } from '../auth/password.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  normalizeCustomerEmail,
  normalizeCustomerPhone,
} from './customer-phone.util';
import { CustomerSessionService } from './customer-session.service';

@Injectable()
export class CustomerAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: CustomerSessionService,
  ) {}

  private deriveDefaultName(email: string, fullName?: string): string | null {
    const trimmed = fullName?.trim();
    if (trimmed) {
      return trimmed;
    }
    const local = email.split('@')[0]?.trim();
    if (!local) {
      return null;
    }
    return local.charAt(0).toUpperCase() + local.slice(1);
  }

  async register(input: {
    email: string;
    phone: string;
    password: string;
    fullName?: string;
  }) {
    const email = normalizeCustomerEmail(input.email);
    const phone = normalizeCustomerPhone(input.phone);
    const fullName = this.deriveDefaultName(email, input.fullName);
    const passwordHash = await this.passwords.hash(input.password);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const customer = await tx.customer.create({
          data: {
            email,
            phone,
            fullName,
            passwordHash,
          },
          select: {
            id: true,
            email: true,
            phone: true,
            fullName: true,
          },
        });

        const session = await this.sessions.create(customer.id, tx);

        return {
          customer: {
            ...customer,
            role: 'CUSTOMER' as const,
          },
          token: session.token,
          expiresAt: session.expiresAt,
        };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email or phone already registered');
      }
      throw error;
    }
  }

  async login(identifier: string, password: string) {
    const raw = identifier.trim();
    if (!raw || !password) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const where = raw.includes('@')
      ? { email: normalizeCustomerEmail(raw) }
      : { phone: normalizeCustomerPhone(raw) };

    const customer = await this.prisma.customer.findUnique({
      where,
      select: {
        id: true,
        email: true,
        phone: true,
        fullName: true,
        passwordHash: true,
        isActive: true,
      },
    });

    const passwordHash = customer?.isActive
      ? customer.passwordHash
      : await this.passwords.getDummyHash();

    const valid = await this.passwords.verify(passwordHash, password);

    if (!customer?.isActive || !valid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const session = await this.sessions.create(customer.id);

    return {
      customer: {
        id: customer.id,
        email: customer.email,
        phone: customer.phone,
        fullName: customer.fullName,
        role: 'CUSTOMER' as const,
      },
      token: session.token,
      expiresAt: session.expiresAt,
    };
  }

  async logout(token: string): Promise<void> {
    await this.sessions.revoke(token);
  }
}
