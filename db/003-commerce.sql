-- Additive, repeatable migration. Run with the database owner, not the app role.
BEGIN;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS pin_confirmed boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS payments (
  order_id uuid PRIMARY KEY REFERENCES orders(id),
  amount_cents integer NOT NULL CHECK(amount_cents>0),
  fee_cents integer NOT NULL CHECK(fee_cents>=0 AND fee_cents<=amount_cents),
  currency text NOT NULL DEFAULT 'ILS' CHECK(currency='ILS'),
  status text NOT NULL CHECK(status IN ('authorized','captured','voided','legacy')),
  reference uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz,
  CHECK ((status IN ('captured','voided'))=(settled_at IS NOT NULL))
);
-- Existing bookings have never taken money. Do not invent historical payments.
INSERT INTO payments(order_id,amount_cents,fee_cents,status)
SELECT id,price_cents,0,'legacy' FROM orders ON CONFLICT(order_id) DO NOTHING;
CREATE TABLE IF NOT EXISTS service_photos (
  order_id uuid NOT NULL REFERENCES orders(id),
  kind text NOT NULL CHECK(kind IN ('before','after')),
  content bytea NOT NULL CHECK(octet_length(content) BETWEEN 4 AND 524288),
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(order_id,kind)
);
GRANT SELECT,INSERT,UPDATE ON payments,service_photos TO autogo_app;
COMMIT;
