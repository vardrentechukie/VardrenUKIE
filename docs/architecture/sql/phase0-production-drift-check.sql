-- Vardren Phase 0: production drift check. READ-ONLY.
-- Run in the Supabase SQL editor of the live project (nltzkjredsydkajckila). It changes nothing: every statement is a SELECT.
-- Run one numbered section at a time. If a section fails because a schema does not exist (for example supabase_migrations
-- or cron), that is itself a useful answer: note it and carry on with the next section.
-- Paste the result tables back into the thread (they contain no personal data, only names and counts).

-- 1. Which repository migrations has production recorded? Compare with supabase/migrations (40 files, last 20261215010000).
select version, name
from supabase_migrations.schema_migrations
order by version;

-- 2. Tables in public, with RLS state, policy count and whether browser roles still have any privilege.
select c.relname as table_name,
       c.relrowsecurity as rls_enabled,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as policies,
       has_table_privilege('anon', c.oid, 'select') as anon_can_select,
       has_table_privilege('authenticated', c.oid, 'select') as authenticated_can_select
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;

-- 3. Expected tables that are missing (from the repository migrations and the auth start-up code).
select expected as missing_table
from unnest(array[
  'app_users','audit_events','chat_channels','chat_clients','chat_members','chat_message_revisions','chat_messages','chat_pins',
  'chat_reactions','chat_reads','chat_settings','communication_reads','document_versions','emergency_alerts','employee_private',
  'employees','evidence_custody_events','evidence_items','evidence_shares','form_submissions','incidents','notebook_entries',
  'operational_records','organization_invites','organization_members','organization_profiles','organization_settings',
  'organizations','platform_audit','profiles','push_subscriptions','record_links','record_registry','reference_sequences',
  'retention_review_runs','shifts','sites','statement_approvals','suite_counters','suite_record_history','suite_records',
  'support_codes','tenant_brand_assets','tenant_brand_audit','tenant_brand_versions','tenant_entitlements','tenant_reference_formats',
  'user','session','account','verification','twoFactor','rateLimit','vardren_recovery','vardren_limits','vardren_devices',
  'vardren_pins','vardren_session_locks','vardren_stepups','vardren_integration_secrets','vardren_demo_requests','vardren_temp_passwords'
]) as expected
where to_regclass(format('public.%I', expected)) is null;

-- 4. Scheduled jobs and extensions.
select jobname, schedule, active from cron.job order by jobname;
select extname, extversion from pg_extension order by extname;

-- 5. Volume per data model (counts only), to size later data migrations.
select 'organizations' as what, count(*) from public.organizations
union all select 'organization_members', count(*) from public.organization_members
union all select 'employees', count(*) from public.employees
union all select 'suite_records', count(*) from public.suite_records
union all select 'operational_records', count(*) from public.operational_records
union all select 'operational_records: legacy channels', count(*) from public.operational_records where record_type = 'channels'
union all select 'operational_records: legacy messages', count(*) from public.operational_records where record_type = 'messages'
union all select 'chat_channels', count(*) from public.chat_channels
union all select 'chat_messages', count(*) from public.chat_messages
union all select 'incidents', count(*) from public.incidents
union all select 'evidence_items', count(*) from public.evidence_items;

-- 6. Legacy intelligence subjects in both stores (feature matrix: duplicated).
select record_type, count(*) from public.operational_records where record_type in ('records','persons','vehicles','exclusions') group by record_type
union all
select 'suite:' || collection, count(*) from public.suite_records where collection in ('persons','vehicles') group by collection;
