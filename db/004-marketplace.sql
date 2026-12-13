-- Additive migration; legacy bookings remain readable and keep their original prices.
BEGIN;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS subtotal_cents integer CHECK(subtotal_cents>0);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_cents integer CHECK(discount_cents>=0);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS coupon_code text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS vehicle text CHECK(length(vehicle)<=80);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS service_notes text CHECK(length(service_notes)<=240);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS location_source text CHECK(location_source IN ('device','simulation','unspecified'));
ALTER TABLE orders ADD COLUMN IF NOT EXISTS location_accuracy_m integer CHECK(location_accuracy_m BETWEEN 0 AND 100000);
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='orders'::regclass AND conname='marketplace_total_consistent') THEN
  ALTER TABLE orders ADD CONSTRAINT marketplace_total_consistent CHECK (
   (subtotal_cents IS NULL AND discount_cents IS NULL AND coupon_code IS NULL) OR
   (subtotal_cents IS NOT NULL AND discount_cents IS NOT NULL AND price_cents=subtotal_cents-discount_cents AND (coupon_code IS NOT NULL OR discount_cents=0))
  );
 END IF;
END; $$;
CREATE TABLE IF NOT EXISTS order_items (
 order_id uuid NOT NULL REFERENCES orders(id), service_id text NOT NULL REFERENCES services(id),
 name text NOT NULL, price_cents integer NOT NULL CHECK(price_cents>0), duration_minutes integer NOT NULL CHECK(duration_minutes>0),
 PRIMARY KEY(order_id,service_id)
);
CREATE TABLE IF NOT EXISTS coupons (
 code text PRIMARY KEY CHECK(code ~ '^[A-Z0-9]{3,24}$'), percent_off integer NOT NULL CHECK(percent_off BETWEEN 1 AND 50),
 active boolean NOT NULL DEFAULT true, expires_at timestamptz
);
INSERT INTO coupons(code,percent_off) VALUES ('AUTOGO10',10),('CARE20',20) ON CONFLICT(code) DO NOTHING;
GRANT SELECT,INSERT ON order_items TO autogo_app;
GRANT SELECT ON coupons TO autogo_app;
COMMIT;
