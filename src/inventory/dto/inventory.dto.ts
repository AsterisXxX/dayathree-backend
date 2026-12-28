import { InventoryStockBucket } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateProductDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  sku!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  baseUnit!: string;
}

export class CreateWarehouseDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;
}

export class CreatePushcartDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;
}

export class CreateBatchDto {
  @IsUUID()
  productId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  batchCode!: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string | null;
}

export class CreateStockBalanceDto {
  @IsUUID()
  locationId!: string;

  @IsUUID()
  batchId!: string;

  @IsOptional()
  @IsEnum(InventoryStockBucket)
  bucket?: InventoryStockBucket;
}

export class AdjustStockDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(139)
  operationKey!: string;

  @IsUUID()
  balanceId!: string;

  @IsInt()
  deltaOnHand!: number;

  @IsInt()
  deltaHeld!: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  reason!: string;
}

export class CreateGrantDto {
  @IsUUID()
  subjectUserId!: string;

  @IsUUID()
  locationId!: string;

  @IsDateString()
  startsAt!: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string | null;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}

export class CreateWarehouseAssignmentDto {
  @IsUUID()
  subjectUserId!: string;

  @IsUUID()
  warehouseId!: string;

  @IsDateString()
  startsAt!: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string | null;
}

export class BalancesQueryDto {
  @IsOptional()
  @IsUUID()
  locationId?: string;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class MovementsQueryDto {
  @IsOptional()
  @IsUUID()
  balanceId?: string;

  @IsOptional()
  @IsUUID()
  locationId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
