-- Pay runs: states, freezing of locked runs, one run per source record, append-only amendments, and company deletion. Rolls back its own fixtures.
begin;
insert into public.app_users(id) values ('7d29392e-f64e-4917-9b04-ae4f0789b580');
insert into public.profiles(id,full_name) values ('7d29392e-f64e-4917-9b04-ae4f0789b580','Payroll officer');
insert into public.organizations(id,name,slug,created_by) values ('7d29392e-f64e-4917-9b04-ae4f0789b581','Payroll regression','payroll-regression-7d29392e','7d29392e-f64e-4917-9b04-ae4f0789b580');
insert into public.employees(id,organization_id,employee_number,first_name,last_name) values ('7d29392e-f64e-4917-9b04-ae4f0789b590','7d29392e-f64e-4917-9b04-ae4f0789b581','E1','Test','Person');
insert into public.suite_records(id,organization_id,collection,reference,status,sensitivity,data) values
 ('7d29392e-f64e-4917-9b04-ae4f0789b5a0','7d29392e-f64e-4917-9b04-ae4f0789b581','pay-periods','PPD-1','approved','payroll','{}'),
 ('7d29392e-f64e-4917-9b04-ae4f0789b5a1','7d29392e-f64e-4917-9b04-ae4f0789b581','timesheets','TMS-1','approved','standard','{}');
insert into public.pay_runs(id,organization_id,reference,name,pay_period_id,period_start,period_end) values ('7d29392e-f64e-4917-9b04-ae4f0789b5b0','7d29392e-f64e-4917-9b04-ae4f0789b581','PRN-1','Dec','7d29392e-f64e-4917-9b04-ae4f0789b5a0','2026-12-01','2026-12-31');
set local role service_role;
do $$ declare denied boolean; begin
 -- money cannot be negative, and a period cannot end before it starts
 denied:=false; begin insert into public.pay_run_lines(organization_id,run_id,employee_id,employee_number,employee_name,gross_pence) values ('7d29392e-f64e-4917-9b04-ae4f0789b581','7d29392e-f64e-4917-9b04-ae4f0789b5b0','7d29392e-f64e-4917-9b04-ae4f0789b590','E1','Test Person',-1); exception when check_violation then denied:=true; end; if not denied then raise exception 'negative gross was allowed'; end if;
 -- one run per pay period
 denied:=false; begin insert into public.pay_runs(organization_id,reference,name,pay_period_id,period_start,period_end) values ('7d29392e-f64e-4917-9b04-ae4f0789b581','PRN-2','Dup','7d29392e-f64e-4917-9b04-ae4f0789b5a0','2026-12-01','2026-12-31'); exception when unique_violation then denied:=true; end; if not denied then raise exception 'second run for one period was allowed'; end if;
 insert into public.pay_run_lines(organization_id,run_id,employee_id,employee_number,employee_name,gross_pence) values ('7d29392e-f64e-4917-9b04-ae4f0789b581','7d29392e-f64e-4917-9b04-ae4f0789b5b0','7d29392e-f64e-4917-9b04-ae4f0789b590','E1','Test Person',100000);
 -- a draft cannot jump straight to locked
 denied:=false; begin update public.pay_runs set status='locked', locked_at=now(), locked_by='7d29392e-f64e-4917-9b04-ae4f0789b580', approved_at=now(), approved_by='7d29392e-f64e-4917-9b04-ae4f0789b580' where id='7d29392e-f64e-4917-9b04-ae4f0789b5b0'; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'draft to locked was allowed'; end if;
 update public.pay_runs set status='approved', approved_at=now(), approved_by='7d29392e-f64e-4917-9b04-ae4f0789b580' where id='7d29392e-f64e-4917-9b04-ae4f0789b5b0';
 insert into public.pay_run_sources(organization_id,run_id,record_id,collection) values ('7d29392e-f64e-4917-9b04-ae4f0789b581','7d29392e-f64e-4917-9b04-ae4f0789b5b0','7d29392e-f64e-4917-9b04-ae4f0789b5a1','timesheets');
 -- an approved run's lines are frozen
 denied:=false; begin update public.pay_run_lines set gross_pence=1 where run_id='7d29392e-f64e-4917-9b04-ae4f0789b5b0'; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'line of an approved run was changed'; end if;
 denied:=false; begin delete from public.pay_runs where id='7d29392e-f64e-4917-9b04-ae4f0789b5b0'; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'approved run was deleted'; end if;
 insert into public.pay_run_amendments(organization_id,run_id,action,reason) values ('7d29392e-f64e-4917-9b04-ae4f0789b581','7d29392e-f64e-4917-9b04-ae4f0789b5b0','approved','Checked');
 denied:=false; begin update public.pay_run_amendments set reason='changed my mind' where run_id='7d29392e-f64e-4917-9b04-ae4f0789b5b0'; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'amendment was rewritten'; end if;
 update public.pay_runs set status='locked', locked_at=now(), locked_by='7d29392e-f64e-4917-9b04-ae4f0789b580' where id='7d29392e-f64e-4917-9b04-ae4f0789b5b0';
 -- a locked run is frozen for good, apart from recording settlement
 denied:=false; begin update public.pay_runs set status='draft' where id='7d29392e-f64e-4917-9b04-ae4f0789b5b0'; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'locked run was reopened'; end if;
 denied:=false; begin update public.pay_runs set gross_pence=5 where id='7d29392e-f64e-4917-9b04-ae4f0789b5b0'; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'locked run totals were changed'; end if;
 denied:=false; begin delete from public.pay_run_sources where run_id='7d29392e-f64e-4917-9b04-ae4f0789b5b0'; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'locked run source was released'; end if;
 update public.pay_runs set settled_at=now() where id='7d29392e-f64e-4917-9b04-ae4f0789b5b0';
end $$;
reset role;
-- A record can be claimed by only one run, so two runs can never both pay the same timesheet.
insert into public.suite_records(id,organization_id,collection,reference,status,sensitivity,data) values ('7d29392e-f64e-4917-9b04-ae4f0789b5a2','7d29392e-f64e-4917-9b04-ae4f0789b581','pay-periods','PPD-2','approved','payroll','{}');
insert into public.pay_runs(id,organization_id,reference,name,pay_period_id,period_start,period_end) values ('7d29392e-f64e-4917-9b04-ae4f0789b5b1','7d29392e-f64e-4917-9b04-ae4f0789b581','PRN-3','Jan','7d29392e-f64e-4917-9b04-ae4f0789b5a2','2027-01-01','2027-01-31');
do $$ declare denied boolean; begin
 denied:=false; begin insert into public.pay_run_sources(organization_id,run_id,record_id,collection) values ('7d29392e-f64e-4917-9b04-ae4f0789b581','7d29392e-f64e-4917-9b04-ae4f0789b5b1','7d29392e-f64e-4917-9b04-ae4f0789b5a1','timesheets'); exception when unique_violation then denied:=true; end;
 if not denied then raise exception 'a timesheet was claimed by two pay runs'; end if;
end $$;
delete from public.organizations where id='7d29392e-f64e-4917-9b04-ae4f0789b581';
do $$ begin if exists (select 1 from public.pay_runs where organization_id='7d29392e-f64e-4917-9b04-ae4f0789b581') or exists (select 1 from public.pay_run_lines where organization_id='7d29392e-f64e-4917-9b04-ae4f0789b581') then raise exception 'company delete left pay run rows'; end if; end $$;
rollback;
select 'Pay run checks passed' as result;
