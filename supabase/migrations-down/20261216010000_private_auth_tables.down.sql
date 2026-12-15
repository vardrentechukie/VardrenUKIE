-- Down for 20261216010000_private_auth_tables.sql.
-- Intentionally does nothing. The up migration only creates these tables when they are missing; on production they already
-- held every account, password hash and session before it ran. Dropping them would delete every sign-in, so this migration is
-- reverted by deleting its row from supabase_migrations.schema_migrations, leaving the tables in place.
select 1;
