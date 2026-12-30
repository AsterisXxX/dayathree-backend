CREATE TABLE "order_idempotency" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "key" VARCHAR(128) NOT NULL,
    "request_hash" VARCHAR(64) NOT NULL,
    "order_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_idempotency_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "order_idempotency_customer_id_key_key"
    ON "order_idempotency"("customer_id", "key");

CREATE UNIQUE INDEX "order_idempotency_order_id_key"
    ON "order_idempotency"("order_id");

CREATE INDEX "order_idempotency_customer_id_created_at_idx"
    ON "order_idempotency"("customer_id", "created_at");

ALTER TABLE "order_idempotency"
    ADD CONSTRAINT "order_idempotency_customer_id_fkey"
    FOREIGN KEY ("customer_id") REFERENCES "customers"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "order_idempotency"
    ADD CONSTRAINT "order_idempotency_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "customer_orders"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
