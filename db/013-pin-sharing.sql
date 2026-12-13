BEGIN;
SET LOCAL lock_timeout='10s';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS offer_pin_shared boolean NOT NULL DEFAULT false;
-- Old records retain their existing privacy boundary.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='orders'::regclass AND conname='offer_pin_sharing_requires_location') THEN
  ALTER TABLE orders ADD CONSTRAINT offer_pin_sharing_requires_location CHECK (NOT offer_pin_shared OR (pin_confirmed AND offer_address IS NOT NULL));
 END IF;
END $$;
COMMIT;
