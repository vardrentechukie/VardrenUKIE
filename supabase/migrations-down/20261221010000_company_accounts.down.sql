-- Down for 20261221010000_company_accounts.sql: removes company account records and the owner-invitation columns. Companies and their invitations stay.
drop function if exists public.platform_create_company(uuid, text, text, text, text, jsonb, text, text, timestamptz);
drop index if exists public.organization_invites_one_open_owner_idx;
alter table public.organization_invites drop column if exists send_count, drop column if exists last_sent_at, drop column if exists kind;
drop table if exists public.organization_accounts;
