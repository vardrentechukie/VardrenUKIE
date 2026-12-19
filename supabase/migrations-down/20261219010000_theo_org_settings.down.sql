-- Down for 20261219010000_theo_org_settings.sql: removes the per-company Theo switches. Theo is then off unless THEO_ENABLED_ORGS names a company.
drop table if exists public.theo_org_settings;
