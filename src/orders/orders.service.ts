import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrderDto } from './dto/create-order.dto';

const COUPON_RULES: Record<string, { amount: number; minTotal: number }> = {
  KUYHEMAT: { amount: 5000, minTotal: 20000 },
  NGOPI10: { amount: 10000, minTotal: 50000 },
  KUYBARENG: { amount: 3000, minTotal: 0 },
};

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  private computeDiscount(
    subtotal: number,
    rawCode?: string,
  ): {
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
    tx:
      | PrismaService
      | Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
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
      throw new BadRequestException(
        'Titik pengambilan/pengantaran wajib diisi',
      );
    }
    if (!pointAddress) {
      throw new BadRequestException('Alamat lokasi wajib diisi');
    }
    if (!Array.isArray(dto.items) || dto.items.length === 0) {
      throw new BadRequestException('Minimal satu item pesanan wajib dipilih');
    }

    const cleanKey = idempotencyKey?.trim();
    if (cleanKey && !/^[A-Za-z0-9_-]{1,64}$/.test(cleanKey)) {
      throw new BadRequestException(
        'Idempotency key harus 1-64 karakter alfanumerik, underscore, atau hyphen',
      );
    }

    const orderNote = dto.note?.trim() || '';
    if (orderNote.includes('[IDEM:')) {
      throw new BadRequestException(
        'Catatan tidak boleh mengandung marker idempotency',
      );
    }

    if (cleanKey) {
      const marker = `[IDEM:${cleanKey}]`;

      if (orderNote.length + marker.length + (orderNote ? 1 : 0) > 255) {
        throw new BadRequestException(
          'Catatan terlalu panjang untuk idempotency key',
        );
      }
    }

    const scopedKey = cleanKey ? `order_idem:${customerId}:${cleanKey}` : null;

    const runCreate = async (
      tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    ) => {
      if (scopedKey) {
        await this.acquireIdempotencyLock(tx, scopedKey);
        const existing = await tx.customerOrder.findFirst({
          where: {
            customerId,
            OR: [
              { note: `[IDEM:${cleanKey}]` },
              { note: { endsWith: ` [IDEM:${cleanKey}]` } },
            ],
          },
          orderBy: { createdAt: 'desc' },
          include: { items: true },
        });
        if (existing) {
          const requestedItems = new Map<string, number>();
          for (const item of dto.items) {
            const sku = item.sku?.trim().toUpperCase();
            const qty = Number(item.qty);
            if (!sku || !Number.isInteger(qty) || qty <= 0) {
              throw new BadRequestException('Item pesanan tidak valid');
            }
            requestedItems.set(sku, (requestedItems.get(sku) ?? 0) + qty);
          }

          const storedItems = new Map<string, number>();
          for (const item of existing.items) {
            storedItems.set(
              item.sku,
              (storedItems.get(item.sku) ?? 0) + item.qty,
            );
          }

          const marker = `[IDEM:${cleanKey}]`;
          const storedNote =
            existing.note === marker
              ? ''
              : (existing.note?.slice(0, -(marker.length + 1)) ?? '');

          const matches =
            existing.channel ===
              (dto.channel?.trim().toUpperCase() || 'ANTAR_KUY') &&
            existing.pointName === pointName &&
            existing.pointAddress === pointAddress &&
            storedNote === (dto.note?.trim() || '') &&
            (existing.couponCode || '') ===
              (dto.couponCode?.trim().toUpperCase() || '') &&
            requestedItems.size === storedItems.size &&
            [...requestedItems].every(
              ([sku, qty]) => storedItems.get(sku) === qty,
            );

          if (!matches) {
            throw new ConflictException(
              'Idempotency key sudah digunakan untuk pesanan berbeda',
            );
          }

          return existing;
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
          throw new BadRequestException(
            `Produk ${sku} tidak tersedia atau tidak aktif`,
          );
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

      const subtotal = resolvedItems.reduce(
        (acc, row) => acc + row.lineTotal,
        0,
      );
      const { couponCode, discount } = this.computeDiscount(
        subtotal,
        dto.couponCode,
      );
      const totalAmount = Math.max(0, subtotal - discount);
      const channel = dto.channel?.trim().toUpperCase() || 'ANTAR_KUY';
      const baseNote = dto.note?.trim() ? dto.note.trim() : null;
      const persistedNote = cleanKey
        ? [baseNote, `[IDEM:${cleanKey}]`].filter(Boolean).join(' ')
        : baseNote;

      return tx.customerOrder.create({
        data: {
          orderNumber: this.generateOrderNumber(),
          customerId,
          channel,
          status: 'CREATED',
          pointName,
          pointAddress,
          note: persistedNote,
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
