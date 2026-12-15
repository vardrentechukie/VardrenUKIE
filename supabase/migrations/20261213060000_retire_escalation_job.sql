-- Applied at cut-over. Acknowledgements are gone from messaging, so the minute-by-minute escalation check is retired.
-- The job was scheduled by hand, outside the migrations, so it only exists on databases that had it. Unscheduling is
-- conditional so the migration history also applies to a fresh database (CI). On databases where this already ran,
-- the effect is identical: the job is gone.
select cron.unschedule(jobid) from cron.job where jobname = 'opero-escalations';
