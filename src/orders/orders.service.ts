import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrderDto } from './dto/create-order.dto';

const COUPON_RULES: Record<
  string,
  { amount: number; minTotal: number }
> = {
  KUYHEMAT: { amount: 5000, minTotal: 20000 },
  NGOPI10: { amount: 10000, minTotal: 50000 },
  KUYBARENG: { amount: 3000, minTotal: 0 },
};

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  private hashCheckoutRequest(dto: CreateOrderDto): string {
    const items = dto.items
      .map((item) => ({
        sku: item.sku?.trim().toUpperCase() ?? '',
        qty: Number(item.qty),
      }))
      .sort((a, b) =>
        a.sku.localeCompare(b.sku) || a.qty - b.qty,
      );

    const payload = {
      channel: dto.channel?.trim().toUpperCase() || 'ANTAR_KUY',
      pointName: dto.pointName.trim(),
      pointAddress: dto.pointAddress.trim(),
      note: dto.note?.trim() || null,
      couponCode: dto.couponCode?.trim().toUpperCase() || null,
      items,
    };

    return createHash('sha256')
      .update(JSON.stringify(payload))
      .digest('hex');
  }

  private computeDiscount(subtotal: number, rawCode?: string): {
    couponCode: string | null;
    discount: number;
  } {
    const code = rawCode?.trim().toUpperCase() || null;
    if (!code) {
      return { couponCode: null, discount: 0 };
    }
    const rule = COUPON_RULES[code];
    if (!rule || subtotal < rule.minTotal) {
      return { couponCode: code, discount: 0 };
    }
    const discount = rule.amount > subtotal ? subtotal : rule.amount;
    return { couponCode: code, discount };
  }

  private async acquireIdempotencyLock(
    tx: PrismaService | Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    lockScopeKey: string,
  ): Promise<void> {
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtext(${lockScopeKey}))
    `;
  }

  private generateOrderNumber(): string {
    const now = new Date();
    const y = now.getUTCFullYear().toString().slice(-2);
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `KK-${y}${m}${d}-${rand}`;
  }

  async createOrder(
    customerId: string,
    dto: CreateOrderDto,
    idempotencyKey?: string,
  ) {
    const pointName = dto.pointName?.trim();
    const pointAddress = dto.pointAddress?.trim();

    if (!pointName) {
      throw new BadRequestException('Titik pengambilan/pengantaran wajib diisi');
    }
    if (!pointAddress) {
      throw new BadRequestException('Alamat lokasi wajib diisi');
    }
    if (!Array.isArray(dto.items) || dto.items.length === 0) {
      throw new BadRequestException('Minimal satu item pesanan wajib dipilih');
    }

    const cleanKey = idempotencyKey?.trim() || null;

    if (cleanKey && cleanKey.length > 128) {
      throw new BadRequestException(
        'Idempotency key maksimal 128 karakter',
      );
    }

    const scopedKey = cleanKey
      ? `order_idem:${customerId}:${cleanKey}`
      : null;

    const requestHash = cleanKey
      ? this.hashCheckoutRequest(dto)
      : null;

    const runCreate = async (
      tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    ) => {
      if (scopedKey) {
        await this.acquireIdempotencyLock(tx, scopedKey);
        const existing = await tx.orderIdempotency.findUnique({
          where: {
            customerId_key: {
              customerId,
              key: cleanKey!,
            },
          },
          include: {
            order: {
              include: { items: true },
            },
          },
        });

        if (existing) {
          if (existing.requestHash !== requestHash) {
            throw new ConflictException(
              'Idempotency key sudah digunakan untuk pesanan berbeda',
            );
          }

          return existing.order;
        }
      }

      const resolvedItems: Array<{
        productId: string;
        sku: string;
        name: string;
        unitPrice: number;
        qty: number;
        lineTotal: number;
      }> = [];

      for (const entry of dto.items) {
        const sku = entry.sku?.trim().toUpperCase();
        const qty = Number(entry.qty);
        if (!sku || !Number.isInteger(qty) || qty <= 0) {
          throw new BadRequestException('Item pesanan tidak valid');
        }

        const product = await tx.product.findFirst({
          where: { sku, isActive: true },
        });
        if (!product) {
          throw new BadRequestException(`Produk ${sku} tidak tersedia atau tidak aktif`);
        }

        const lineTotal = product.price * qty;
        resolvedItems.push({
          productId: product.id,
          sku: product.sku,
          name: product.name,
          unitPrice: product.price,
          qty,
          lineTotal,
        });
      }

      const subtotal = resolvedItems.reduce((acc, row) => acc + row.lineTotal, 0);
      const { couponCode, discount } = this.computeDiscount(subtotal, dto.couponCode);
      const totalAmount = Math.max(0, subtotal - discount);
      const channel = dto.channel?.trim().toUpperCase() || 'ANTAR_KUY';
      const baseNote = dto.note?.trim() ? dto.note.trim() : null;
      const order = await tx.customerOrder.create({
        data: {
          orderNumber: this.generateOrderNumber(),
          customerId,
          channel,
          status: 'CREATED',
          pointName,
          pointAddress,
          note: baseNote,
          couponCode,
          subtotal,
          discount,
          totalAmount,
          items: {
            create: resolvedItems,
          },
        },
        include: {
          items: true,
        },
      });

      if (cleanKey && requestHash) {
        await tx.orderIdempotency.create({
          data: {
            customerId,
            key: cleanKey,
            requestHash,
            orderId: order.id,
          },
        });
      }

      return order;
    };

    const order = await this.prisma.$transaction(async (tx) => runCreate(tx));
    return { order };
  }

  async listMyOrders(customerId: string) {
    const orders = await this.prisma.customerOrder.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      include: {
        items: true,
      },
    });

    return { orders };
  }

  async getMyOrderById(customerId: string, orderId: string) {
    const order = await this.prisma.customerOrder.findFirst({
      where: { id: orderId, customerId },
      include: {
        items: true,
      },
    });

    if (!order) {
      throw new NotFoundException('Pesanan tidak ditemukan');
    }

    return { order };
  }
}
