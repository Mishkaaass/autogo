BEGIN;
SET LOCAL lock_timeout='10s';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS offer_address text CHECK (offer_address IS NULL OR char_length(offer_address) BETWEEN 3 AND 86);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS vehicle_make text CHECK (vehicle_make IS NULL OR char_length(vehicle_make) BETWEEN 2 AND 32);
COMMIT;
