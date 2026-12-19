-- Down for 20261219040000_payroll_runs.sql. This DESTROYS pay runs, lines and amendments. Export anything you need first.
-- Locked runs are protected by triggers; drop the triggers first only if you truly intend to remove locked history.
drop table if exists public.pay_run_amendments;
drop table if exists public.pay_run_sources;
drop table if exists public.pay_run_lines;
drop table if exists public.pay_runs;
drop table if exists public.payroll_settings;
drop function if exists public.pay_runs_guard();
drop function if exists public.pay_run_children_guard();
