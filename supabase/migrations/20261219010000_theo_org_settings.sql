-- Per-company switch for Theo, controlled only from the Platform Console (server side, service role).
-- Theo is available to a company when this row says enabled AND the server-wide configuration allows it (THEO_DATA_MODE, provider, confirmed terms).
-- Reverse with supabase/migrations-down/20261219010000_theo_org_settings.down.sql.
create table public.theo_org_settings (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 enabled boolean not null default false,
 updated_by uuid,
 updated_at timestamptz not null default now()
);
alter table public.theo_org_settings enable row level security;
revoke all on public.theo_org_settings from public, anon, authenticated;
grant select, insert, update, delete on public.theo_org_settings to service_role;
