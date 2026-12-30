import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateRoomDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  pointName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  gerobakNo?: string;
}

export class JoinRoomDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(16)
  code!: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  displayName?: string;
}

export class AddMemberItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  sku!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  qty!: number;
}
