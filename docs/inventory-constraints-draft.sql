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
