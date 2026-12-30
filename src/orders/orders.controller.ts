import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  type AuthenticatedCustomerRequest,
  CustomerSessionGuard,
} from '../customer-auth/customer-session.guard';
import { CreateOrderDto } from './dto/create-order.dto';
import { OrdersService } from './orders.service';

@Controller('orders')
@UseGuards(CustomerSessionGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  create(
    @Req() req: AuthenticatedCustomerRequest,
    @Body() dto: CreateOrderDto,
  ) {
    return this.ordersService.createOrder(req.customer!.customerId, dto);
  }

  @Get('my')
  listMine(@Req() req: AuthenticatedCustomerRequest) {
    return this.ordersService.listMyOrders(req.customer!.customerId);
  }

  @Get(':id')
  getById(
    @Req() req: AuthenticatedCustomerRequest,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.ordersService.getMyOrderById(req.customer!.customerId, id);
  }
}
