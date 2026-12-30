import {
  BadRequestException,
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

  private readonly idempotencyCache = new Map<string, { order: unknown; expiresAt: number }>();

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
    const cleanKey = idempotencyKey?.trim();
    const cacheKey = cleanKey ? `${customerId}:${cleanKey}` : null;
    if (cacheKey) {
      const now = Date.now();
      const cached = this.idempotencyCache.get(cacheKey);
      if (cached && cached.expiresAt > now) {
        return { order: cached.order };
      }
    }
    const pointName = dto.pointName?.trim();
    const pointAddress = dto.pointAddress?.trim();

    if (!pointName || !pointAddress) {
      throw new BadRequestException('Titik antar dan alamat wajib diisi');
    }

    if (!Array.isArray(dto.items) || dto.items.length === 0) {
      throw new BadRequestException('Item pesanan tidak boleh kosong');
    }

    const aggregated = new Map<string, { key: string; qty: number }>();
    for (const item of dto.items) {
      const qty = Number(item?.qty ?? 0);
      if (!Number.isInteger(qty) || qty <= 0) {
        throw new BadRequestException('Jumlah item pesanan harus lebih dari 0');
      }
      const productId = item.productId?.trim();
      const sku = item.sku?.trim().toUpperCase();
      if (!productId && !sku) {
        throw new BadRequestException('Setiap item wajib menyertakan productId atau sku');
      }
      const mapKey = productId ? `id:${productId}` : `sku:${sku}`;
      const prev = aggregated.get(mapKey);
      if (prev) {
        prev.qty += qty;
      } else {
        aggregated.set(mapKey, { key: mapKey, qty });
      }
    }

    const ids = Array.from(aggregated.values())
      .map((entry) => entry.key)
      .filter((k) => k.startsWith('id:'))
      .map((k) => k.slice(3));

    const skus = Array.from(aggregated.values())
      .map((entry) => entry.key)
      .filter((k) => k.startsWith('sku:'))
      .map((k) => k.slice(4));

    const products = await this.prisma.product.findMany({
      where: {
        isActive: true,
        OR: [
          ...(ids.length > 0 ? [{ id: { in: ids } }] : []),
          ...(skus.length > 0 ? [{ sku: { in: skus } }] : []),
        ],
      },
    });

    const byId = new Map(products.map((p) => [p.id, p]));
    const bySku = new Map(products.map((p) => [p.sku.toUpperCase(), p]));

    const resolvedItems: Array<{
      productId: string;
      sku: string;
      name: string;
      unitPrice: number;
      qty: number;
      lineTotal: number;
    }> = [];

    for (const entry of aggregated.values()) {
      const product = entry.key.startsWith('id:')
        ? byId.get(entry.key.slice(3))
        : bySku.get(entry.key.slice(4));

      if (!product) {
        throw new BadRequestException('Produk menu tidak ditemukan atau tidak aktif');
      }

      const lineTotal = product.price * entry.qty;
      resolvedItems.push({
        productId: product.id,
        sku: product.sku,
        name: product.name,
        unitPrice: product.price,
        qty: entry.qty,
        lineTotal,
      });
    }

    const subtotal = resolvedItems.reduce((acc, row) => acc + row.lineTotal, 0);
    const { couponCode, discount } = this.computeDiscount(subtotal, dto.couponCode);
    const totalAmount = Math.max(0, subtotal - discount);
    const channel = dto.channel?.trim().toUpperCase() || 'ANTAR_KUY';
    const note = dto.note?.trim() ? dto.note.trim() : null;

    const order = await this.prisma.customerOrder.create({
      data: {
        orderNumber: this.generateOrderNumber(),
        customerId,
        channel,
        status: 'CREATED',
        pointName,
        pointAddress,
        note,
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

    if (cacheKey) {
      this.idempotencyCache.set(cacheKey, {
        order,
        expiresAt: Date.now() + 10 * 60 * 1000,
      });
    }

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
