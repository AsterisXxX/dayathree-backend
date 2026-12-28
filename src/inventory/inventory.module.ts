import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { InventoryAdminGuard } from './inventory-admin.guard';
import { InventoryAssignmentProvisioningService } from './inventory-assignment-provisioning.service';
import { InventoryController } from './inventory.controller';
import { InventoryGrantProvisioningService } from './inventory-grant-provisioning.service';
import { InventoryService } from './inventory.service';
import { InventoryTransactionService } from './inventory-transaction.service';
import { InventoryTransferService } from './inventory-transfer.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [InventoryController],
  providers: [InventoryAdminGuard, InventoryTransactionService, InventoryTransferService,
    InventoryGrantProvisioningService, InventoryAssignmentProvisioningService, InventoryService],
  exports: [InventoryService, InventoryTransactionService, InventoryTransferService,
    InventoryGrantProvisioningService, InventoryAssignmentProvisioningService],
})
export class InventoryModule {}
