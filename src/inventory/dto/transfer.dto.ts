import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, Min, ValidateNested } from 'class-validator';

export class TransferPrepareItemDto {
  @IsUUID()
  productId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;
}

export class PrepareTransferDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(110)
  operationKey!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  referenceCode!: string;

  @IsUUID()
  warehouseId!: string;

  @IsUUID()
  pushcartId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => TransferPrepareItemDto)
  items!: TransferPrepareItemDto[];
}

export class TransferDispatchDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  operationKey!: string;
}

export class TransferReceiveItemDto {
  @IsUUID()
  itemId!: string;

  @IsInt()
  @Min(0)
  quantity!: number;
}

export class ReceiveTransferDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => TransferReceiveItemDto)
  items!: TransferReceiveItemDto[];
}

export class TransferVerifyItemDto {
  @IsUUID()
  itemId!: string;

  @IsInt()
  @Min(0)
  quantity!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  discrepancyReason?: string;
}

export class VerifyTransferDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => TransferVerifyItemDto)
  items!: TransferVerifyItemDto[];
}
