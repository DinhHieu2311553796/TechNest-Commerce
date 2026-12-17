-- TechNest PostgreSQL baseline. Generated from backend/prisma/schema.prisma (21 models).
CREATE TYPE "user_role" AS ENUM ('CUSTOMER', 'ADMIN');
CREATE TYPE "user_status" AS ENUM ('ACTIVE', 'LOCKED');
CREATE TYPE "catalog_status" AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE "order_status" AS ENUM ('PENDING', 'CONFIRMED', 'PROCESSING', 'DELIVERED', 'CANCELLED');
CREATE TYPE "payment_method" AS ENUM ('COD', 'MOMO');
CREATE TYPE "payment_provider" AS ENUM ('INTERNAL', 'MOCK', 'MOMO');
CREATE TYPE "payment_status" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'EXPIRED');
CREATE TYPE "refund_status" AS ENUM ('PENDING', 'SUCCESS', 'FAILED');
CREATE TYPE "shipment_status" AS ENUM ('PREPARING', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERY_FAILED', 'RETURNING', 'RETURNED', 'DELIVERED');
CREATE TYPE "discount_type" AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT');
CREATE TYPE "promotion_usage_status" AS ENUM ('RESERVED', 'APPLIED', 'RELEASED');
CREATE TYPE "inventory_transaction_type" AS ENUM ('RESTOCK', 'RESERVE', 'RELEASE', 'SALE', 'ADJUSTMENT');

CREATE TABLE "users" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "full_name" VARCHAR(100) NOT NULL,
  "email" VARCHAR(255) NOT NULL, "phone" VARCHAR(20) NOT NULL, "password_hash" VARCHAR(255) NOT NULL,
  "role" "user_role" NOT NULL DEFAULT 'CUSTOMER', "status" "user_status" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "user_addresses" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "user_id" UUID NOT NULL,
  "recipient_name" VARCHAR(100) NOT NULL, "recipient_phone" VARCHAR(20) NOT NULL,
  "province" VARCHAR(100) NOT NULL, "ward" VARCHAR(100) NOT NULL, "address_detail" VARCHAR(255) NOT NULL,
  "is_default" BOOLEAN NOT NULL DEFAULT false, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL, CONSTRAINT "user_addresses_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "refresh_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "user_id" UUID NOT NULL, "token_hash" VARCHAR(255) NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL, "revoked_at" TIMESTAMPTZ(6), "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "categories" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "parent_id" UUID, "name" VARCHAR(100) NOT NULL,
  "slug" VARCHAR(120) NOT NULL, "description" TEXT, "status" "catalog_status" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "brands" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "name" VARCHAR(100) NOT NULL, "slug" VARCHAR(120) NOT NULL,
  "logo_url" TEXT, "logo_public_id" VARCHAR(255), "description" TEXT,
  "status" "catalog_status" NOT NULL DEFAULT 'ACTIVE', "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL, CONSTRAINT "brands_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "products" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "category_id" UUID NOT NULL, "brand_id" UUID NOT NULL,
  "name" VARCHAR(255) NOT NULL, "slug" VARCHAR(255) NOT NULL, "description" TEXT, "specifications" JSONB,
  "warranty_months" INTEGER NOT NULL DEFAULT 0, "status" "catalog_status" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "product_variants" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "product_id" UUID NOT NULL, "sku" VARCHAR(100) NOT NULL,
  "attributes" JSONB NOT NULL, "price" DECIMAL(12,2) NOT NULL, "stock_quantity" INTEGER NOT NULL DEFAULT 0,
  "reserved_quantity" INTEGER NOT NULL DEFAULT 0, "status" "catalog_status" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "product_images" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "product_id" UUID NOT NULL, "image_url" TEXT NOT NULL,
  "public_id" VARCHAR(255) NOT NULL, "is_primary" BOOLEAN NOT NULL DEFAULT false, "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "product_images_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "carts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "carts_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "cart_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "cart_id" UUID NOT NULL, "product_variant_id" UUID NOT NULL,
  "quantity" INTEGER NOT NULL, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL, CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "orders" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "order_number" VARCHAR(50) NOT NULL, "user_id" UUID NOT NULL, "checkout_idempotency_key" VARCHAR(100),
  "payment_method" "payment_method" NOT NULL, "recipient_name" VARCHAR(100) NOT NULL, "recipient_phone" VARCHAR(20) NOT NULL,
  "province" VARCHAR(100) NOT NULL, "ward" VARCHAR(100) NOT NULL, "address_detail" VARCHAR(255) NOT NULL,
  "subtotal" DECIMAL(12,2) NOT NULL, "discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "shipping_fee" DECIMAL(12,2) NOT NULL, "total_amount" DECIMAL(12,2) NOT NULL,
  "status" "order_status" NOT NULL DEFAULT 'PENDING', "cancel_reason" TEXT,
  "payment_deadline_at" TIMESTAMPTZ(6), "admin_confirmation_deadline_at" TIMESTAMPTZ(6) NOT NULL,
  "confirmed_at" TIMESTAMPTZ(6), "delivered_at" TIMESTAMPTZ(6), "cancelled_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "order_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "order_id" UUID NOT NULL, "product_variant_id" UUID NOT NULL,
  "product_name_snapshot" VARCHAR(255) NOT NULL, "sku_snapshot" VARCHAR(100) NOT NULL,
  "variant_attributes_snapshot" JSONB NOT NULL, "unit_price" DECIMAL(12,2) NOT NULL,
  "quantity" INTEGER NOT NULL, "line_total" DECIMAL(12,2) NOT NULL,
  CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "order_status_histories" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "order_id" UUID NOT NULL, "changed_by_user_id" UUID,
  "old_status" VARCHAR(30), "new_status" VARCHAR(30) NOT NULL, "note" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "order_status_histories_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "payments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "order_id" UUID NOT NULL, "attempt_number" INTEGER NOT NULL,
  "method" "payment_method" NOT NULL, "provider" "payment_provider" NOT NULL, "amount" DECIMAL(12,2) NOT NULL,
  "status" "payment_status" NOT NULL DEFAULT 'PENDING', "request_id" VARCHAR(100) NOT NULL,
  "provider_transaction_id" VARCHAR(100), "payment_url" TEXT, "paid_at" TIMESTAMPTZ(6), "expires_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "refunds" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "payment_id" UUID NOT NULL, "attempt_number" INTEGER NOT NULL,
  "request_id" VARCHAR(100) NOT NULL, "amount" DECIMAL(12,2) NOT NULL, "status" "refund_status" NOT NULL DEFAULT 'PENDING',
  "reason" TEXT, "provider_refund_id" VARCHAR(100), "completed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "shipments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "order_id" UUID NOT NULL, "attempt_number" INTEGER NOT NULL,
  "tracking_code" VARCHAR(100) NOT NULL, "carrier_name" VARCHAR(50) NOT NULL DEFAULT 'MOCK',
  "status" "shipment_status" NOT NULL DEFAULT 'PREPARING', "estimated_delivery_at" TIMESTAMPTZ(6),
  "shipped_at" TIMESTAMPTZ(6), "delivered_at" TIMESTAMPTZ(6), "returned_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "shipments_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "promotions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "code" VARCHAR(50) NOT NULL, "discount_type" "discount_type" NOT NULL,
  "discount_value" DECIMAL(12,2) NOT NULL, "min_order_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "max_discount_amount" DECIMAL(12,2), "usage_limit" INTEGER NOT NULL, "usage_per_user" INTEGER NOT NULL,
  "starts_at" TIMESTAMPTZ(6) NOT NULL, "ends_at" TIMESTAMPTZ(6) NOT NULL,
  "status" "catalog_status" NOT NULL DEFAULT 'ACTIVE', "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL, CONSTRAINT "promotions_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "promotion_usages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "promotion_id" UUID NOT NULL, "user_id" UUID NOT NULL,
  "order_id" UUID NOT NULL, "discount_amount" DECIMAL(12,2) NOT NULL, "status" "promotion_usage_status" NOT NULL DEFAULT 'RESERVED',
  "used_at" TIMESTAMPTZ(6), "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL, CONSTRAINT "promotion_usages_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "inventory_transactions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "product_variant_id" UUID NOT NULL, "order_id" UUID,
  "changed_by_user_id" UUID, "transaction_type" "inventory_transaction_type" NOT NULL,
  "quantity_change" INTEGER NOT NULL, "quantity_before" INTEGER NOT NULL, "quantity_after" INTEGER NOT NULL,
  "reserved_change" INTEGER NOT NULL, "reserved_before" INTEGER NOT NULL, "reserved_after" INTEGER NOT NULL,
  "idempotency_key" VARCHAR(120) NOT NULL, "note" TEXT, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "inventory_transactions_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "audit_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "user_id" UUID, "action" VARCHAR(100) NOT NULL,
  "entity_type" VARCHAR(100) NOT NULL, "entity_id" UUID, "details" JSONB, "ip_address" VARCHAR(45),
  "user_agent" TEXT, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "system_settings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "setting_key" VARCHAR(100) NOT NULL, "setting_value" JSONB NOT NULL,
  "description" TEXT, "updated_by_user_id" UUID, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL, CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");
CREATE UNIQUE INDEX "categories_name_key" ON "categories"("name");
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");
CREATE UNIQUE INDEX "brands_name_key" ON "brands"("name");
CREATE UNIQUE INDEX "brands_slug_key" ON "brands"("slug");
CREATE UNIQUE INDEX "products_slug_key" ON "products"("slug");
CREATE UNIQUE INDEX "product_variants_sku_key" ON "product_variants"("sku");
CREATE UNIQUE INDEX "product_images_public_id_key" ON "product_images"("public_id");
CREATE UNIQUE INDEX "carts_user_id_key" ON "carts"("user_id");
CREATE UNIQUE INDEX "cart_items_cart_variant_key" ON "cart_items"("cart_id", "product_variant_id");
CREATE UNIQUE INDEX "orders_order_number_key" ON "orders"("order_number");
CREATE UNIQUE INDEX "orders_user_checkout_idempotency_key" ON "orders"("user_id", "checkout_idempotency_key");
CREATE UNIQUE INDEX "payments_request_id_key" ON "payments"("request_id");
CREATE UNIQUE INDEX "payments_provider_transaction_id_key" ON "payments"("provider_transaction_id");
CREATE UNIQUE INDEX "payments_order_attempt_key" ON "payments"("order_id", "attempt_number");
CREATE UNIQUE INDEX "refunds_request_id_key" ON "refunds"("request_id");
CREATE UNIQUE INDEX "refunds_provider_refund_id_key" ON "refunds"("provider_refund_id");
CREATE UNIQUE INDEX "refunds_payment_attempt_key" ON "refunds"("payment_id", "attempt_number");
CREATE UNIQUE INDEX "shipments_tracking_code_key" ON "shipments"("tracking_code");
CREATE UNIQUE INDEX "shipments_order_attempt_key" ON "shipments"("order_id", "attempt_number");
CREATE UNIQUE INDEX "promotions_code_key" ON "promotions"("code");
CREATE UNIQUE INDEX "promotion_usages_order_id_key" ON "promotion_usages"("order_id");
CREATE UNIQUE INDEX "inventory_transactions_idempotency_key_key" ON "inventory_transactions"("idempotency_key");
CREATE UNIQUE INDEX "system_settings_setting_key_key" ON "system_settings"("setting_key");

CREATE INDEX "user_addresses_user_id_idx" ON "user_addresses"("user_id");
CREATE INDEX "refresh_tokens_user_id_expires_at_idx" ON "refresh_tokens"("user_id", "expires_at");
CREATE INDEX "categories_parent_id_status_idx" ON "categories"("parent_id", "status");
CREATE INDEX "products_category_id_status_idx" ON "products"("category_id", "status");
CREATE INDEX "products_brand_id_status_idx" ON "products"("brand_id", "status");
CREATE INDEX "product_variants_product_id_status_idx" ON "product_variants"("product_id", "status");
CREATE INDEX "product_images_product_id_sort_order_idx" ON "product_images"("product_id", "sort_order");
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");
CREATE INDEX "order_status_histories_order_id_created_at_idx" ON "order_status_histories"("order_id", "created_at");
CREATE INDEX "orders_user_id_created_at_idx" ON "orders"("user_id", "created_at");
CREATE INDEX "orders_status_admin_confirmation_deadline_at_idx" ON "orders"("status", "admin_confirmation_deadline_at");
CREATE INDEX "orders_status_payment_deadline_at_idx" ON "orders"("status", "payment_deadline_at");
CREATE INDEX "orders_status_delivered_at_idx" ON "orders"("status", "delivered_at");
CREATE INDEX "payments_order_id_status_idx" ON "payments"("order_id", "status");
CREATE INDEX "refunds_payment_id_status_idx" ON "refunds"("payment_id", "status");
CREATE INDEX "shipments_order_id_status_idx" ON "shipments"("order_id", "status");
CREATE INDEX "promotions_status_starts_at_ends_at_idx" ON "promotions"("status", "starts_at", "ends_at");
CREATE INDEX "promotion_usages_promotion_id_user_id_status_idx" ON "promotion_usages"("promotion_id", "user_id", "status");
CREATE INDEX "inventory_transactions_product_variant_id_created_at_idx" ON "inventory_transactions"("product_variant_id", "created_at");
CREATE INDEX "inventory_transactions_order_id_idx" ON "inventory_transactions"("order_id");
CREATE INDEX "audit_logs_entity_type_entity_id_created_at_idx" ON "audit_logs"("entity_type", "entity_id", "created_at");
CREATE INDEX "audit_logs_user_id_created_at_idx" ON "audit_logs"("user_id", "created_at");

ALTER TABLE "user_addresses" ADD CONSTRAINT "user_addresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "categories" ADD CONSTRAINT "categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "products" ADD CONSTRAINT "products_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "carts" ADD CONSTRAINT "carts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "carts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_product_variant_id_fkey" FOREIGN KEY ("product_variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_variant_id_fkey" FOREIGN KEY ("product_variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_status_histories" ADD CONSTRAINT "order_status_histories_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_status_histories" ADD CONSTRAINT "order_status_histories_changed_by_user_id_fkey" FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "promotion_usages" ADD CONSTRAINT "promotion_usages_promotion_id_fkey" FOREIGN KEY ("promotion_id") REFERENCES "promotions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "promotion_usages" ADD CONSTRAINT "promotion_usages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "promotion_usages" ADD CONSTRAINT "promotion_usages_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_product_variant_id_fkey" FOREIGN KEY ("product_variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_changed_by_user_id_fkey" FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
