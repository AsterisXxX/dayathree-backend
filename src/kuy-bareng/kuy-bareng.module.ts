import { Module } from '@nestjs/common';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module';
import { KuyBarengController } from './kuy-bareng.controller';
import { KuyBarengService } from './kuy-bareng.service';

@Module({
  imports: [CustomerAuthModule],
  controllers: [KuyBarengController],
  providers: [KuyBarengService],
  exports: [KuyBarengService],
})
export class KuyBarengModule {}
