-- AlterTable products: add catalog category & price
ALTER TABLE "products"
  ADD COLUMN IF NOT EXISTS "category" VARCHAR(40) NOT NULL DEFAULT 'Kopi',
  ADD COLUMN IF NOT EXISTS "price" INTEGER NOT NULL DEFAULT 15000;

-- Seed default prices & categories for existing SKUs
UPDATE "products" SET "category" = 'Kopi',     "price" = 12000 WHERE "sku" = 'AMERICANO';
UPDATE "products" SET "category" = 'Kopi',     "price" = 18000 WHERE "sku" = 'AREN-LATTE';
UPDATE "products" SET "category" = 'Kopi',     "price" = 15000 WHERE "sku" = 'KOPI-SUSU';
UPDATE "products" SET "category" = 'Non-kopi', "price" = 16000 WHERE "sku" = 'ICE-CHOCOLATE';
UPDATE "products" SET "category" = 'Non-kopi', "price" = 17000 WHERE "sku" = 'MATCHA-LATTE';

-- CreateTable customer_orders
CREATE TABLE "customer_orders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_number" VARCHAR(40) NOT NULL,
    "customer_id" UUID NOT NULL,
    "channel" VARCHAR(32) NOT NULL DEFAULT 'ANTAR_KUY',
    "status" VARCHAR(32) NOT NULL DEFAULT 'CREATED',
    "point_name" VARCHAR(150) NOT NULL,
    "point_address" VARCHAR(255) NOT NULL,
    "note" VARCHAR(255),
    "coupon_code" VARCHAR(40),
    "subtotal" INTEGER NOT NULL,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "total_amount" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable customer_order_items
CREATE TABLE "customer_order_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "product_id" UUID,
    "sku" VARCHAR(64) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "unit_price" INTEGER NOT NULL,
    "qty" INTEGER NOT NULL,
    "line_total" INTEGER NOT NULL,

    CONSTRAINT "customer_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customer_orders_order_number_key" ON "customer_orders"("order_number");
CREATE INDEX "customer_orders_customer_id_created_at_idx" ON "customer_orders"("customer_id", "created_at" DESC);
CREATE INDEX "customer_order_items_order_id_idx" ON "customer_order_items"("order_id");

-- AddForeignKey
ALTER TABLE "customer_orders"
  ADD CONSTRAINT "customer_orders_customer_id_fkey"
  FOREIGN KEY ("customer_id") REFERENCES "customers"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "customer_order_items"
  ADD CONSTRAINT "customer_order_items_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "customer_orders"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "customer_order_items"
  ADD CONSTRAINT "customer_order_items_product_id_fkey"
  FOREIGN KEY ("product_id") REFERENCES "products"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
