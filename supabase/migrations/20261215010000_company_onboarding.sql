-- Company onboarding: the in-depth setup that follows organisation signup.
-- One row per company. The profile holds company, compliance, contact and operational details;
-- the onboarding columns let a half-finished setup be resumed from the step where it stopped.
create table public.organization_profiles (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  profile jsonb not null default '{}'::jsonb check (jsonb_typeof(profile) = 'object' and pg_column_size(profile) < 262144),
  onboarding_step text not null default 'company'
    check (onboarding_step in ('company','services','compliance','contacts','sites','operations','modules','team','review')),
  completed_steps text[] not null default '{}',
  onboarding_completed_at timestamptz,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.app_users(id)
);
alter table public.organization_profiles enable row level security;
revoke all on public.organization_profiles from public, anon, authenticated;
grant all on public.organization_profiles to service_role;

-- Companies that already exist were set up before onboarding existed: mark them complete so nobody is sent back through it.
insert into public.organization_profiles (organization_id, onboarding_step, onboarding_completed_at)
select id, 'review', now() from public.organizations
on conflict (organization_id) do nothing;
