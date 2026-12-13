BEGIN;
SET LOCAL lock_timeout='10s';
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='orders' AND column_name='work_started_at') THEN
  ALTER TABLE orders ADD COLUMN work_started_at timestamptz;
  ALTER TABLE orders ADD COLUMN work_finished_at timestamptz;
  -- Preserve work already recorded by earlier releases; run only once.
  UPDATE orders o SET work_started_at=(SELECT uploaded_at FROM service_photos WHERE order_id=o.id AND kind='before'),
    work_finished_at=(SELECT uploaded_at FROM service_photos WHERE order_id=o.id AND kind='after')
  WHERE o.status IN ('in_service','completed') AND EXISTS(SELECT 1 FROM service_photos WHERE order_id=o.id AND kind='before');
  ALTER TABLE orders ADD CONSTRAINT work_times_ordered CHECK (work_finished_at IS NULL OR (work_started_at IS NOT NULL AND work_finished_at>=work_started_at));
 END IF;
END $$;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS demo_route_points jsonb;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS demo_road boolean NOT NULL DEFAULT false;
COMMIT;
