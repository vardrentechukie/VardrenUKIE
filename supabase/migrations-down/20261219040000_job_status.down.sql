-- Down for 20261219040000_job_status.sql: removes job monitoring. The jobs themselves are unaffected.
drop function if exists public.platform_scheduled_jobs();
drop function if exists public.record_job_run(text, integer, boolean, integer, text);
drop table if exists public.job_status;
