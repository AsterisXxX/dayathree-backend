CREATE TABLE IF NOT EXISTS "refill_requests" (
    "id" uuid PRIMARY KEY,
    "kind" varchar(16) NOT NULL CHECK ("kind" IN ('REFILL', 'TOMORROW')),
    "status" varchar(16) NOT NULL CHECK ("status" IN ('PENDING', 'DISPATCHED', 'RECEIVED', 'COMPLETED', 'APPROVED', 'REJECTED')),
    "rider_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
    "pushcart_id" uuid NOT NULL REFERENCES "pushcarts"("id") ON DELETE RESTRICT,
    "warehouse_id" uuid REFERENCES "warehouses"("id") ON DELETE RESTRICT,
    "transfer_id" uuid REFERENCES "stock_transfers"("id") ON DELETE SET NULL,
    "reference_code" varchar(64),
    "items" jsonb NOT NULL,
    "handover" varchar(64) NOT NULL DEFAULT 'Rider ambil',
    "location" varchar(200) NOT NULL DEFAULT 'Taman Suropati',
    "note" varchar(500),
    "reject_reason" varchar(500),
    "created_at" timestamptz NOT NULL DEFAULT now(),
    "updated_at" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_refill_requests_status_created"
ON "refill_requests" ("status", "created_at" DESC);
