import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

const BAD_REQUEST_CODES = new Set([
  'INVALID_INVENTORY_COMMAND',
  'INVALID_OPERATION_IDENTITY',
  'INVALID_REQUEST_HASH',
  'INVALID_STOCK_INTEGER',
  'INVALID_STOCK_RESULT',
  'ZERO_STOCK_MOVEMENT',
  'STOCK_BUCKET_NOT_ALLOWED',
  'INVENTORY_GRANT_INVALID_COMMAND',
  'INVENTORY_ASSIGNMENT_INVALID_COMMAND',
  'INVENTORY_INVALID_DATE',
  'INVENTORY_TRANSFER_QUANTITY_INVALID',
  'INVENTORY_TRANSFER_RESOLUTION_QUANTITY_INVALID',
]);

const FORBIDDEN_CODES = new Set([
  'INVENTORY_ADMIN_DENIED',
  'INVENTORY_ADMIN_SELF_GRANT_DENIED',
  'INVENTORY_ADMIN_SELF_ASSIGNMENT_DENIED',
  'INVENTORY_ACTOR_REQUIRED',
  'INVENTORY_ACTOR_NOT_ACTIVE',
  'INVENTORY_AUTHORIZATION_DENIED',
  'INVENTORY_PERMISSION_DENIED',
  'INVENTORY_SCOPE_NOT_AUTHORIZED',
  'INVENTORY_WAREHOUSE_SCOPE_DENIED',
  'INVENTORY_GRANT_SUBJECT_DENIED',
  'INVENTORY_GRANT_SCOPE_DENIED',
  'INVENTORY_ASSIGNMENT_SUBJECT_DENIED',
  'INVENTORY_ASSIGNMENT_WAREHOUSE_DENIED',
]);

const NOT_FOUND_CODES = new Set([
  'STOCK_BALANCE_NOT_FOUND',
  'INVENTORY_GRANT_NOT_FOUND',
  'INVENTORY_ASSIGNMENT_NOT_FOUND',
  'INVENTORY_TRANSFER_NOT_FOUND',
  'INVENTORY_TRANSFER_RESOLUTION_NOT_FOUND',
]);

const CONFLICT_CODES = new Set([
  'INVENTORY_IDEMPOTENCY_CONFLICT',
  'INVENTORY_GRANT_INTERVAL_OVERLAP',
  'INVENTORY_ASSIGNMENT_INTERVAL_OVERLAP',
  'INVENTORY_GRANT_ALREADY_REVOKED',
  'INVENTORY_ASSIGNMENT_ALREADY_REVOKED',
  'INVENTORY_CONCURRENT_MODIFICATION',
  'INVENTORY_RETRY_EXHAUSTED',
  'INVENTORY_GRANT_RETRY_EXHAUSTED',
  'INVENTORY_ASSIGNMENT_RETRY_EXHAUSTED',
  'INVENTORY_TRANSFER_STATE_INVALID',
  'INVENTORY_TRANSFER_DISCREPANCY_REQUIRES_RESOLUTION',
  'INVENTORY_TRANSFER_LOCATION_INVALID',
  'INVENTORY_INSUFFICIENT_STOCK',
]);

export function mapInventoryError(error: unknown): never {
  if (error instanceof HttpException) {
    throw error;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      throw new ConflictException('Resource already exists');
    }
    if (error.code === 'P2003') {
      throw new BadRequestException('Referenced resource not found');
    }
    if (error.code === 'P2025') {
      throw new NotFoundException('Resource not found');
    }
  }

  if (error instanceof Error) {
    if (BAD_REQUEST_CODES.has(error.message)) {
      throw new BadRequestException(error.message);
    }
    if (FORBIDDEN_CODES.has(error.message)) {
      throw new ForbiddenException(error.message);
    }
    if (NOT_FOUND_CODES.has(error.message)) {
      throw new NotFoundException(error.message);
    }
    if (CONFLICT_CODES.has(error.message)) {
      throw new ConflictException(error.message);
    }
  }

  throw error;
}
