-- DAYATHREE BE004 INVENTORY
-- MIGRATION CANDIDATE — NOT APPROVED
--
-- Review and test before promotion to
-- prisma/migrations/.
--
-- DO NOT EXECUTE AGAINST PRODUCTION.

-- CreateEnum
CREATE TYPE "StockTransferStatus" AS ENUM ('DRAFT', 'PREPARED', 'IN_TRANSIT', 'RECEIVED', 'VERIFIED', 'COMPLETED', 'CANCELLED', 'REJECTED');

-- CreateEnum
CREATE TYPE "StockTransferResolutionType" AS ENUM ('RETURNED_TO_SOURCE', 'APPROVED_DISCREPANCY');

-- CreateEnum
CREATE TYPE "StockTransferResolutionStatus" AS ENUM ('PENDING', 'APPROVED', 'SETTLED', 'REJECTED');

-- CreateEnum
CREATE TYPE "InventoryStockBucket" AS ENUM ('AVAILABLE', 'QUARANTINED');

-- CreateEnum
CREATE TYPE "InventoryOperationType" AS ENUM ('STOCK_RECEIPT', 'STOCK_ADJUSTMENT', 'TRANSFER_PREPARATION', 'TRANSFER_DISPATCH', 'TRANSFER_ACCEPTANCE', 'TRANSFER_RETURN', 'DISCREPANCY_SETTLEMENT', 'QUARANTINE_RELEASE');

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "sku" VARCHAR(64) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "base_unit" VARCHAR(20) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warehouses" (
    "id" UUID NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "warehouses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pushcarts" (
    "id" UUID NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pushcarts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_locations" (
    "id" UUID NOT NULL,
    "warehouse_id" UUID,
    "pushcart_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_batches" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "batch_code" VARCHAR(100) NOT NULL,
    "expires_at" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_balances" (
    "id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "bucket" "InventoryStockBucket" NOT NULL DEFAULT 'AVAILABLE',
    "quantity_on_hand" INTEGER NOT NULL DEFAULT 0,
    "quantity_held" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_balances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_movements" (
    "id" UUID NOT NULL,
    "balance_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "event_key" VARCHAR(150) NOT NULL,
    "delta_on_hand" INTEGER NOT NULL,
    "delta_held" INTEGER NOT NULL,
    "operation_key" VARCHAR(150) NOT NULL,
    "on_hand_before" INTEGER NOT NULL,
    "on_hand_after" INTEGER NOT NULL,
    "held_before" INTEGER NOT NULL,
    "held_after" INTEGER NOT NULL,
    "reason" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_transfers" (
    "id" UUID NOT NULL,
    "reference_code" VARCHAR(64) NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "pushcart_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "status" "StockTransferStatus" NOT NULL DEFAULT 'DRAFT',
    "dispatched_by_id" UUID,
    "dispatched_at" TIMESTAMP(3),
    "received_by_id" UUID,
    "received_at" TIMESTAMP(3),
    "verified_by_id" UUID,
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_transfer_items" (
    "id" UUID NOT NULL,
    "transfer_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "prepared_quantity" INTEGER NOT NULL,
    "dispatched_quantity" INTEGER,
    "received_quantity" INTEGER,
    "verified_quantity" INTEGER,
    "discrepancy_reason" VARCHAR(500),

    CONSTRAINT "stock_transfer_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_transfer_resolutions" (
    "id" UUID NOT NULL,
    "transfer_item_id" UUID NOT NULL,
    "resolution_type" "StockTransferResolutionType" NOT NULL,
    "status" "StockTransferResolutionStatus" NOT NULL DEFAULT 'PENDING',
    "quantity" INTEGER NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "rejected_by_id" UUID,
    "rejected_at" TIMESTAMP(3),
    "rejection_reason" VARCHAR(500),
    "request_key" VARCHAR(150) NOT NULL,
    "settlement_operation_key" VARCHAR(150),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settled_at" TIMESTAMP(3),

    CONSTRAINT "stock_transfer_resolutions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_transfer_acceptances" (
    "id" UUID NOT NULL,
    "transfer_item_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "operation_key" VARCHAR(150) NOT NULL,
    "stock_movement_id" UUID NOT NULL,
    "settled_by_id" UUID NOT NULL,
    "settled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_transfer_acceptances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_operations" (
    "operation_key" VARCHAR(150) NOT NULL,
    "operation_type" "InventoryOperationType" NOT NULL,
    "scope_key" VARCHAR(150) NOT NULL,
    "request_hash" VARCHAR(64) NOT NULL,
    "actor_user_id" UUID,
    "result" JSONB,
    "completed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_operations_pkey" PRIMARY KEY ("operation_key")
);

-- CreateIndex
CREATE UNIQUE INDEX "products_sku_key" ON "products"("sku");

-- CreateIndex
CREATE UNIQUE INDEX "warehouses_code_key" ON "warehouses"("code");

-- CreateIndex
CREATE UNIQUE INDEX "pushcarts_code_key" ON "pushcarts"("code");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_locations_warehouse_id_key" ON "inventory_locations"("warehouse_id");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_locations_pushcart_id_key" ON "inventory_locations"("pushcart_id");

-- CreateIndex
CREATE INDEX "inventory_batches_expires_at_idx" ON "inventory_batches"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_batches_product_id_batch_code_key" ON "inventory_batches"("product_id", "batch_code");

-- CreateIndex
CREATE INDEX "stock_balances_batch_id_idx" ON "stock_balances"("batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_balances_location_id_batch_id_bucket_key" ON "stock_balances"("location_id", "batch_id", "bucket");

-- CreateIndex
CREATE UNIQUE INDEX "stock_movements_event_key_key" ON "stock_movements"("event_key");

-- CreateIndex
CREATE INDEX "stock_movements_operation_key_idx" ON "stock_movements"("operation_key");

-- CreateIndex
CREATE INDEX "stock_movements_balance_id_created_at_idx" ON "stock_movements"("balance_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_movements_actor_user_id_idx" ON "stock_movements"("actor_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfers_reference_code_key" ON "stock_transfers"("reference_code");

-- CreateIndex
CREATE INDEX "stock_transfers_warehouse_id_status_idx" ON "stock_transfers"("warehouse_id", "status");

-- CreateIndex
CREATE INDEX "stock_transfers_pushcart_id_status_idx" ON "stock_transfers"("pushcart_id", "status");

-- CreateIndex
CREATE INDEX "stock_transfers_created_by_id_idx" ON "stock_transfers"("created_by_id");

-- CreateIndex
CREATE INDEX "stock_transfer_items_batch_id_idx" ON "stock_transfer_items"("batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfer_items_transfer_id_batch_id_key" ON "stock_transfer_items"("transfer_id", "batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfer_resolutions_request_key_key" ON "stock_transfer_resolutions"("request_key");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfer_resolutions_settlement_operation_key_key" ON "stock_transfer_resolutions"("settlement_operation_key");

-- CreateIndex
CREATE INDEX "stock_transfer_resolutions_transfer_item_id_status_idx" ON "stock_transfer_resolutions"("transfer_item_id", "status");

-- CreateIndex
CREATE INDEX "stock_transfer_resolutions_approved_by_id_idx" ON "stock_transfer_resolutions"("approved_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfer_acceptances_transfer_item_id_key" ON "stock_transfer_acceptances"("transfer_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfer_acceptances_operation_key_key" ON "stock_transfer_acceptances"("operation_key");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfer_acceptances_stock_movement_id_key" ON "stock_transfer_acceptances"("stock_movement_id");

-- CreateIndex
CREATE INDEX "stock_transfer_acceptances_settled_by_id_idx" ON "stock_transfer_acceptances"("settled_by_id");

-- CreateIndex
CREATE INDEX "inventory_operations_operation_type_scope_key_idx" ON "inventory_operations"("operation_type", "scope_key");

-- CreateIndex
CREATE INDEX "inventory_operations_actor_user_id_idx" ON "inventory_operations"("actor_user_id");

-- AddForeignKey
ALTER TABLE "inventory_locations" ADD CONSTRAINT "inventory_locations_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_locations" ADD CONSTRAINT "inventory_locations_pushcart_id_fkey" FOREIGN KEY ("pushcart_id") REFERENCES "pushcarts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_batches" ADD CONSTRAINT "inventory_batches_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "inventory_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "inventory_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_balance_id_fkey" FOREIGN KEY ("balance_id") REFERENCES "stock_balances"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_operation_key_fkey" FOREIGN KEY ("operation_key") REFERENCES "inventory_operations"("operation_key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_pushcart_id_fkey" FOREIGN KEY ("pushcart_id") REFERENCES "pushcarts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_dispatched_by_id_fkey" FOREIGN KEY ("dispatched_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_received_by_id_fkey" FOREIGN KEY ("received_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_transfer_id_fkey" FOREIGN KEY ("transfer_id") REFERENCES "stock_transfers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "inventory_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_resolutions" ADD CONSTRAINT "stock_transfer_resolutions_transfer_item_id_fkey" FOREIGN KEY ("transfer_item_id") REFERENCES "stock_transfer_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_resolutions" ADD CONSTRAINT "stock_transfer_resolutions_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_resolutions" ADD CONSTRAINT "stock_transfer_resolutions_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_resolutions" ADD CONSTRAINT "stock_transfer_resolutions_rejected_by_id_fkey" FOREIGN KEY ("rejected_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_resolutions" ADD CONSTRAINT "stock_transfer_resolutions_settlement_operation_key_fkey" FOREIGN KEY ("settlement_operation_key") REFERENCES "inventory_operations"("operation_key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_acceptances" ADD CONSTRAINT "stock_transfer_acceptances_transfer_item_id_fkey" FOREIGN KEY ("transfer_item_id") REFERENCES "stock_transfer_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_acceptances" ADD CONSTRAINT "stock_transfer_acceptances_stock_movement_id_fkey" FOREIGN KEY ("stock_movement_id") REFERENCES "stock_movements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_acceptances" ADD CONSTRAINT "stock_transfer_acceptances_settled_by_id_fkey" FOREIGN KEY ("settled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_acceptances" ADD CONSTRAINT "stock_transfer_acceptances_operation_key_fkey" FOREIGN KEY ("operation_key") REFERENCES "inventory_operations"("operation_key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_operations" ADD CONSTRAINT "inventory_operations_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CUSTOM INVENTORY INTEGRITY CONSTRAINTS

-- DAYATHREE BE004 Inventory Integrity Constraints
-- STATUS: DRAFT / REVIEW ONLY
-- NOT A PRISMA MIGRATION.
-- DO NOT EXECUTE AGAINST ANY DATABASE.
--
-- These constraints are intended for inclusion in a
-- future reviewed Prisma migration after all models
-- and transaction contracts are finalized.

-- 1. Inventory location must have exactly one owner.

ALTER TABLE "inventory_locations"
ADD CONSTRAINT "inventory_locations_owner_xor_chk"
CHECK (
  ("warehouse_id" IS NOT NULL)
  <>
  ("pushcart_id" IS NOT NULL)
);

-- 2. Stock balance must remain physically possible.

ALTER TABLE "stock_balances"
ADD CONSTRAINT "stock_balances_quantities_chk"
CHECK (
  "quantity_on_hand" >= 0
  AND "quantity_held" >= 0
  AND "quantity_held" <= "quantity_on_hand"
  AND (
    "bucket" <> 'QUARANTINED'
    OR "quantity_held" = 0
  )
);

-- 3. Stock movement must contain a real change and
-- internally consistent before/after quantities.

ALTER TABLE "stock_movements"
ADD CONSTRAINT "stock_movements_integrity_chk"
CHECK (
  ("delta_on_hand" <> 0 OR "delta_held" <> 0)
  AND "on_hand_before" >= 0
  AND "on_hand_after" >= 0
  AND "held_before" >= 0
  AND "held_after" >= 0
  AND "held_before" <= "on_hand_before"
  AND "held_after" <= "on_hand_after"
  AND "on_hand_after"::BIGINT =
      "on_hand_before"::BIGINT + "delta_on_hand"::BIGINT
  AND "held_after"::BIGINT =
      "held_before"::BIGINT + "delta_held"::BIGINT
);

-- 4. Transfer quantities must not be negative.
-- Receipt and verification discrepancies are handled
-- separately, not silently rejected here.

ALTER TABLE "stock_transfer_items"
ADD CONSTRAINT "stock_transfer_items_quantities_chk"
CHECK (
  "prepared_quantity" >= 0
  AND (
    "dispatched_quantity" IS NULL
    OR (
      "dispatched_quantity" >= 0
      AND "dispatched_quantity" <= "prepared_quantity"
    )
  )
  AND (
    "received_quantity" IS NULL
    OR "received_quantity" >= 0
  )
  AND (
    "verified_quantity" IS NULL
    OR "verified_quantity" >= 0
  )
);

-- 5. Resolution quantity and settlement state.

ALTER TABLE "stock_transfer_resolutions"
ADD CONSTRAINT "stock_transfer_resolutions_integrity_chk"
CHECK (
  "quantity" > 0
  AND (
    (
      "status" = 'PENDING'
      AND "settlement_operation_key" IS NULL
      AND "approved_by_id" IS NULL
      AND "approved_at" IS NULL
      AND "rejected_by_id" IS NULL
      AND "rejected_at" IS NULL
      AND "rejection_reason" IS NULL
      AND "settled_at" IS NULL
    )
    OR
    (
      "status" = 'APPROVED'
      AND "settlement_operation_key" IS NULL
      AND "approved_by_id" IS NOT NULL
      AND "approved_at" IS NOT NULL
      AND "rejected_by_id" IS NULL
      AND "rejected_at" IS NULL
      AND "rejection_reason" IS NULL
      AND "settled_at" IS NULL
    )
    OR
    (
      "status" = 'SETTLED'
      AND "settlement_operation_key" IS NOT NULL
      AND "approved_by_id" IS NOT NULL
      AND "approved_at" IS NOT NULL
      AND "rejected_by_id" IS NULL
      AND "rejected_at" IS NULL
      AND "rejection_reason" IS NULL
      AND "settled_at" IS NOT NULL
      AND "approved_at" <= "settled_at"
    )
    OR
    (
      "status" = 'REJECTED'
      AND "settlement_operation_key" IS NULL
      AND "approved_by_id" IS NULL
      AND "approved_at" IS NULL
      AND "rejected_by_id" IS NOT NULL
      AND "rejected_at" IS NOT NULL
      AND "rejection_reason" IS NOT NULL
      AND length(btrim("rejection_reason")) > 0
      AND "settled_at" IS NULL
    )
  )
);

-- PENDING CROSS-ROW / SERVICE GUARANTEES:
-- * Sum of accepted/returned/resolved/outstanding
-- * Authorization and warehouse/pushcart scope
-- * Atomic balance update + ledger insertion
-- * Ledger immutability and audit consistency
-- * Dispatch and settlement idempotency
-- * Preventing concurrent double settlement
-- * Blocking unverified inventory from sales
-- * Transit custody, expired returns, compensation

-- 6. Destination acceptance must credit a positive quantity.
-- The amount must also match the verified transfer quantity
-- and destination ledger movement; these are cross-table rules.

ALTER TABLE "stock_transfer_acceptances"
ADD CONSTRAINT "stock_transfer_acceptances_quantity_chk"
CHECK (
  "quantity" > 0
);

-- ACCEPTANCE SETTLEMENT CONTRACT:
--
-- * The acceptance transferItemId is unique.
-- * The associated transfer item must be verified.
-- * Acceptance quantity must match the approved quantity
--   eligible for destination credit.
-- * The associated movement must belong to the destination
--   pushcart's InventoryLocation and the same batch.
-- * Movement deltaOnHand must equal acceptance quantity.
-- * Movement deltaHeld must be zero for ordinary credit.
-- * Movement operationKey must equal acceptance operationKey.
-- * Destination balance update, movement insertion and
--   acceptance insertion must be atomic.
-- * All settlement requests require authorization, locking
--   and idempotency checks.
-- * Zero accepted quantity must not create an acceptance
--   record; it requires an explicit zero-acceptance outcome.
--
-- NOTE: A CHECK constraint alone cannot enforce cross-table
-- references or exactly-once business processing.

-- ============================================================================
-- AUTHORIZATION SCHEMA SYNC (FROM prisma/schema.prisma)
-- CANDIDATE ONLY — NOT AN OFFICIAL PRISMA MIGRATION (prisma/migrations/)
-- DO NOT EXECUTE AGAINST PRODUCTION WITHOUT REVIEW & APPROVAL
-- ============================================================================

-- CreateEnum
CREATE TYPE "InventoryPermissionAction" AS ENUM ('STOCK_ADJUSTMENT', 'TRANSFER_DISPATCH', 'TRANSFER_RECEIPT', 'TRANSFER_VERIFICATION', 'DISCREPANCY_SETTLEMENT', 'QUARANTINE_RELEASE');

-- CreateTable
CREATE TABLE "inventory_permission_grants" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "action" "InventoryPermissionAction" NOT NULL,
    "location_id" UUID NOT NULL,
    "granted_by_id" UUID NOT NULL,
    "granted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "reason" VARCHAR(500) NOT NULL,

    CONSTRAINT "inventory_permission_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rider_pushcart_assignments" (
    "id" UUID NOT NULL,
    "rider_user_id" UUID NOT NULL,
    "pushcart_id" UUID NOT NULL,
    "assigned_by_id" UUID NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rider_pushcart_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warehouse_staff_assignments" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "assigned_by_id" UUID NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "warehouse_staff_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "inventory_permission_grants_user_id_action_location_id_idx" ON "inventory_permission_grants"("user_id", "action", "location_id");

-- CreateIndex
CREATE INDEX "inventory_permission_grants_location_id_action_idx" ON "inventory_permission_grants"("location_id", "action");

-- CreateIndex
CREATE INDEX "inventory_permission_grants_granted_by_id_idx" ON "inventory_permission_grants"("granted_by_id");

-- CreateIndex
CREATE INDEX "rider_pushcart_assignments_rider_user_id_starts_at_idx" ON "rider_pushcart_assignments"("rider_user_id", "starts_at");

-- CreateIndex
CREATE INDEX "rider_pushcart_assignments_pushcart_id_starts_at_idx" ON "rider_pushcart_assignments"("pushcart_id", "starts_at");

-- CreateIndex
CREATE INDEX "rider_pushcart_assignments_assigned_by_id_idx" ON "rider_pushcart_assignments"("assigned_by_id");

-- CreateIndex
CREATE INDEX "warehouse_staff_assignments_user_id_warehouse_id_starts_at_idx" ON "warehouse_staff_assignments"("user_id", "warehouse_id", "starts_at");

-- CreateIndex
CREATE INDEX "warehouse_staff_assignments_warehouse_id_starts_at_idx" ON "warehouse_staff_assignments"("warehouse_id", "starts_at");

-- CreateIndex
CREATE INDEX "warehouse_staff_assignments_assigned_by_id_idx" ON "warehouse_staff_assignments"("assigned_by_id");

-- AddForeignKey
ALTER TABLE "inventory_permission_grants" ADD CONSTRAINT "inventory_permission_grants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_permission_grants" ADD CONSTRAINT "inventory_permission_grants_granted_by_id_fkey" FOREIGN KEY ("granted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_permission_grants" ADD CONSTRAINT "inventory_permission_grants_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "inventory_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rider_pushcart_assignments" ADD CONSTRAINT "rider_pushcart_assignments_rider_user_id_fkey" FOREIGN KEY ("rider_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rider_pushcart_assignments" ADD CONSTRAINT "rider_pushcart_assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rider_pushcart_assignments" ADD CONSTRAINT "rider_pushcart_assignments_pushcart_id_fkey" FOREIGN KEY ("pushcart_id") REFERENCES "pushcarts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_staff_assignments" ADD CONSTRAINT "warehouse_staff_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_staff_assignments" ADD CONSTRAINT "warehouse_staff_assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_staff_assignments" ADD CONSTRAINT "warehouse_staff_assignments_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================================
-- DRAFT AUTHORIZATION CONSTRAINTS (COPIED FROM docs/inventory-authorization-constraints-draft.sql)
-- DRAFT ONLY — NOT APPLIED, NOT APPROVED, SEPARATE FROM OFFICIAL PRISMA MIGRATION
-- Note: Database-level overlap exclusion constraints remain a P1 design decision.
-- ============================================================================

-- 1. Permission grant integrity.
ALTER TABLE "inventory_permission_grants"
ADD CONSTRAINT "inventory_permission_grants_integrity_chk"
CHECK (
  "user_id" <> "granted_by_id"
  AND length(btrim("reason")) > 0
  AND (
    "expires_at" IS NULL
    OR "expires_at" > "granted_at"
  )
  AND (
    "revoked_at" IS NULL
    OR "revoked_at" >= "granted_at"
  )
);

-- 2. Rider assignment time integrity.
ALTER TABLE "rider_pushcart_assignments"
ADD CONSTRAINT "rider_pushcart_assignments_period_chk"
CHECK (
  "ends_at" IS NULL
  OR "ends_at" > "starts_at"
);

-- 3. Warehouse assignment time integrity.
ALTER TABLE "warehouse_staff_assignments"
ADD CONSTRAINT "warehouse_staff_assignments_period_chk"
CHECK (
  "ends_at" IS NULL
  OR "ends_at" > "starts_at"
);
