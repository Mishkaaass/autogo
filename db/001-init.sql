BEGIN;
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('customer','provider','admin')),
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE services (
  id text PRIMARY KEY, name text NOT NULL, description text NOT NULL,
  price_cents integer NOT NULL CHECK (price_cents > 0), duration_minutes integer NOT NULL CHECK (duration_minutes > 0), active boolean NOT NULL DEFAULT true
);
INSERT INTO services(id,name,description,price_cents,duration_minutes) VALUES
('wash','Exterior wash','Mobile exterior wash and wheel cleaning',8900,45),
('detail','Interior detailing','Interior deep clean and upholstery care',24900,90),
('battery','Battery replacement','Battery inspection and standard replacement demo',39900,45),
('inspection','Vehicle inspection','Basic mobile vehicle condition inspection',14900,60);
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES users(id),
  provider_id uuid REFERENCES users(id),
  service_id text NOT NULL REFERENCES services(id),
  price_cents integer NOT NULL CHECK (price_cents > 0),
  status text NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','accepted','en_route','in_service','completed','cancelled')),
  address text NOT NULL CHECK (length(address) BETWEEN 3 AND 160),
  area text NOT NULL,
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  provider_lat double precision CHECK(provider_lat BETWEEN -90 AND 90),
  provider_lng double precision CHECK(provider_lng BETWEEN -180 AND 180),
  location_updated_at timestamptz,
  request_key uuid NOT NULL,
  request_fingerprint text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(customer_id,request_key),
  CHECK ((status IN ('requested','cancelled') AND provider_id IS NULL) OR (status NOT IN ('requested','cancelled') AND provider_id IS NOT NULL)),
  CHECK ((provider_lat IS NULL) = (provider_lng IS NULL)),
  CHECK ((provider_lat IS NULL) = (location_updated_at IS NULL))
);
CREATE UNIQUE INDEX one_active_job_per_provider ON orders(provider_id) WHERE status IN ('accepted','en_route','in_service');
CREATE INDEX orders_customer ON orders(customer_id,created_at DESC);
CREATE INDEX orders_provider ON orders(provider_id,created_at DESC);
CREATE INDEX orders_status ON orders(status,created_at DESC);
CREATE TABLE order_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES orders(id), actor_id uuid NOT NULL REFERENCES users(id),
  from_status text, to_status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX events_order ON order_events(order_id,id);
CREATE TABLE reviews (
  order_id uuid PRIMARY KEY REFERENCES orders(id), customer_id uuid NOT NULL REFERENCES users(id),
  stars integer NOT NULL CHECK(stars BETWEEN 1 AND 5), created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
