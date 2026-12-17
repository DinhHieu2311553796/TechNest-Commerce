-- TechNest PostgreSQL constraints and indexes not fully expressed in Prisma schema.
-- Apply as a reviewed SQL migration after Prisma creates the 21 base tables and enum types.

-- Inventory invariants: physical stock and reservations may never be negative,
-- and reservations can never exceed physical on-hand stock.
ALTER TABLE product_variants
  ADD CONSTRAINT product_variants_stock_nonnegative CHECK (stock_quantity >= 0),
  ADD CONSTRAINT product_variants_reserved_nonnegative CHECK (reserved_quantity >= 0),
  ADD CONSTRAINT product_variants_reserved_lte_stock CHECK (reserved_quantity <= stock_quantity),
  ADD CONSTRAINT product_variants_price_positive CHECK (price > 0);

-- Order money invariants.
ALTER TABLE orders
  ADD CONSTRAINT orders_subtotal_nonnegative CHECK (subtotal >= 0),
  ADD CONSTRAINT orders_discount_nonnegative CHECK (discount_amount >= 0),
  ADD CONSTRAINT orders_discount_lte_subtotal CHECK (discount_amount <= subtotal),
  ADD CONSTRAINT orders_shipping_nonnegative CHECK (shipping_fee >= 0),
  ADD CONSTRAINT orders_total_matches_components
    CHECK (total_amount = subtotal - discount_amount + shipping_fee),
  ADD CONSTRAINT orders_payment_method_deadline_consistency
    CHECK ((payment_method = 'MOMO' AND payment_deadline_at IS NOT NULL)
        OR (payment_method = 'COD' AND payment_deadline_at IS NULL));

-- One default shipping address per customer.
CREATE UNIQUE INDEX user_addresses_one_default_per_user
  ON user_addresses(user_id)
  WHERE is_default = TRUE;

-- One primary image per product; application enforces the five-image maximum.
CREATE UNIQUE INDEX product_images_one_primary_per_product
  ON product_images(product_id)
  WHERE is_primary = TRUE;

-- One successful payment per order. Failed/expired/pending attempts may be multiple.
CREATE UNIQUE INDEX payments_one_success_per_order
  ON payments(order_id)
  WHERE status = 'SUCCESS';

-- MVP refunds are full eligible product-net refunds only; a payment may have several
-- PENDING/FAILED attempts but at most one SUCCESS attempt.
CREATE UNIQUE INDEX refunds_one_success_per_payment
  ON refunds(payment_id)
  WHERE status = 'SUCCESS';

ALTER TABLE payments
  ADD CONSTRAINT payments_attempt_number_positive CHECK (attempt_number >= 1),
  ADD CONSTRAINT payments_amount_positive CHECK (amount > 0);

ALTER TABLE refunds
  ADD CONSTRAINT refunds_attempt_number_positive CHECK (attempt_number >= 1),
  ADD CONSTRAINT refunds_amount_positive CHECK (amount > 0);

-- Shipping attempts are sequential and capped at three by the state-transition service.
ALTER TABLE shipments
  ADD CONSTRAINT shipments_attempt_number_range CHECK (attempt_number BETWEEN 1 AND 3);

ALTER TABLE inventory_transactions
  ADD CONSTRAINT inventory_quantity_before_nonnegative CHECK (quantity_before >= 0),
  ADD CONSTRAINT inventory_quantity_after_nonnegative CHECK (quantity_after >= 0),
  ADD CONSTRAINT inventory_reserved_before_nonnegative CHECK (reserved_before >= 0),
  ADD CONSTRAINT inventory_reserved_after_nonnegative CHECK (reserved_after >= 0),
  ADD CONSTRAINT inventory_reserved_before_lte_stock CHECK (reserved_before <= quantity_before),
  ADD CONSTRAINT inventory_reserved_after_lte_stock CHECK (reserved_after <= quantity_after),
  ADD CONSTRAINT inventory_quantity_change_matches CHECK (quantity_change = quantity_after - quantity_before),
  ADD CONSTRAINT inventory_reserved_change_matches CHECK (reserved_change = reserved_after - reserved_before);

ALTER TABLE cart_items
  ADD CONSTRAINT cart_items_quantity_positive CHECK (quantity >= 1);

ALTER TABLE order_items
  ADD CONSTRAINT order_items_quantity_positive CHECK (quantity >= 1),
  ADD CONSTRAINT order_items_unit_price_positive CHECK (unit_price > 0),
  ADD CONSTRAINT order_items_line_total_matches CHECK (line_total = unit_price * quantity);

ALTER TABLE product_images
  ADD CONSTRAINT product_images_sort_order_nonnegative CHECK (sort_order >= 0);

ALTER TABLE products
  ADD CONSTRAINT products_warranty_months_nonnegative CHECK (warranty_months >= 0);

ALTER TABLE promotions
  ADD CONSTRAINT promotions_discount_value_positive CHECK (discount_value > 0),
  ADD CONSTRAINT promotions_min_order_nonnegative CHECK (min_order_amount >= 0),
  ADD CONSTRAINT promotions_usage_limit_positive CHECK (usage_limit > 0),
  ADD CONSTRAINT promotions_usage_per_user_positive CHECK (usage_per_user > 0),
  ADD CONSTRAINT promotions_date_range_valid CHECK (ends_at > starts_at),
  ADD CONSTRAINT promotions_max_discount_positive CHECK (max_discount_amount IS NULL OR max_discount_amount > 0),
  ADD CONSTRAINT promotions_percentage_valid CHECK (discount_type <> 'PERCENTAGE' OR discount_value <= 100);

-- IMPORTANT application-level transactional constraints (not ordinary CHECK constraints):
-- 1. Sum of SUCCESS refunds for a payment must not exceed the order's eligible product net:
--    orders.subtotal - orders.discount_amount. Shipping fee is never refundable.
-- 2. Count of RESERVED + APPLIED promotion usages must respect promotion.usage_limit;
--    per-user RESERVED + APPLIED count must respect promotion.usage_per_user.
-- 3. Product image count <= 5 per product.
-- 4. Categories parent tree must not form a cycle.
-- 5. Product/customer updates and order state transitions must lock or conditionally update rows.
-- 6. Every inventory transaction must carry a unique idempotency_key.
-- 7. Normalize users.email to lowercase and users.phone to a canonical Vietnamese format before insert.
-- 8. When an order is delivered, set orders.delivered_at exactly once; when cancelled,
--    set orders.cancelled_at; these timestamps drive expiry and monthly reporting.
