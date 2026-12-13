BEGIN;
SET LOCAL lock_timeout='10s';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS demo_started_at timestamptz;
ALTER TABLE order_events ADD COLUMN IF NOT EXISTS demo_generated boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS orders_demo_drive ON orders(id) WHERE demo_started_at IS NOT NULL AND status='en_route';
-- Mark automated events clearly; never insert a chat message impersonating a partner.
CREATE OR REPLACE FUNCTION autogo_order_notice() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE rec record; msg text;
BEGIN
 SELECT customer_id,provider_id,cancelled_provider_id INTO rec FROM orders WHERE id=NEW.order_id;
 msg:=CASE NEW.to_status WHEN 'requested' THEN 'Booking requested' WHEN 'accepted' THEN 'Service partner assigned' WHEN 'en_route' THEN 'Service partner on the way' WHEN 'in_service' THEN 'Service started' WHEN 'completed' THEN 'Service completed' WHEN 'cancelled' THEN 'Booking cancelled' ELSE 'Booking updated' END;
 IF NEW.demo_generated THEN msg:=CASE NEW.to_status WHEN 'en_route' THEN 'Demo: partner on the way (2 minutes)' WHEN 'in_service' THEN 'Demo: partner arrived; service simulation started' ELSE 'Demo: ' || msg END; END IF;
 INSERT INTO inbox_notifications(user_id,kind,order_id,title) VALUES(rec.customer_id,'booking',NEW.order_id,msg);
 IF COALESCE(rec.provider_id,rec.cancelled_provider_id) IS NOT NULL THEN
 INSERT INTO inbox_notifications(user_id,kind,order_id,title) VALUES(COALESCE(rec.provider_id,rec.cancelled_provider_id),'booking',NEW.order_id,msg); END IF;
 RETURN NEW;
END $$;
COMMIT;
