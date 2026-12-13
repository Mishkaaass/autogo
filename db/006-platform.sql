BEGIN;
SET LOCAL lock_timeout='10s';
ALTER TABLE users ADD COLUMN IF NOT EXISTS verified_at timestamptz;
-- Preserve only existing local demo identities. New accounts must activate.
UPDATE users SET verified_at=created_at WHERE email IN ('customer@autogo.test','provider@autogo.test','provider2@autogo.test','admin@autogo.test') AND verified_at IS NULL;
CREATE TABLE IF NOT EXISTS account_activation (
 user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 token_hash text NOT NULL UNIQUE, expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS partner_profiles (
 user_id uuid PRIMARY KEY REFERENCES users(id), approved boolean NOT NULL DEFAULT false,
 available boolean NOT NULL DEFAULT false, auto_accept boolean NOT NULL DEFAULT false,
 area text NOT NULL DEFAULT 'Tel Aviv demo' CHECK(area IN ('Tel Aviv demo','Herzliya demo','Raanana demo')),
 services text[] NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO partner_profiles(user_id,approved) SELECT id,true FROM users WHERE role='provider' AND email IN ('provider@autogo.test','provider2@autogo.test') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS garage_vehicles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES users(id),
 label text NOT NULL CHECK(length(label) BETWEEN 1 AND 80), details text NOT NULL CHECK(length(details) BETWEEN 1 AND 80), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS garage_addresses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES users(id),
 label text NOT NULL CHECK(length(label) BETWEEN 1 AND 40), address text NOT NULL CHECK(length(address) BETWEEN 3 AND 160),
 area text NOT NULL CHECK(area IN ('Tel Aviv demo','Herzliya demo','Raanana demo')), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS garage_vehicles_owner ON garage_vehicles(customer_id);
CREATE INDEX IF NOT EXISTS garage_addresses_owner ON garage_addresses(customer_id);
CREATE TABLE IF NOT EXISTS order_messages (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders(id),
 sender_id uuid NOT NULL REFERENCES users(id), request_key uuid NOT NULL,
 message text NOT NULL CHECK(length(message) BETWEEN 1 AND 1000), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(sender_id,request_key)
);
CREATE INDEX IF NOT EXISTS order_messages_order ON order_messages(order_id,id DESC);
CREATE TABLE IF NOT EXISTS inbox_notifications (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id),
 kind text NOT NULL CHECK(kind IN ('booking','message')), order_id uuid NOT NULL REFERENCES orders(id),
 title text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), read_at timestamptz
);
CREATE INDEX IF NOT EXISTS inbox_owner ON inbox_notifications(user_id,id DESC);
CREATE TABLE IF NOT EXISTS business_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id uuid NOT NULL REFERENCES users(id),
 action text NOT NULL, target text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS auto_match boolean NOT NULL DEFAULT false;
-- Persist notifications in the same transaction as status changes, no location or message contents.
CREATE OR REPLACE FUNCTION autogo_order_notice() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE rec record; msg text;
BEGIN
 SELECT customer_id,provider_id,cancelled_provider_id INTO rec FROM orders WHERE id=NEW.order_id;
 msg:=CASE NEW.to_status WHEN 'requested' THEN 'Booking requested' WHEN 'accepted' THEN 'Service partner assigned' WHEN 'en_route' THEN 'Service partner on the way' WHEN 'in_service' THEN 'Service started' WHEN 'completed' THEN 'Service completed' WHEN 'cancelled' THEN 'Booking cancelled' ELSE 'Booking updated' END;
 INSERT INTO inbox_notifications(user_id,kind,order_id,title) VALUES(rec.customer_id,'booking',NEW.order_id,msg);
 IF COALESCE(rec.provider_id,rec.cancelled_provider_id) IS NOT NULL THEN
 INSERT INTO inbox_notifications(user_id,kind,order_id,title) VALUES(COALESCE(rec.provider_id,rec.cancelled_provider_id),'booking',NEW.order_id,msg); END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS autogo_order_notice ON order_events;
CREATE TRIGGER autogo_order_notice AFTER INSERT ON order_events FOR EACH ROW EXECUTE FUNCTION autogo_order_notice();
GRANT SELECT,DELETE ON account_activation TO autogo_app;
GRANT UPDATE(verified_at) ON users TO autogo_app;
GRANT SELECT,INSERT,UPDATE ON partner_profiles TO autogo_app;
GRANT SELECT,INSERT,DELETE ON garage_vehicles,garage_addresses TO autogo_app;
GRANT SELECT,INSERT ON order_messages,business_audit TO autogo_app;
GRANT SELECT,INSERT ON inbox_notifications TO autogo_app;
GRANT UPDATE(read_at) ON inbox_notifications TO autogo_app;
GRANT UPDATE(name,description,price_cents,duration_minutes,active) ON services TO autogo_app;
GRANT INSERT,UPDATE ON coupons TO autogo_app;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO autogo_app;
COMMIT;
