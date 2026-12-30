import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class RefillRequestItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  productName!: string;

  @IsInt()
  @Min(1)
  quantity!: number;
}

export class CreateRefillRequestDto {
  @IsUUID()
  expectedAssignmentId!: string;

  @IsUUID()
  expectedCartId!: string;

  @IsUUID()
  expectedLocationId!: string;

  @IsIn(['REFILL', 'TOMORROW'])
  kind!: 'REFILL' | 'TOMORROW';

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(function () {
    return RefillRequestItemDto;
  })
  items!: RefillRequestItemDto[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string;
}

export class ApproveRefillRequestDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(function () {
    return RefillRequestItemDto;
  })
  items!: RefillRequestItemDto[];

  @IsOptional()
  @IsString()
  @MaxLength(64)
  handover?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class RejectRefillRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
