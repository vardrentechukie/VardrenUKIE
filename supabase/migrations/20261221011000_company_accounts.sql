-- Managed onboarding stage 2: the company record Vardren creates for each customer, and owner invitations.
-- Additive only: one new table, three columns on organization_invites, one function. Existing companies are untouched
-- (they simply have no account record until a platform administrator records one).
-- Reached only through the service role, like the other platform tables.
-- Reverse with supabase/migrations-down/20261221011000_company_accounts.down.sql.
create table public.organization_accounts (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 registered_name text not null check (length(btrim(registered_name)) between 2 and 200),
 trading_name text check (trading_name is null or length(btrim(trading_name)) between 2 and 200),
 company_number text check (company_number is null or company_number ~ '^[A-Za-z0-9 -]{5,20}$'),
 address_line1 text not null check (length(btrim(address_line1)) between 2 and 200),
 address_line2 text check (address_line2 is null or length(address_line2) <= 200),
 city text not null check (length(btrim(city)) between 2 and 100),
 postcode text not null check (length(btrim(postcode)) between 3 and 12),
 country text not null default 'GB' check (country in ('GB','IE')),
 phone text not null check (phone ~ '^[+0-9() -]{7,24}$'),
 email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
 website text check (website is null or website ~ '^https?://[^\s]+$'),
 contact_name text not null check (length(btrim(contact_name)) between 2 and 120),
 contact_title text not null check (length(btrim(contact_title)) between 2 and 120),
 contact_email text not null check (contact_email = lower(contact_email) and contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(contact_email) <= 254),
 contact_phone text not null check (contact_phone ~ '^[+0-9() -]{7,24}$'),
 billing_frequency text not null default 'monthly' check (billing_frequency in ('monthly','annual')),
 employee_allowance integer not null default 50 check (employee_allowance between 1 and 100000),
 subscription_starts_on date not null default current_date,
 trial_ends_on date,
 timezone text not null default 'Europe/London' check (timezone in ('Europe/London')),
 currency text not null default 'GBP' check (currency in ('GBP','EUR')),
 jurisdiction text not null default 'england-wales' check (jurisdiction in ('england-wales','scotland','northern-ireland','ireland')),
 account_status text not null default 'trial' check (account_status in ('trial','active')),
 owner_activated_at timestamptz,
 created_by uuid references public.app_users(id),
 created_at timestamptz not null default now(),
 updated_by uuid references public.app_users(id),
 updated_at timestamptz not null default now(),
 check (trial_ends_on is null or trial_ends_on >= subscription_starts_on),
 check (account_status <> 'trial' or trial_ends_on is not null)
);
-- The same company cannot be created twice, however its number or name is spelled.
create unique index organization_accounts_company_number_idx on public.organization_accounts (upper(regexp_replace(company_number, '[^A-Za-z0-9]', '', 'g'))) where company_number is not null;
create unique index organization_accounts_registered_name_idx on public.organization_accounts (lower(btrim(registered_name)));
alter table public.organization_accounts enable row level security;
revoke all on public.organization_accounts from public, anon, authenticated;
grant select, insert, update on public.organization_accounts to service_role;

-- Owner invitations are ordinary invitations marked as such, so acceptance, expiry, revocation and single use are shared.
alter table public.organization_invites
 add column kind text not null default 'staff' check (kind in ('owner','staff')),
 add column last_sent_at timestamptz,
 add column send_count integer not null default 0 check (send_count >= 0);
-- A company has at most one open owner invitation at a time.
create unique index organization_invites_one_open_owner_idx on public.organization_invites (organization_id) where kind = 'owner' and accepted_at is null and revoked_at is null;

-- Creates a company, its profile, its plan, its first owner invitation and the audit entry in one transaction,
-- so a failure part-way never leaves half a company behind.
create function public.platform_create_company(
 p_actor uuid, p_actor_email text, p_name text, p_slug text, p_plan text, p_profile jsonb,
 p_owner_email text, p_token_hash text, p_expires timestamptz
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
 insert into public.organizations(name, slug, created_by) values (p_name, p_slug, p_actor) returning id into v_id;
 insert into public.organization_accounts(
  organization_id, registered_name, trading_name, company_number, address_line1, address_line2, city, postcode, country, phone, email, website,
  contact_name, contact_title, contact_email, contact_phone, billing_frequency, employee_allowance, subscription_starts_on, trial_ends_on,
  timezone, currency, jurisdiction, account_status, created_by, updated_by)
 values (
  v_id, p_profile->>'registered_name', nullif(p_profile->>'trading_name', ''), nullif(p_profile->>'company_number', ''), p_profile->>'address_line1', nullif(p_profile->>'address_line2', ''),
  p_profile->>'city', p_profile->>'postcode', p_profile->>'country', p_profile->>'phone', p_profile->>'email', nullif(p_profile->>'website', ''),
  p_profile->>'contact_name', p_profile->>'contact_title', p_profile->>'contact_email', p_profile->>'contact_phone', p_profile->>'billing_frequency',
  (p_profile->>'employee_allowance')::integer, (p_profile->>'subscription_starts_on')::date, nullif(p_profile->>'trial_ends_on', '')::date,
  p_profile->>'timezone', p_profile->>'currency', p_profile->>'jurisdiction', p_profile->>'account_status', p_actor, p_actor);
 insert into public.tenant_entitlements(organization_id, plan, updated_by) values (v_id, p_plan, p_actor)
  on conflict (organization_id) do update set plan = excluded.plan, updated_by = excluded.updated_by, updated_at = now();
 if p_owner_email is not null then
  insert into public.organization_invites(organization_id, email, role_id, site_ids, token_hash, requested_by, expires_at, kind)
  values (v_id, lower(p_owner_email), 'org-admin', '{}', p_token_hash, p_actor, p_expires, 'owner');
 end if;
 insert into public.platform_audit(actor_id, actor_email, action, organization_id, organization_name, detail)
 values (p_actor, p_actor_email, 'Company created', v_id, p_name, jsonb_build_object('plan', p_plan, 'ownerInvited', p_owner_email is not null, 'jurisdiction', p_profile->>'jurisdiction', 'accountStatus', p_profile->>'account_status'));
 return v_id;
end $$;
revoke all on function public.platform_create_company(uuid, text, text, text, text, jsonb, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.platform_create_company(uuid, text, text, text, text, jsonb, text, text, timestamptz) to service_role;
