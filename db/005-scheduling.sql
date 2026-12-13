-- Future reservations do not occupy the single live dispatch slot.
BEGIN;
SET LOCAL lock_timeout='10s';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS scheduled_at timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancelled_provider_id uuid REFERENCES users(id);
DROP INDEX IF EXISTS one_active_job_per_provider;
CREATE UNIQUE INDEX one_active_job_per_provider ON orders(provider_id)
 WHERE status IN ('en_route','in_service') OR (status='accepted' AND scheduled_at IS NULL);
CREATE INDEX IF NOT EXISTS orders_provider_schedule ON orders(provider_id,scheduled_at) WHERE status='accepted';
CREATE INDEX IF NOT EXISTS orders_cancelled_provider ON orders(cancelled_provider_id) WHERE cancelled_provider_id IS NOT NULL;
COMMIT;
