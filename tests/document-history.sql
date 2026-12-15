begin;
insert into public.app_users(id) values ('3c29392e-f64e-4917-9b04-ae4f0789b580');
insert into public.organizations(id,name,slug,created_by) values ('3c29392e-f64e-4917-9b04-ae4f0789b581','Document history test','doc-history-test-3c29392e','3c29392e-f64e-4917-9b04-ae4f0789b580');
-- People can only be recorded against an organisation they belong to (20261214020000_tenant_isolation).
insert into public.organization_members(organization_id,user_id,role) values ('3c29392e-f64e-4917-9b04-ae4f0789b581','3c29392e-f64e-4917-9b04-ae4f0789b580','admin');
insert into public.operational_records(id,organization_id,record_type,reference,payload,created_by) values ('3c29392e-f64e-4917-9b04-ae4f0789b582','3c29392e-f64e-4917-9b04-ae4f0789b581','documents','DOC-TEST','{"title":"First"}','3c29392e-f64e-4917-9b04-ae4f0789b580');
set local role service_role;
update public.operational_records set payload='{"title":"Second"}' where id='3c29392e-f64e-4917-9b04-ae4f0789b582';
reset role;
do $$ begin
 if not exists(select 1 from public.document_versions where document_id='3c29392e-f64e-4917-9b04-ae4f0789b582' and snapshot->>'title'='First') then raise exception 'Previous version missing';end if;
 if has_table_privilege('anon','public.document_versions','SELECT') or has_table_privilege('authenticated','public.document_versions','SELECT') then raise exception 'Browser role can access version history';end if;
end $$;
rollback;
select 'Document history checks passed' as result;
