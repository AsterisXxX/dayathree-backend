import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  AddMemberItemDto,
  CreateRoomDto,
  JoinRoomDto,
} from './dto/kuy-bareng.dto';

interface RoomItemEntry {
  sku: string;
  name: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

@Injectable()
export class KuyBarengService {
  constructor(private readonly prisma: PrismaService) {}

  private normalizeCode(raw?: string): string {
    return (raw ?? '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
  }

  private generateCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 6; i += 1) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  private parseItems(raw: unknown): RoomItemEntry[] {
    if (!Array.isArray(raw)) return [];
    const result: RoomItemEntry[] = [];
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const sku = typeof obj.sku === 'string' ? obj.sku.trim().toUpperCase() : '';
      const name = typeof obj.name === 'string' ? obj.name.trim() : '';
      const qty = Number(obj.qty ?? 0);
      const unitPrice = Number(obj.unitPrice ?? 0);
      if (!sku || !name || !Number.isInteger(qty) || qty <= 0) continue;
      const lineTotal = unitPrice * qty;
      result.push({ sku, name, qty, unitPrice, lineTotal });
    }
    return result;
  }

  private formatRoomPayload(room: {
    id: string;
    roomCode: string;
    hostCustomerId: string;
    pointName: string;
    gerobakNo: string | null;
    status: string;
    createdAt: Date;
    members: Array<{
      id: string;
      customerId: string;
      displayName: string;
      isHost: boolean;
      itemsJson: unknown;
      subtotal: number;
      paid: boolean;
      joinedAt: Date;
    }>;
  }): Record<string, unknown> {
    const members = room.members.map((m) => {
      const items = this.parseItems(m.itemsJson);
      const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
      return {
        id: m.id,
        customerId: m.customerId,
        displayName: m.displayName,
        isHost: m.isHost,
        items,
        subtotal,
        paid: m.paid,
        joinedAt: m.joinedAt,
      };
    });

    const totalAmount = members.reduce((sum, m) => sum + m.subtotal, 0);
    const paidCount = members.filter((m) => m.paid).length;

    return {
      room: {
        id: room.id,
        roomCode: room.roomCode,
        hostCustomerId: room.hostCustomerId,
        pointName: room.pointName,
        gerobakNo: room.gerobakNo,
        status: room.status,
        createdAt: room.createdAt,
        totalAmount,
        paidCount,
        memberCount: members.length,
        members,
      },
    };
  }

  async createRoom(
    customer: { customerId: string; fullName: string | null; email: string },
    dto: CreateRoomDto,
  ): Promise<Record<string, unknown>> {
    const pointName = dto.pointName?.trim() || 'Lobi Kampus · Riders 503';
    const gerobakNo = dto.gerobakNo?.trim() || '503';
    const displayName =
      customer.fullName?.trim() || customer.email.split('@')[0] || 'Host';

    let roomCode = this.generateCode();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const exists = await this.prisma.kuyBarengRoom.findUnique({
        where: { roomCode },
        select: { id: true },
      });
      if (!exists) break;
      roomCode = this.generateCode();
    }

    const created = await this.prisma.kuyBarengRoom.create({
      data: {
        roomCode,
        hostCustomerId: customer.customerId,
        pointName,
        gerobakNo,
        status: 'OPEN',
        members: {
          create: {
            customerId: customer.customerId,
            displayName,
            isHost: true,
            itemsJson: [],
            subtotal: 0,
            paid: false,
          },
        },
      },
      include: {
        members: { orderBy: { joinedAt: 'asc' } },
      },
    });

