import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  type AuthenticatedCustomerRequest,
  CustomerSessionGuard,
} from '../customer-auth/customer-session.guard';
import {
  AddMemberItemDto,
  CreateRoomDto,
  JoinRoomDto,
} from './dto/kuy-bareng.dto';
import { KuyBarengService } from './kuy-bareng.service';

@Controller('kuy-bareng')
@UseGuards(CustomerSessionGuard)
export class KuyBarengController {
  constructor(private readonly kuyBarengService: KuyBarengService) {}

  @Post('rooms')
  createRoom(
    @Req() req: AuthenticatedCustomerRequest,
    @Body() dto: CreateRoomDto,
  ) {
    return this.kuyBarengService.createRoom(req.customer!, dto);
  }

  @Post('rooms/join')
  joinRoom(
    @Req() req: AuthenticatedCustomerRequest,
    @Body() dto: JoinRoomDto,
  ) {
    return this.kuyBarengService.joinRoom(req.customer!, dto);
  }

  @Get('rooms/:code')
  getRoom(@Param('code') code: string) {
    return this.kuyBarengService.getRoomByCode(code);
  }

  @Post('rooms/:code/items')
  addItem(
    @Req() req: AuthenticatedCustomerRequest,
    @Param('code') code: string,
    @Body() dto: AddMemberItemDto,
  ) {
    return this.kuyBarengService.addItemForMember(req.customer!, code, dto);
  }
}
