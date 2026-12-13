BEGIN;
SET LOCAL lock_timeout='10s';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS public_street text CHECK (public_street IS NULL OR char_length(public_street) BETWEEN 2 AND 80);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS vehicle_type text CHECK (vehicle_type IS NULL OR vehicle_type IN ('compact','sedan','suv','van','pickup','other'));
COMMIT;
