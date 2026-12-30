export class CreateOrderItemDto {
  productId?: string;
  sku?: string;
  qty!: number;
}

export class CreateOrderDto {
  channel?: string;
  pointName!: string;
  pointAddress!: string;
  note?: string;
  couponCode?: string;
  items!: CreateOrderItemDto[];
}
