-- Background job monitoring for the Platform Console. Additive only: one small table, two functions.
--  * job_status: one row per recurring job the app server runs (lone-worker and duty sweeps, retention, policy reminders). It holds the latest run,
--    counts and the last short error, so a stalled safety sweep can be seen. It never holds company data.
--  * record_job_run(): the only way the app writes it, in one atomic statement.
--  * platform_scheduled_jobs(): read-only view of the database's own pg_cron jobs and their latest run, for the console.
-- Reached only through the service role. Reverse with supabase/migrations-down/20261219040000_job_status.down.sql.
create table public.job_status (
 job text primary key check (job ~ '^[a-z0-9-]{3,60}$'),
 expected_every_seconds integer not null check (expected_every_seconds between 10 and 604800),
 last_started_at timestamptz,
 last_success_at timestamptz,
 last_failure_at timestamptz,
 last_error text check (last_error is null or length(last_error) <= 300),
 last_duration_ms integer check (last_duration_ms is null or last_duration_ms >= 0),
 runs bigint not null default 0,
 failures bigint not null default 0,
 updated_at timestamptz not null default now()
);
alter table public.job_status enable row level security;
revoke all on public.job_status from public, anon, authenticated;
grant select on public.job_status to service_role;

create function public.record_job_run(p_job text, p_every integer, p_ok boolean, p_duration_ms integer, p_error text)
returns void language sql security invoker set search_path = '' as $$
 insert into public.job_status as s (job, expected_every_seconds, last_started_at, last_success_at, last_failure_at, last_error, last_duration_ms, runs, failures)
 values (p_job, p_every, now(), case when p_ok then now() end, case when not p_ok then now() end, case when p_ok then null else left(p_error, 300) end, greatest(p_duration_ms, 0), 1, case when p_ok then 0 else 1 end)
 on conflict (job) do update set
  expected_every_seconds = excluded.expected_every_seconds,
  last_started_at = excluded.last_started_at,
  last_success_at = coalesce(excluded.last_success_at, s.last_success_at),
  last_failure_at = coalesce(excluded.last_failure_at, s.last_failure_at),
  last_error = case when p_ok then null else excluded.last_error end,
  last_duration_ms = excluded.last_duration_ms,
  runs = s.runs + 1,
  failures = s.failures + case when p_ok then 0 else 1 end,
  updated_at = now();
$$;
revoke all on function public.record_job_run(text, integer, boolean, integer, text) from public, anon, authenticated;
grant execute on function public.record_job_run(text, integer, boolean, integer, text) to service_role;

create function public.platform_scheduled_jobs()
returns table (jobname text, schedule text, active boolean, last_run_at timestamptz, last_status text, last_message text)
language plpgsql security definer set search_path = '' as $$
begin
 if to_regclass('cron.job') is null then return; end if;
 if to_regclass('cron.job_run_details') is null then
  return query execute 'select j.jobname::text, j.schedule::text, j.active, null::timestamptz, null::text, null::text from cron.job j order by j.jobname';
 else
  return query execute $q$
   select j.jobname::text, j.schedule::text, j.active,
    (select max(d.start_time) from cron.job_run_details d where d.jobid = j.jobid),
    (select d.status::text from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1),
    (select left(d.return_message, 300) from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1)
   from cron.job j order by j.jobname $q$;
 end if;
end $$;
revoke all on function public.platform_scheduled_jobs() from public, anon, authenticated;
grant execute on function public.platform_scheduled_jobs() to service_role;
