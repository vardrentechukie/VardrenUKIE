-- Private sign-in tables, written down as a migration for the first time.
-- Until now the app created these at start-up (src/lib/local-auth/core.ts), so they were missing from the migration history
-- and a new environment could drift from production. Every statement is "if not exists": on a database where the app has
-- already created them (production), this migration changes nothing. Shapes match Better Auth 1.7 and core.ts.

create table if not exists public."user" (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  "emailVerified" boolean not null,
  image text,
  "createdAt" timestamptz not null default current_timestamp,
  "updatedAt" timestamptz not null default current_timestamp,
  "twoFactorEnabled" boolean
);
create table if not exists public.session (
  id uuid primary key default gen_random_uuid(),
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default current_timestamp,
  "updatedAt" timestamptz not null,
  "ipAddress" text,
  "userAgent" text,
  "userId" uuid not null references public."user"(id) on delete cascade
);
create table if not exists public.account (
  id uuid primary key default gen_random_uuid(),
  "accountId" text not null,
  "providerId" text not null,
  "userId" uuid not null references public."user"(id) on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz not null default current_timestamp,
  "updatedAt" timestamptz not null
);
create table if not exists public.verification (
  id uuid primary key default gen_random_uuid(),
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default current_timestamp,
  "updatedAt" timestamptz not null default current_timestamp
);
create table if not exists public."twoFactor" (
  id uuid primary key default gen_random_uuid(),
  secret text not null,
  "backupCodes" text not null,
  "userId" uuid not null references public."user"(id) on delete cascade,
  verified boolean,
  "failedVerificationCount" integer,
  "lockedUntil" timestamptz
);
create table if not exists public."rateLimit" (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  count integer not null,
  "lastRequest" bigint not null
);
create index if not exists "account_userId_idx" on public.account ("userId");
create index if not exists "session_userId_idx" on public.session ("userId");
create index if not exists "twoFactor_secret_idx" on public."twoFactor" (secret);
create index if not exists "twoFactor_userId_idx" on public."twoFactor" ("userId");
create index if not exists verification_identifier_idx on public.verification (identifier);

create table if not exists public.vardren_recovery (id text primary key, user_id text not null, token_hash text not null unique, used_at bigint);
create index if not exists vardren_recovery_user_idx on public.vardren_recovery (user_id);
create table if not exists public.vardren_limits (id text primary key, attempts integer not null, expires_at bigint not null);
create table if not exists public.vardren_devices (id text not null, organization_id text not null, user_id text not null, label text not null, seen_at bigint not null, revoked_at bigint, primary key (id, organization_id));
create table if not exists public.vardren_pins (user_id text primary key, hash text not null, salt text not null, failed integer not null default 0, locked_until bigint, updated_at bigint not null);
create table if not exists public.vardren_session_locks (session_id text primary key, user_id text not null, locked_at bigint not null);
create table if not exists public.vardren_stepups (session_id text primary key, user_id text not null, expires_at bigint not null);
create table if not exists public.vardren_integration_secrets (organization_id text not null, integration text not null, sealed bytea not null, primary key (organization_id, integration));
create table if not exists public.vardren_demo_requests (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), name text not null, email text not null, company text not null, role text, company_size text, message text, status text not null default 'new');
create table if not exists public.vardren_temp_passwords (user_id text primary key, organization_id text not null, issued_by text not null, issued_at bigint not null, expires_at bigint not null);

-- Password hashes, sessions and secrets: never reachable through Supabase's public API roles.
do $$
declare t text;
begin
  foreach t in array array['user','session','account','verification','twoFactor','rateLimit','vardren_recovery','vardren_limits','vardren_devices','vardren_pins','vardren_session_locks','vardren_stepups','vardren_integration_secrets','vardren_demo_requests','vardren_temp_passwords'] loop
    execute format('alter table public.%I enable row level security', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on public.%I from anon', t); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on public.%I from authenticated', t); end if;
  end loop;
end $$;
