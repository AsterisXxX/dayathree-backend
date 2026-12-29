-- DAYATHREE BE004
-- AUTHORIZATION CONSTRAINT DRAFT
-- NOT APPLIED — NOT APPROVED
--
-- Intended for reviewed migration only.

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
