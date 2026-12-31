import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
} from '@nestjs/common';
import { MenuService } from './menu.service';

function isObject(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

export function parseCatalogDemand(
  body: unknown,
): { sku: string; qty: number }[] {
  if (
    !isObject(body) ||
    Object.keys(body).length !== 1 ||
    !Array.isArray(body.items) ||
    body.items.length === 0 ||
    body.items.length > 100
  ) {
    throw new BadRequestException('Invalid catalog demand');
  }

  const totals = new Map<string, number>();

  for (const item of body.items) {
    if (
      !isObject(item) ||
      Object.keys(item).length !== 2 ||
      typeof item.sku !== 'string' ||
      item.sku.length === 0 ||
      item.sku.length > 64 ||
      item.sku !== item.sku.trim() ||
      typeof item.qty !== 'number' ||
      !Number.isSafeInteger(item.qty) ||
      item.qty <= 0
    ) {
      throw new BadRequestException('Invalid catalog item');
    }

    const total = (totals.get(item.sku) ?? 0) + item.qty;

    if (!Number.isSafeInteger(total)) {
      throw new BadRequestException('Invalid catalog quantity');
    }

    totals.set(item.sku, total);
  }

  return [...totals].map(([sku, qty]) => ({ sku, qty }));
}

@Controller('menu')
export class MenuController {
  constructor(private readonly menuService: MenuService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  getMenu() {
    return this.menuService.listActiveMenu();
  }

  @Post('eligible-pushcarts')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  getEligiblePushcarts(@Body() body: unknown) {
    return this.menuService.listEligiblePushcarts(
      parseCatalogDemand(body),
    );
  }
}
