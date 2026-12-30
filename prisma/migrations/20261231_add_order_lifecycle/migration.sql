ALTER TABLE "customer_orders"
    ADD COLUMN "pushcart_id" UUID,
    ADD COLUMN "rider_user_id" UUID,
    ADD COLUMN "accepted_at" TIMESTAMP(3),
    ADD COLUMN "accept_deadline_at" TIMESTAMP(3),
    ADD COLUMN "cancelled_at" TIMESTAMP(3),
    ADD COLUMN "cancellation_reason" VARCHAR(255);

CREATE INDEX "customer_orders_pushcart_id_status_created_at_idx"
    ON "customer_orders"("pushcart_id", "status", "created_at" DESC);

CREATE INDEX "customer_orders_rider_user_id_status_idx"
    ON "customer_orders"("rider_user_id", "status");

ALTER TABLE "customer_orders"
    ADD CONSTRAINT "customer_orders_pushcart_id_fkey"
    FOREIGN KEY ("pushcart_id") REFERENCES "pushcarts"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "customer_orders"
    ADD CONSTRAINT "customer_orders_rider_user_id_fkey"
    FOREIGN KEY ("rider_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
