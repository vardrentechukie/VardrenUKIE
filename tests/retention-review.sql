begin;
insert into public.app_users(id) values ('2c29392e-f64e-4917-9b04-ae4f0789b580');
insert into public.organizations(id,name,slug,created_by) values ('2c29392e-f64e-4917-9b04-ae4f0789b581','Retention regression','retention-regression-2c29392e','2c29392e-f64e-4917-9b04-ae4f0789b580');
-- People can only be recorded against an organisation they belong to (20261214020000_tenant_isolation).
insert into public.organization_members(organization_id,user_id,role) values ('2c29392e-f64e-4917-9b04-ae4f0789b581','2c29392e-f64e-4917-9b04-ae4f0789b580','admin');
insert into public.organization_settings(organization_id,settings,updated_by) values ('2c29392e-f64e-4917-9b04-ae4f0789b581','{"retention":{"notebookDays":1},"legalHolds":[{"reference":"NB-TEST"}]}','2c29392e-f64e-4917-9b04-ae4f0789b580');
insert into public.operational_records(organization_id,record_type,reference,payload,created_by,created_at) values ('2c29392e-f64e-4917-9b04-ae4f0789b581','notebook','NB-TEST','{}','2c29392e-f64e-4917-9b04-ae4f0789b580',now()-interval '2 days');
select public.run_retention_reviews();
do $$ declare r public.retention_review_runs; begin
 select * into r from public.retention_review_runs where organization_id='2c29392e-f64e-4917-9b04-ae4f0789b581';
 if (r.due_counts->>'notebook')::integer<>1 or r.held_count<>1 then raise exception 'Due count or legal hold was not calculated';end if;
 if not exists(select 1 from public.operational_records where reference='NB-TEST' and organization_id='2c29392e-f64e-4917-9b04-ae4f0789b581') then raise exception 'Review deleted a record';end if;
end $$;
rollback;
select 'Retention review checks passed' as result;