    return this.formatRoomPayload(created);
  }

  async joinRoom(
    customer: { customerId: string; fullName: string | null; email: string },
    dto: JoinRoomDto,
  ): Promise<Record<string, unknown>> {
    const code = this.normalizeCode(dto.code);
    if (!code) {
      throw new BadRequestException('Kode ruang wajib diisi');
    }

    const room = await this.prisma.kuyBarengRoom.findUnique({
      where: { roomCode: code },
    });

    if (!room) {
      throw new NotFoundException('Ruang Kuy Bareng tidak ditemukan');
    }

    const displayName =
      dto.displayName?.trim() ||
      customer.fullName?.trim() ||
      customer.email.split('@')[0] ||
      'Peserta';

    await this.prisma.kuyBarengMember.upsert({
      where: {
        roomId_customerId: {
          roomId: room.id,
          customerId: customer.customerId,
        },
      },
      update: { displayName },
      create: {
        roomId: room.id,
        customerId: customer.customerId,
        displayName,
        isHost: room.hostCustomerId === customer.customerId,
        itemsJson: [],
        subtotal: 0,
        paid: false,
      },
    });

    return this.getRoomByCode(code);
  }

  async getRoomByCode(rawCode: string): Promise<Record<string, unknown>> {
    const code = this.normalizeCode(rawCode);
    const room = await this.prisma.kuyBarengRoom.findUnique({
      where: { roomCode: code },
      include: {
        members: { orderBy: { joinedAt: 'asc' } },
      },
    });

    if (!room) {
      throw new NotFoundException('Ruang Kuy Bareng tidak ditemukan');
    }

    return this.formatRoomPayload(room);
  }

  async addItemForMember(
    customer: { customerId: string; fullName: string | null; email: string },
    rawCode: string,
    dto: AddMemberItemDto,
  ): Promise<Record<string, unknown>> {
    const code = this.normalizeCode(rawCode);
    const sku = dto.sku?.trim().toUpperCase();
    const qty = Number(dto.qty ?? 0);

    if (!sku || !Number.isInteger(qty) || qty <= 0) {
      throw new BadRequestException('SKU menu dan jumlah item harus valid');
    }

    const product = await this.prisma.product.findFirst({
      where: { sku, isActive: true },
    });

    if (!product) {
      throw new NotFoundException('Produk menu tidak ditemukan atau tidak aktif');
    }

    const displayName =
      customer.fullName?.trim() || customer.email.split('@')[0] || 'Peserta';

    await this.prisma.$transaction(async (tx) => {
      const lockedRooms = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "kuy_bareng_rooms"
        WHERE "room_code" = ${code}
        FOR UPDATE
      `;

      if (!Array.isArray(lockedRooms) || lockedRooms.length === 0) {
        throw new NotFoundException('Ruang Kuy Bareng tidak ditemukan');
      }

      const roomId = lockedRooms[0].id;

      const existingMember = await tx.kuyBarengMember.findUnique({
        where: {
          roomId_customerId: {
            roomId,
            customerId: customer.customerId,
          },
        },
      });

      const currentItems = this.parseItems(existingMember?.itemsJson);
      const mergedMap = new Map<string, RoomItemEntry>();
      for (const item of currentItems) {
        mergedMap.set(item.sku, { ...item });
      }

      const prev = mergedMap.get(product.sku);
      const nextQty = (prev?.qty ?? 0) + qty;
      mergedMap.set(product.sku, {
        sku: product.sku,
        name: product.name,
        qty: nextQty,
        unitPrice: product.price,
        lineTotal: product.price * nextQty,
      });

      const nextItems = Array.from(mergedMap.values());
      const subtotal = nextItems.reduce((sum, item) => sum + item.lineTotal, 0);

      await tx.kuyBarengMember.upsert({
        where: {
          roomId_customerId: {
            roomId,
            customerId: customer.customerId,
          },
        },
        update: {
          displayName,
          itemsJson: nextItems as unknown as object[],
          subtotal,
        },
        create: {
          roomId,
          customerId: customer.customerId,
          displayName,
          isHost: false,
          itemsJson: nextItems as unknown as object[],
          subtotal,
          paid: false,
        },
      });
    });

    return this.getRoomByCode(code);
  }
}
