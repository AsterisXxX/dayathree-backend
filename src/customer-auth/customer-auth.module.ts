import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { CustomerAuthController } from './customer-auth.controller';
import { CustomerAuthService } from './customer-auth.service';
import { CustomerSessionGuard } from './customer-session.guard';
import { CustomerSessionService } from './customer-session.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [CustomerAuthController],
  providers: [
    CustomerAuthService,
    CustomerSessionService,
    CustomerSessionGuard,
  ],
  exports: [CustomerSessionService, CustomerSessionGuard],
})
export class CustomerAuthModule {}
