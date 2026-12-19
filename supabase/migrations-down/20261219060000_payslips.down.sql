-- Down for 20261219060000_payslips.sql. DESTROYS payslips, including published ones. Export anything you need first.
drop table if exists public.payslips;
drop function if exists public.payslips_guard();
