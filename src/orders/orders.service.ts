import { createHash } from 'node:crypto';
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

  private requestedProductIdentities(
    dto: CreateOrderDto,
  ): Map<string, string> {
    const identities = new Map<string, string>();
    const skusById = new Map<string, string>();

    for (const item of dto.items) {
      if (item.productId === undefined) continue;

      const sku = item.sku?.trim().toUpperCase();
      const id = item.productId;

      if (
        !sku ||
        typeof id !== 'string' ||
        !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(id)
      ) {
        throw new BadRequestException('Identitas produk tidak valid');
      }

      const normalizedId = id.toLowerCase();
      const previousId = identities.get(sku);
      const previousSku = skusById.get(normalizedId);

      if (
        (previousId !== undefined && previousId !== normalizedId) ||
        (previousSku !== undefined && previousSku !== sku)
      ) {
        throw new BadRequestException('Identitas produk bertentangan');
      }

      identities.set(sku, normalizedId);
      skusById.set(normalizedId, sku);
    }

    return identities;
  }

  private assertReplayProductIdentities(
    requested: ReadonlyMap<string, string>,
    stored: ReadonlyArray<{
      sku: string;
      productId?: string | null;
    }>,
  ): void {
    for (const [sku, id] of requested) {
      const matches = stored.filter(
        (item) => item.sku.trim().toUpperCase() === sku,
      );

      if (
        matches.length === 0 ||
        matches.some(
          (item) => item.productId?.toLowerCase() !== id,
        )
      ) {
        throw new ConflictException(
          'Identitas produk tidak sesuai dengan pesanan sebelumnya',
        );
      }
    }
  }

  private normalizeCheckout(dto: CreateOrderDto) {
    const quantities = new Map<string, number>();

    for (const item of dto.items) {
      const sku = item.sku?.trim().toUpperCase();
      const qty = Number(item.qty);

      if (!sku || !Number.isSafeInteger(qty) || qty <= 0) {
        throw new BadRequestException('Item pesanan tidak valid');
      }

      const total = (quantities.get(sku) ?? 0) + qty;
      if (!Number.isSafeInteger(total)) {
        throw new BadRequestException('Jumlah item tidak valid');
      }
      quantities.set(sku, total);
    }

    return {
      channel: dto.channel?.trim().toUpperCase() || 'ANTAR_KUY',
      pointName: dto.pointName?.trim() || '',
      pointAddress: dto.pointAddress?.trim() || '',
      note: dto.note?.trim() || '',
      couponCode: dto.couponCode?.trim().toUpperCase() || '',
      items: [...quantities.entries()]
        .map(([sku, qty]) => ({ sku, qty }))
        .sort((a, b) => a.sku.localeCompare(b.sku)),
    };
  }

  private hashCheckoutRequest(dto: CreateOrderDto): string {
    return createHash('sha256')
      .update(JSON.stringify(this.normalizeCheckout(dto)))
      .digest('hex');
  }

  private legacyOrderMatches(
    existing: {
      channel: string;
      pointName: string;
      pointAddress: string;
      note: string | null;
      couponCode: string | null;
      items: Array<{ sku: string; qty: number }>;
    },
    dto: CreateOrderDto,
    key: string,
  ): boolean {
    const requested = this.normalizeCheckout(dto);
    const marker = `[IDEM:${key}]`;

    const storedNote =
      existing.note === marker
        ? ''
        : existing.note?.endsWith(` ${marker}`)
          ? existing.note.slice(0, -(marker.length + 1))
          : null;

    if (storedNote === null) return false;

    const stored = this.normalizeCheckout({
      channel: existing.channel,
      pointName: existing.pointName,
      pointAddress: existing.pointAddress,
      note: storedNote,
      couponCode: existing.couponCode ?? undefined,
      items: existing.items.map((item) => ({
        sku: item.sku,
        qty: item.qty,
      })),
    });

    return JSON.stringify(requested) === JSON.stringify(stored);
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
    if (!Array.isArray(dto.items) || dto.items.length === 0) {
      throw new BadRequestException('Minimal satu item pesanan wajib dipilih');
    }

    const normalized = this.normalizeCheckout(dto);
    const requestedIdentities = this.requestedProductIdentities(dto);

    if (!normalized.pointName) {
      throw new BadRequestException(
        'Titik pengambilan/pengantaran wajib diisi',
      );
    }
    if (!normalized.pointAddress) {
      throw new BadRequestException('Alamat lokasi wajib diisi');
    }
    if (normalized.items.length === 0) {
      throw new BadRequestException('Minimal satu item pesanan wajib dipilih');
    }
    if (normalized.note.length > 255) {
      throw new BadRequestException('Catatan maksimal 255 karakter');
    }
    if (normalized.note.includes('[IDEM:')) {
      throw new BadRequestException(
        'Catatan tidak boleh mengandung marker idempotency',
      );
    }

    const cleanKey = idempotencyKey?.trim();
    if (cleanKey && !/^[A-Za-z0-9_-]{1,64}$/.test(cleanKey)) {
      throw new BadRequestException(
        'Idempotency key harus 1-64 karakter alfanumerik, underscore, atau hyphen',
      );
    }

    const requestHash = cleanKey ? this.hashCheckoutRequest(dto) : null;

    const order = await this.prisma.$transaction(async (tx) => {
      if (cleanKey && requestHash) {
        await this.acquireIdempotencyLock(
          tx,
          `order_idem:${customerId}:${cleanKey}`,
        );

        const recorded = await tx.orderIdempotency.findUnique({
          where: {
            customerId_key: {
              customerId,
              key: cleanKey,
            },
          },
          include: {
            order: { include: { items: true } },
          },
        });

        if (recorded) {
          if (recorded.requestHash !== requestHash) {
            throw new ConflictException(
              'Idempotency key sudah digunakan untuk pesanan berbeda',
            );
          }
          this.assertReplayProductIdentities(
            requestedIdentities,
            recorded.order.items,
          );
          return recorded.order;
        }

        // Compatibility for orders created before the dedicated table.
        const legacy = await tx.customerOrder.findFirst({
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

        if (legacy) {
          if (!this.legacyOrderMatches(legacy, dto, cleanKey)) {
            throw new ConflictException(
              'Idempotency key sudah digunakan untuk pesanan berbeda',
            );
          }
          this.assertReplayProductIdentities(
            requestedIdentities,
            legacy.items,
          );
          return legacy;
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

      for (const entry of normalized.items) {
        const product = await tx.product.findFirst({
          where: { sku: entry.sku, isActive: true },
        });

        if (!product) {
          throw new BadRequestException(
            `Produk ${entry.sku} tidak tersedia atau tidak aktif`,
          );
        }

        const requestedId = requestedIdentities.get(entry.sku);

        if (
          requestedId !== undefined &&
          product.id.toLowerCase() !== requestedId
        ) {
          throw new BadRequestException(
            'Identitas produk tidak sesuai dengan SKU',
          );
        }

        resolvedItems.push({
          productId: product.id,
          sku: product.sku,
          name: product.name,
          unitPrice: product.price,
          qty: entry.qty,
          lineTotal: product.price * entry.qty,
        });
      }

      const subtotal = resolvedItems.reduce(
        (sum, item) => sum + item.lineTotal,
        0,
      );

      const { couponCode, discount } = this.computeDiscount(
        subtotal,
        normalized.couponCode,
      );

      const created = await tx.customerOrder.create({
        data: {
          orderNumber: this.generateOrderNumber(),
          customerId,
          channel: normalized.channel,
          status: 'CREATED',
          pointName: normalized.pointName,
          pointAddress: normalized.pointAddress,
          note: normalized.note || null,
          couponCode,
          subtotal,
          discount,
          totalAmount: Math.max(0, subtotal - discount),
          items: { create: resolvedItems },
        },
        include: { items: true },
      });

      if (cleanKey && requestHash) {
        await tx.orderIdempotency.create({
          data: {
            customerId,
            key: cleanKey,
            requestHash,
            orderId: created.id,
          },
        });
      }

      return created;
    });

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
