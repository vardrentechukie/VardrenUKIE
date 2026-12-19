-- Payslips: only from a locked run, frozen once published, never deleted once published. Rolls back its own fixtures.
begin;
insert into public.app_users(id) values ('9f29392e-f64e-4917-9b04-ae4f0789b580');
insert into public.profiles(id,full_name) values ('9f29392e-f64e-4917-9b04-ae4f0789b580','Payroll officer');
insert into public.organizations(id,name,slug,created_by) values ('9f29392e-f64e-4917-9b04-ae4f0789b581','Payslip regression','payslip-regression-9f29392e','9f29392e-f64e-4917-9b04-ae4f0789b580');
insert into public.employees(id,organization_id,employee_number,first_name,last_name) values ('9f29392e-f64e-4917-9b04-ae4f0789b590','9f29392e-f64e-4917-9b04-ae4f0789b581','E1','Test','Person');
insert into public.suite_records(id,organization_id,collection,reference,status,sensitivity,data) values ('9f29392e-f64e-4917-9b04-ae4f0789b5a0','9f29392e-f64e-4917-9b04-ae4f0789b581','pay-periods','PPD-1','approved','payroll','{}');
insert into public.pay_runs(id,organization_id,reference,name,pay_period_id,period_start,period_end) values ('9f29392e-f64e-4917-9b04-ae4f0789b5b0','9f29392e-f64e-4917-9b04-ae4f0789b581','PRN-1','Dec','9f29392e-f64e-4917-9b04-ae4f0789b5a0','2026-12-01','2026-12-31');
set local role service_role;
do $$ declare denied boolean; begin
 -- not from a draft run
 denied:=false; begin insert into public.payslips(organization_id,run_id,employee_id,employee_number,employee_name,run_reference,period_start,period_end,tax_year,employer_name,gross_pence) values ('9f29392e-f64e-4917-9b04-ae4f0789b581','9f29392e-f64e-4917-9b04-ae4f0789b5b0','9f29392e-f64e-4917-9b04-ae4f0789b590','E1','Test Person','PRN-1','2026-12-01','2026-12-31','2026-27','Acme',50000); exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'payslip was created from an unlocked run'; end if;
 update public.pay_runs set status='approved', approved_at=now(), approved_by='9f29392e-f64e-4917-9b04-ae4f0789b580' where id='9f29392e-f64e-4917-9b04-ae4f0789b5b0';
 update public.pay_runs set status='locked', locked_at=now(), locked_by='9f29392e-f64e-4917-9b04-ae4f0789b580' where id='9f29392e-f64e-4917-9b04-ae4f0789b5b0';
 insert into public.payslips(organization_id,run_id,employee_id,employee_number,employee_name,run_reference,period_start,period_end,tax_year,employer_name,gross_pence) values ('9f29392e-f64e-4917-9b04-ae4f0789b581','9f29392e-f64e-4917-9b04-ae4f0789b5b0','9f29392e-f64e-4917-9b04-ae4f0789b590','E1','Test Person','PRN-1','2026-12-01','2026-12-31','2026-27','Acme',50000);
 -- one payslip per employee per run
 denied:=false; begin insert into public.payslips(organization_id,run_id,employee_id,employee_number,employee_name,run_reference,period_start,period_end,tax_year,employer_name,gross_pence) values ('9f29392e-f64e-4917-9b04-ae4f0789b581','9f29392e-f64e-4917-9b04-ae4f0789b5b0','9f29392e-f64e-4917-9b04-ae4f0789b590','E1','Test Person','PRN-1','2026-12-01','2026-12-31','2026-27','Acme',50000); exception when unique_violation then denied:=true; end; if not denied then raise exception 'two payslips for one employee in one run'; end if;
 -- cannot publish without provider figures
 denied:=false; begin update public.payslips set status='published', published_at=now(); exception when check_violation then denied:=true; end; if not denied then raise exception 'payslip published without net pay'; end if;
 -- tax year format and non-negative money
 denied:=false; begin update public.payslips set tax_year='2026'; exception when check_violation then denied:=true; end; if not denied then raise exception 'bad tax year accepted'; end if;
 denied:=false; begin update public.payslips set net_pence=-1; exception when check_violation then denied:=true; end; if not denied then raise exception 'negative net pay accepted'; end if;
 update public.payslips set net_pence=42000, net_source='provider', imported_at=now();
 update public.payslips set status='published', published_at=now(), published_by='9f29392e-f64e-4917-9b04-ae4f0789b580';
 -- frozen once published
 denied:=false; begin update public.payslips set net_pence=1; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'published payslip was changed'; end if;
 denied:=false; begin delete from public.payslips; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'published payslip was deleted'; end if;
end $$;
reset role;
delete from public.organizations where id='9f29392e-f64e-4917-9b04-ae4f0789b581';
do $$ begin if exists (select 1 from public.payslips where organization_id='9f29392e-f64e-4917-9b04-ae4f0789b581') then raise exception 'company delete left payslips'; end if; end $$;
rollback;
select 'Payslip checks passed' as result;
