-- Vetting: one live case per employee, approval needs every required check passed or waived, the applicant cannot decide their own case,
-- decisions and the access log are append-only, stored files never change, and another company cannot be referenced. Rolls back its own fixtures.
begin;
insert into public.app_users(id) values ('7d2c1a10-0000-4000-8000-000000000001'),('7d2c1a10-0000-4000-8000-000000000002');
insert into public.profiles(id,full_name) values ('7d2c1a10-0000-4000-8000-000000000001','Vetting officer'),('7d2c1a10-0000-4000-8000-000000000002','New starter');
insert into public.organizations(id,name,slug,created_by) values ('7d2c1a10-0000-4000-8000-0000000000a1','Vetting regression A','vetting-regression-a-7d2c1a10','7d2c1a10-0000-4000-8000-000000000001'),('7d2c1a10-0000-4000-8000-0000000000a2','Vetting regression B','vetting-regression-b-7d2c1a10','7d2c1a10-0000-4000-8000-000000000001');
insert into public.employees(id,organization_id,user_id,employee_number,first_name,last_name) values ('7d2c1a10-0000-4000-8000-0000000000e1','7d2c1a10-0000-4000-8000-0000000000a1','7d2c1a10-0000-4000-8000-000000000002','E1','New','Starter'),('7d2c1a10-0000-4000-8000-0000000000e2','7d2c1a10-0000-4000-8000-0000000000a2',null,'E2','Other','Company');
set local role service_role;
insert into public.vetting_cases(id,organization_id,reference,employee_id,opened_by) values ('7d2c1a10-0000-4000-8000-0000000000c1','7d2c1a10-0000-4000-8000-0000000000a1','VET-1','7d2c1a10-0000-4000-8000-0000000000e1','7d2c1a10-0000-4000-8000-000000000001');
insert into public.vetting_checks(id,organization_id,case_id,check_type,label) values ('7d2c1a10-0000-4000-8000-0000000000d1','7d2c1a10-0000-4000-8000-0000000000a1','7d2c1a10-0000-4000-8000-0000000000c1','identity','Proof of identity');
do $$ declare denied boolean; begin
 -- only one live case per employee
 denied:=false; begin insert into public.vetting_cases(organization_id,reference,employee_id) values ('7d2c1a10-0000-4000-8000-0000000000a1','VET-2','7d2c1a10-0000-4000-8000-0000000000e1'); exception when unique_violation then denied:=true; end; if not denied then raise exception 'two live cases for one employee'; end if;
 -- a case cannot point at another company's employee
 denied:=false; begin set constraints all immediate; insert into public.vetting_cases(organization_id,reference,employee_id) values ('7d2c1a10-0000-4000-8000-0000000000a1','VET-3','7d2c1a10-0000-4000-8000-0000000000e2'); exception when foreign_key_violation then denied:=true; end; if not denied then raise exception 'cross-company employee accepted'; end if;
 -- a check cannot point at another company's case
 denied:=false; begin insert into public.vetting_checks(organization_id,case_id,check_type,label) values ('7d2c1a10-0000-4000-8000-0000000000a2','7d2c1a10-0000-4000-8000-0000000000c1','identity','x'); exception when foreign_key_violation then denied:=true; end; if not denied then raise exception 'cross-company case accepted'; end if;
 -- a waiver needs a reason, a pass needs a reviewer
 denied:=false; begin update public.vetting_checks set status='waived', reviewed_by='7d2c1a10-0000-4000-8000-000000000001', reviewed_at=now(); exception when check_violation then denied:=true; end; if not denied then raise exception 'waiver without reason accepted'; end if;
 denied:=false; begin update public.vetting_checks set status='passed'; exception when check_violation then denied:=true; end; if not denied then raise exception 'pass without reviewer accepted'; end if;
 -- approval is refused while a required check is outstanding
 denied:=false; begin update public.vetting_cases set status='approved', decided_by='7d2c1a10-0000-4000-8000-000000000001', decided_at=now(); exception when check_violation then denied:=true; end; if not denied then raise exception 'approved with an outstanding required check'; end if;
 update public.vetting_checks set status='passed', reviewed_by='7d2c1a10-0000-4000-8000-000000000001', reviewed_at=now();
 -- nobody decides their own case
 denied:=false; begin update public.vetting_cases set status='approved', decided_by='7d2c1a10-0000-4000-8000-000000000002', decided_at=now(); exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'applicant approved their own case'; end if;
 -- rejection needs a note
 denied:=false; begin update public.vetting_cases set status='rejected', decided_by='7d2c1a10-0000-4000-8000-000000000001', decided_at=now(); exception when check_violation then denied:=true; end; if not denied then raise exception 'rejection without a note accepted'; end if;
 -- documents: bad path, then immutable
 denied:=false; begin insert into public.vetting_documents(organization_id,case_id,check_id,file_name,content_type,size_bytes,sha256,storage_path,uploaded_by) values ('7d2c1a10-0000-4000-8000-0000000000a1','7d2c1a10-0000-4000-8000-0000000000c1','7d2c1a10-0000-4000-8000-0000000000d1','id.pdf','application/pdf',10,repeat('a',64),'7d2c1a10-0000-4000-8000-0000000000a2/x.pdf','7d2c1a10-0000-4000-8000-000000000002'); exception when check_violation then denied:=true; end; if not denied then raise exception 'storage path in another company accepted'; end if;
 insert into public.vetting_documents(id,organization_id,case_id,check_id,file_name,content_type,size_bytes,sha256,storage_path,uploaded_by) values ('7d2c1a10-0000-4000-8000-0000000000f1','7d2c1a10-0000-4000-8000-0000000000a1','7d2c1a10-0000-4000-8000-0000000000c1','7d2c1a10-0000-4000-8000-0000000000d1','id.pdf','application/pdf',10,repeat('a',64),'7d2c1a10-0000-4000-8000-0000000000a1/x.pdf','7d2c1a10-0000-4000-8000-000000000002');
 denied:=false; begin update public.vetting_documents set sha256=repeat('b',64); exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'document contents hash was rewritten'; end if;
 denied:=false; begin delete from public.vetting_documents; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'document was deleted'; end if;
 update public.vetting_documents set status='superseded', superseded_at=now();
 denied:=false; begin update public.vetting_documents set status='current', superseded_at=null; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'superseded document became current again'; end if;
 -- decisions and the access log are append-only, and a note is required where it matters
 insert into public.vetting_decisions(organization_id,case_id,decision,actor_id) values ('7d2c1a10-0000-4000-8000-0000000000a1','7d2c1a10-0000-4000-8000-0000000000c1','submitted','7d2c1a10-0000-4000-8000-000000000002');
 denied:=false; begin insert into public.vetting_decisions(organization_id,case_id,decision,actor_id) values ('7d2c1a10-0000-4000-8000-0000000000a1','7d2c1a10-0000-4000-8000-0000000000c1','check-failed','7d2c1a10-0000-4000-8000-000000000001'); exception when check_violation then denied:=true; end; if not denied then raise exception 'failure recorded without a reason'; end if;
 denied:=false; begin update public.vetting_decisions set note='edited'; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'decision was edited'; end if;
 denied:=false; begin delete from public.vetting_decisions; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'decision was deleted'; end if;
 insert into public.vetting_access_log(organization_id,case_id,document_id,actor_id,action) values ('7d2c1a10-0000-4000-8000-0000000000a1','7d2c1a10-0000-4000-8000-0000000000c1','7d2c1a10-0000-4000-8000-0000000000f1','7d2c1a10-0000-4000-8000-000000000001','view');
 denied:=false; begin delete from public.vetting_access_log; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'access log entry was deleted'; end if;
 -- a rightful approval works, then the case is frozen
 update public.vetting_cases set status='approved', decided_by='7d2c1a10-0000-4000-8000-000000000001', decided_at=now();
 denied:=false; begin update public.vetting_cases set status='in-progress'; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'closed case was reopened'; end if;
 denied:=false; begin delete from public.vetting_cases; exception when insufficient_privilege then denied:=true; end; if not denied then raise exception 'case was deleted'; end if;
end $$;
select 'Vetting checks passed' as result;
rollback;
