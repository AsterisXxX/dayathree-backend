CREATE TABLE IF NOT EXISTS "kuy_bareng_rooms" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "room_code" VARCHAR(16) NOT NULL,
  "host_customer_id" UUID NOT NULL,
  "point_name" VARCHAR(150) NOT NULL,
  "gerobak_no" VARCHAR(24),
  "status" VARCHAR(24) NOT NULL DEFAULT 'OPEN',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "kuy_bareng_rooms_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "kuy_bareng_rooms_host_customer_id_fkey"
    FOREIGN KEY ("host_customer_id") REFERENCES "customers"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "kuy_bareng_rooms_room_code_key"
  ON "kuy_bareng_rooms"("room_code");

CREATE INDEX IF NOT EXISTS "kuy_bareng_rooms_status_created_at_idx"
  ON "kuy_bareng_rooms"("status", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "kuy_bareng_members" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "room_id" UUID NOT NULL,
  "customer_id" UUID NOT NULL,
  "display_name" VARCHAR(150) NOT NULL,
  "is_host" BOOLEAN NOT NULL DEFAULT false,
  "items_json" JSONB NOT NULL,
  "subtotal" INTEGER NOT NULL DEFAULT 0,
  "paid" BOOLEAN NOT NULL DEFAULT false,
  "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "kuy_bareng_members_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "kuy_bareng_members_room_id_fkey"
    FOREIGN KEY ("room_id") REFERENCES "kuy_bareng_rooms"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "kuy_bareng_members_customer_id_fkey"
    FOREIGN KEY ("customer_id") REFERENCES "customers"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "kuy_bareng_members_room_id_customer_id_key"
  ON "kuy_bareng_members"("room_id", "customer_id");

CREATE INDEX IF NOT EXISTS "kuy_bareng_members_room_id_joined_at_idx"
  ON "kuy_bareng_members"("room_id", "joined_at");
