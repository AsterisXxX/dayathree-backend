import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SessionGuard } from '../auth/session.guard';
import type { AuthenticatedRequest } from '../auth/session.guard';
import {
  AdjustStockDto,
  BalancesQueryDto,
  CreateBatchDto,
  CreateGrantDto,
  CreateProductDto,
  CreatePushcartDto,
  CreateStockBalanceDto,
  CreateWarehouseAssignmentDto,
  CreateWarehouseDto,
  MovementsQueryDto,
} from './dto/inventory.dto';
import { InventoryAdminGuard } from './inventory-admin.guard';
import { mapInventoryError } from './inventory-errors';
import { InventoryService } from './inventory.service';

@ApiTags('Inventory')
@ApiBearerAuth()
@UseGuards(SessionGuard)
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('products')
  @ApiOperation({ summary: 'List products' })
  async listProducts() {
    try {
      return { data: await this.inventory.listProducts() };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Post('products')
  @UseGuards(InventoryAdminGuard)
  @ApiOperation({ summary: 'Create product (admin)' })
  async createProduct(@Body() dto: CreateProductDto) {
    try {
      return { data: await this.inventory.createProduct(dto) };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Get('warehouses')
  @ApiOperation({ summary: 'List warehouses' })
  async listWarehouses() {
    try {
      return { data: await this.inventory.listWarehouses() };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Post('warehouses')
  @UseGuards(InventoryAdminGuard)
  @ApiOperation({ summary: 'Create warehouse with inventory location (admin)' })
  async createWarehouse(@Body() dto: CreateWarehouseDto) {
    try {
      return { data: await this.inventory.createWarehouse(dto) };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Get('pushcarts')
  @ApiOperation({ summary: 'List pushcarts' })
  async listPushcarts() {
    try {
      return { data: await this.inventory.listPushcarts() };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Post('pushcarts')
  @UseGuards(InventoryAdminGuard)
  @ApiOperation({ summary: 'Create pushcart with inventory location (admin)' })
  async createPushcart(@Body() dto: CreatePushcartDto) {
    try {
      return { data: await this.inventory.createPushcart(dto) };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Get('locations')
  @ApiOperation({ summary: 'List inventory locations' })
  async listLocations() {
    try {
      return { data: await this.inventory.listLocations() };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Get('batches')
  @ApiOperation({ summary: 'List inventory batches' })
  async listBatches() {
    try {
      return { data: await this.inventory.listBatches() };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Post('batches')
  @UseGuards(InventoryAdminGuard)
  @ApiOperation({ summary: 'Create inventory batch (admin)' })
  async createBatch(@Body() dto: CreateBatchDto) {
    try {
      return { data: await this.inventory.createBatch(dto) };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Get('balances')
  @ApiOperation({ summary: 'List stock balances' })
  async listBalances(@Query() query: BalancesQueryDto) {
    try {
      return { data: await this.inventory.listBalances(query) };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Post('balances')
  @UseGuards(InventoryAdminGuard)
  @ApiOperation({ summary: 'Initialize zero stock balance row (admin)' })
  async createBalance(@Body() dto: CreateStockBalanceDto) {
    try {
      return { data: await this.inventory.createInitialBalance(dto) };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Get('movements')
  @ApiOperation({ summary: 'List stock movements ledger' })
  async listMovements(@Query() query: MovementsQueryDto) {
    try {
      return { data: await this.inventory.listMovements(query) };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Post('adjustments')
  @ApiOperation({ summary: 'Execute authorized warehouse stock adjustment' })
  async adjustStock(
    @Req() request: AuthenticatedRequest,
    @Body() dto: AdjustStockDto,
  ) {
    try {
      return {
        data: await this.inventory.adjustStock(request.staff!.userId, dto),
      };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Get('grants')
  @UseGuards(InventoryAdminGuard)
  @ApiOperation({ summary: 'List inventory permission grants (admin)' })
  async listGrants() {
    try {
      return { data: await this.inventory.listGrants() };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Post('grants')
  @UseGuards(InventoryAdminGuard)
  @ApiOperation({ summary: 'Grant warehouse stock adjustment permission (admin)' })
  async createGrant(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateGrantDto,
  ) {
    try {
      return {
        data: await this.inventory.createGrant(request.staff!.userId, dto),
      };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Post('grants/:id/revoke')
  @UseGuards(InventoryAdminGuard)
  @ApiOperation({ summary: 'Revoke inventory permission grant (admin)' })
  async revokeGrant(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    try {
      return {
        data: await this.inventory.revokeGrant(request.staff!.userId, id),
      };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Get('warehouse-assignments')
  @UseGuards(InventoryAdminGuard)
  @ApiOperation({ summary: 'List warehouse staff assignments (admin)' })
  async listWarehouseAssignments() {
    try {
      return { data: await this.inventory.listWarehouseAssignments() };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Post('warehouse-assignments')
  @UseGuards(InventoryAdminGuard)
  @ApiOperation({ summary: 'Create warehouse staff assignment (admin)' })
  async createWarehouseAssignment(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateWarehouseAssignmentDto,
  ) {
    try {
      return {
        data: await this.inventory.createWarehouseAssignment(
          request.staff!.userId,
          dto,
        ),
      };
    } catch (error) {
      mapInventoryError(error);
    }
  }

  @Post('warehouse-assignments/:id/revoke')
  @UseGuards(InventoryAdminGuard)
  @ApiOperation({ summary: 'Revoke warehouse staff assignment (admin)' })
  async revokeWarehouseAssignment(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    try {
      return {
        data: await this.inventory.revokeWarehouseAssignment(
          request.staff!.userId,
          id,
        ),
      };
    } catch (error) {
      mapInventoryError(error);
    }
  }
}
