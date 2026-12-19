begin;
select public.record_job_run('regression-job', 60, true, 10, null);
select public.record_job_run('regression-job', 60, false, 3, repeat('x', 500));
do $$
declare r public.job_status;
begin
 select * into r from public.job_status where job = 'regression-job';
 if r.runs <> 2 or r.failures <> 1 then raise exception 'Run counts are wrong: % / %', r.runs, r.failures; end if;
 if r.last_success_at is null or r.last_failure_at is null then raise exception 'Success and failure times were not both kept'; end if;
 if length(r.last_error) <> 300 then raise exception 'The error text was not cut to 300 characters'; end if;
 perform public.record_job_run('regression-job', 60, true, 4, null);
 select * into r from public.job_status where job = 'regression-job';
 if r.last_error is not null then raise exception 'A later success should clear the error'; end if;
 begin perform public.record_job_run('Bad Name!', 60, true, 1, null); raise exception 'A bad job name was accepted'; exception when check_violation then null; end;
 if (select relrowsecurity from pg_class where oid = 'public.job_status'::regclass) is not true then raise exception 'Row level security is off'; end if;
end $$;
rollback;
select 'Job status checks passed' as result;
