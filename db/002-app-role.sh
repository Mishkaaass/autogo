#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -v app_password="$AUTOGO_APP_PASSWORD" <<'SQL'
CREATE ROLE autogo_app LOGIN PASSWORD :'app_password';
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO autogo_app;
GRANT SELECT,INSERT ON users TO autogo_app;
GRANT SELECT,INSERT,DELETE ON sessions TO autogo_app;
GRANT SELECT ON services TO autogo_app;
GRANT SELECT,INSERT,UPDATE ON orders TO autogo_app;
GRANT SELECT,INSERT ON order_events,reviews TO autogo_app;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO autogo_app;
SQL
