begin;
insert into public.app_users(id) values ('dc29392e-f64e-4917-9b04-ae4f0789c0a0');
create temp table profile_fixture as select jsonb_build_object(
 'registered_name','Northgate Security Ltd','trading_name','Northgate','company_number','SC123456','address_line1','1 High Street','address_line2','','city','Glasgow','postcode','G1 1AA','country','GB',
 'phone','+44 141 496 0000','email','info@northgate.example','website','https://northgate.example','contact_name','Alex Doe','contact_title','Director','contact_email','alex@northgate.example','contact_phone','+44 7700 900123',
 'billing_frequency','monthly','employee_allowance',120,'subscription_starts_on',current_date,'trial_ends_on',current_date + 30,'timezone','Europe/London','currency','GBP','jurisdiction','scotland','account_status','trial') as p;
do $$
declare fixture jsonb; first_id uuid; refused boolean; audit_count integer;
begin
 select p into fixture from profile_fixture;
 first_id := public.platform_create_company('dc29392e-f64e-4917-9b04-ae4f0789c0a0','admin@vardren.example','Northgate','northgate-test','standard',fixture,'owner@northgate.example',repeat('a',64), now() + interval '7 days');
 if (select count(*) from public.organization_accounts where organization_id=first_id)<>1 then raise exception 'The account record was not created'; end if;
 if (select plan from public.tenant_entitlements where organization_id=first_id)<>'standard' then raise exception 'The plan was not recorded'; end if;
 if not exists(select 1 from public.organization_invites where organization_id=first_id and kind='owner' and email='owner@northgate.example' and accepted_at is null) then raise exception 'The owner invitation was not created'; end if;
 select count(*) into audit_count from public.platform_audit where organization_id=first_id and action='Company created';
 if audit_count<>1 then raise exception 'Creation was not audited'; end if;
 if exists(select 1 from public.organization_members where organization_id=first_id) then raise exception 'The platform administrator became a member of the customer company'; end if;

 -- The same company number or name, spelled differently, is a duplicate.
 refused:=false; begin perform public.platform_create_company('dc29392e-f64e-4917-9b04-ae4f0789c0a0','a@b.example','Other','other-test','standard',fixture||'{"company_number":"sc 123456","registered_name":"Different Ltd"}'::jsonb,null,null,null); exception when unique_violation then refused:=true; end;
 if not refused then raise exception 'A duplicate company number was accepted'; end if;
 refused:=false; begin perform public.platform_create_company('dc29392e-f64e-4917-9b04-ae4f0789c0a0','a@b.example','Other','other-test','standard',fixture||'{"company_number":"SC999999","registered_name":"  NORTHGATE security ltd "}'::jsonb,null,null,null); exception when unique_violation then refused:=true; end;
 if not refused then raise exception 'A duplicate registered name was accepted'; end if;
 refused:=false; begin perform public.platform_create_company('dc29392e-f64e-4917-9b04-ae4f0789c0a0','a@b.example','Again','northgate-test','standard',fixture||'{"company_number":"SC999999","registered_name":"Another Ltd"}'::jsonb,null,null,null); exception when unique_violation then refused:=true; end;
 if not refused then raise exception 'A duplicate address was accepted'; end if;
 -- A failed creation leaves nothing behind.
 if exists(select 1 from public.organizations where slug='other-test') then raise exception 'A failed creation left a company behind'; end if;

 -- Only one open owner invitation per company.
 refused:=false; begin insert into public.organization_invites(organization_id,email,role_id,site_ids,token_hash,requested_by,expires_at,kind) values (first_id,'second@northgate.example','org-admin','{}',repeat('b',64),'dc29392e-f64e-4917-9b04-ae4f0789c0a0',now()+interval '1 day','owner'); exception when unique_violation then refused:=true; end;
 if not refused then raise exception 'Two open owner invitations were allowed'; end if;
 update public.organization_invites set revoked_at=now() where organization_id=first_id and kind='owner';
 insert into public.organization_invites(organization_id,email,role_id,site_ids,token_hash,requested_by,expires_at,kind) values (first_id,'second@northgate.example','org-admin','{}',repeat('b',64),'dc29392e-f64e-4917-9b04-ae4f0789c0a0',now()+interval '1 day','owner');

 -- Field rules.
 refused:=false; begin update public.organization_accounts set employee_allowance=0 where organization_id=first_id; exception when check_violation then refused:=true; end;
 if not refused then raise exception 'An allowance of zero was accepted'; end if;
 refused:=false; begin update public.organization_accounts set trial_ends_on=current_date - 1 where organization_id=first_id; exception when check_violation then refused:=true; end;
 if not refused then raise exception 'A trial ending before it starts was accepted'; end if;
 refused:=false; begin update public.organization_accounts set account_status='trial', trial_ends_on=null where organization_id=first_id; exception when check_violation then refused:=true; end;
 if not refused then raise exception 'A trial with no end date was accepted'; end if;
 refused:=false; begin update public.organization_accounts set email='Not An Email' where organization_id=first_id; exception when check_violation then refused:=true; end;
 if not refused then raise exception 'A malformed company email was accepted'; end if;
 refused:=false; begin update public.organization_accounts set website='javascript:alert(1)' where organization_id=first_id; exception when check_violation then refused:=true; end;
 if not refused then raise exception 'A non-web address was accepted as the website'; end if;
 -- Not reachable by browsers.
 if has_table_privilege('anon','public.organization_accounts','select') then raise exception 'Browsers can read company account records'; end if;
 if has_function_privilege('authenticated','public.platform_create_company(uuid,text,text,text,text,jsonb,text,text,timestamptz)','execute') then raise exception 'Browsers can create companies'; end if;
end $$;
rollback;
select 'Company account checks passed' as result;
