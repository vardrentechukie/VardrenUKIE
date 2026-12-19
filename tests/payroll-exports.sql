-- Payroll exports are append-only; layouts are unique per company; a bad hash is refused. Rolls back its own fixtures.
begin;
insert into public.app_users(id) values ('8e29392e-f64e-4917-9b04-ae4f0789b580');
insert into public.profiles(id,full_name) values ('8e29392e-f64e-4917-9b04-ae4f0789b580','Payroll officer');
insert into public.organizations(id,name,slug,created_by) values ('8e29392e-f64e-4917-9b04-ae4f0789b581','Export regression','export-regression-8e29392e','8e29392e-f64e-4917-9b04-ae4f0789b580');
insert into public.suite_records(id,organization_id,collection,reference,status,sensitivity,data) values ('8e29392e-f64e-4917-9b04-ae4f0789b5a0','8e29392e-f64e-4917-9b04-ae4f0789b581','pay-periods','PPD-1','approved','payroll','{}');
insert into public.pay_runs(id,organization_id,reference,name,pay_period_id,period_start,period_end) values ('8e29392e-f64e-4917-9b04-ae4f0789b5b0','8e29392e-f64e-4917-9b04-ae4f0789b581','PRN-1','Dec','8e29392e-f64e-4917-9b04-ae4f0789b5a0','2026-12-01','2026-12-31');
set local role service_role;
do $$ declare denied boolean; begin
 insert into public.payroll_export_templates(organization_id,name,definition) values ('8e29392e-f64e-4917-9b04-ae4f0789b581','Layout one','{}');
 denied:=false; begin insert into public.payroll_export_templates(organization_id,name,definition) values ('8e29392e-f64e-4917-9b04-ae4f0789b581','Layout one','{}'); exception when unique_violation then denied:=true; end; if not denied then raise exception 'duplicate layout name was allowed'; end if;
 denied:=false; begin insert into public.payroll_exports(organization_id,run_id,template_name,definition,filename,row_count,employee_count,gross_pence,content_sha256) values ('8e29392e-f64e-4917-9b04-ae4f0789b581','8e29392e-f64e-4917-9b04-ae4f0789b5b0','x','{}','f.csv',1,1,1,'nothex'); exception when check_violation then denied:=true; end; if not denied then raise exception 'bad hash was accepted'; end if;
 insert into public.payroll_exports(organization_id,run_id,template_name,definition,filename,row_count,employee_count,gross_pence,content_sha256) values ('8e29392e-f64e-4917-9b04-ae4f0789b581','8e29392e-f64e-4917-9b04-ae4f0789b5b0','x','{}','f.csv',1,1,100,repeat('a',64));
 denied:=false; begin update public.payroll_exports set gross_pence=1; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'export record was rewritten'; end if;
 denied:=false; begin delete from public.payroll_exports; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'export record was deleted'; end if;
end $$;
reset role;
delete from public.organizations where id='8e29392e-f64e-4917-9b04-ae4f0789b581';
do $$ begin if exists (select 1 from public.payroll_exports where organization_id='8e29392e-f64e-4917-9b04-ae4f0789b581') then raise exception 'company delete left export rows'; end if; end $$;
rollback;
select 'Payroll export checks passed' as result;
