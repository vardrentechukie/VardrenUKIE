-- Down for 20261220010000_vetting.sql. DESTROYS all vetting cases, checks, decisions and the access log. Stored files in the vetting bucket are NOT removed. Export first.
drop table if exists public.vetting_access_log;
drop table if exists public.vetting_decisions;
drop table if exists public.vetting_documents;
drop table if exists public.vetting_checks;
drop table if exists public.vetting_cases;
drop table if exists public.vetting_check_templates;
drop function if exists public.vetting_documents_guard();
drop function if exists public.vetting_cases_guard();
-- The bucket 'vardren-vetting' is left in place on purpose: delete its files from the Supabase dashboard if you really mean to.
