BEGIN;
SET LOCAL lock_timeout='10s';
CREATE TABLE IF NOT EXISTS password_reset (
 user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 token_hash text NOT NULL UNIQUE, expires_at timestamptz NOT NULL
);
GRANT SELECT,DELETE ON password_reset TO autogo_app;
GRANT UPDATE(password_hash) ON users TO autogo_app;
CREATE TABLE IF NOT EXISTS contact_preferences (
 user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 phone text NOT NULL CHECK(phone ~ '^\+[1-9][0-9]{7,14}$'), share_phone boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS support_cases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders(id),
 opened_by uuid NOT NULL REFERENCES users(id), category text NOT NULL CHECK(category IN ('service','payment','arrival','other')),
 description text NOT NULL CHECK(char_length(description) BETWEEN 10 AND 1000),
 state text NOT NULL DEFAULT 'open' CHECK(state IN ('open','resolved')),
 resolution text CHECK(resolution IS NULL OR char_length(resolution) BETWEEN 5 AND 500),
 created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz,
 resolved_by uuid REFERENCES users(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS support_one_open ON support_cases(order_id,opened_by) WHERE state='open';
CREATE INDEX IF NOT EXISTS support_queue ON support_cases(state,created_at);
-- An outbox record is committed in the same transaction as the business event.
-- No addresses, GPS, messages, phone numbers or account identifiers enter this stream.
CREATE TABLE IF NOT EXISTS service_outbox (
 event_id bigint PRIMARY KEY REFERENCES order_events(id),
 event_type text NOT NULL CHECK(event_type IN ('requested','accepted','en_route','in_service','completed','cancelled')),
 occurred_at timestamptz NOT NULL, processed_at timestamptz
);
CREATE INDEX IF NOT EXISTS service_outbox_pending ON service_outbox(event_id) WHERE processed_at IS NULL;
CREATE TABLE IF NOT EXISTS service_event_projection (
 event_id bigint PRIMARY KEY REFERENCES service_outbox(event_id),
 event_type text NOT NULL CHECK(event_type IN ('requested','accepted','en_route','in_service','completed','cancelled')),
 occurred_at timestamptz NOT NULL, processed_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION autogo_service_outbox() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO service_outbox(event_id,event_type,occurred_at) VALUES(NEW.id,NEW.to_status,NEW.created_at) ON CONFLICT(event_id) DO NOTHING;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS autogo_service_outbox_trigger ON order_events;
CREATE TRIGGER autogo_service_outbox_trigger AFTER INSERT ON order_events FOR EACH ROW EXECUTE FUNCTION autogo_service_outbox();
INSERT INTO service_outbox(event_id,event_type,occurred_at)
 SELECT id,to_status,created_at FROM order_events WHERE to_status IN ('requested','accepted','en_route','in_service','completed','cancelled') ON CONFLICT(event_id) DO NOTHING;
GRANT SELECT,INSERT,UPDATE,DELETE ON contact_preferences TO autogo_app;
GRANT SELECT,INSERT ON support_cases TO autogo_app;
GRANT UPDATE(state,resolution,resolved_at,resolved_by) ON support_cases TO autogo_app;
GRANT SELECT,INSERT ON service_outbox TO autogo_app;
GRANT UPDATE(processed_at) ON service_outbox TO autogo_app;
GRANT SELECT,INSERT ON service_event_projection TO autogo_app;
COMMIT;
