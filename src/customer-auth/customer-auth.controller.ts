import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { CustomerAuthService } from './customer-auth.service';
import {
  CustomerSessionGuard,
  type AuthenticatedCustomerRequest,
} from './customer-session.guard';
import { LoginCustomerDto } from './dto/login-customer.dto';
import { RegisterCustomerDto } from './dto/register-customer.dto';

@Controller('customer-auth')
export class CustomerAuthController {
  constructor(private readonly customerAuth: CustomerAuthService) {}

  @Post('register')
  @UseGuards(ThrottlerGuard)
  async register(@Body() dto: RegisterCustomerDto) {
    const data = await this.customerAuth.register(dto);
    return { data };
  }

  @Post('login')
  @UseGuards(ThrottlerGuard)
  async login(@Body() dto: LoginCustomerDto) {
    const data = await this.customerAuth.login(dto.identifier, dto.password);
    return { data };
  }

  @Post('logout')
  @UseGuards(CustomerSessionGuard)
  async logout(@Req() request: AuthenticatedCustomerRequest) {
    await this.customerAuth.logout(request.customerToken!);
    return { data: { success: true } };
  }

  @Get('me')
  @UseGuards(CustomerSessionGuard)
  me(@Req() request: AuthenticatedCustomerRequest) {
    return { data: request.customer };
  }
}
