-- Payroll stage 3: payslips. Additive only (one new table). Needs 20261219040000_payroll_runs.
-- A payslip is created from one employee's line in a LOCKED pay run, with the employer and employee details copied in at that moment.
-- Tax, National Insurance, pension, student loan, net pay and year-to-date figures are calculated by the payroll provider and imported;
-- Vardren does not calculate them. A published payslip can no longer be changed. Reverse with supabase/migrations-down/20261219060000_payslips.down.sql.

create table public.payslips (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  run_id uuid not null,
  employee_id uuid not null,
  employee_number text not null,
  employee_name text not null,
  ni_number text check (ni_number is null or length(ni_number) <= 20),
  tax_code text check (tax_code is null or length(tax_code) <= 20),
  run_reference text not null,
  period_start date not null,
  period_end date not null,
  pay_date date,
  tax_year text not null check (tax_year ~ '^[0-9]{4}-[0-9]{2}$'),
  employer_name text not null check (length(trim(employer_name)) between 1 and 160),
  employer_address text check (employer_address is null or length(employer_address) <= 400),
  paye_reference text check (paye_reference is null or length(paye_reference) <= 40),
  accounts_office_reference text check (accounts_office_reference is null or length(accounts_office_reference) <= 40),
  elements jsonb not null default '[]'::jsonb check (jsonb_typeof(elements) = 'array' and octet_length(elements::text) < 60000),
  gross_pence bigint not null check (gross_pence >= 0),
  reimbursement_pence bigint not null default 0 check (reimbursement_pence >= 0),
  agreed_deduction_pence bigint not null default 0 check (agreed_deduction_pence >= 0),
  provider_deductions jsonb not null default '[]'::jsonb check (jsonb_typeof(provider_deductions) = 'array' and octet_length(provider_deductions::text) < 10000),
  provider_deduction_pence bigint not null default 0 check (provider_deduction_pence >= 0),
  net_pence bigint check (net_pence is null or net_pence >= 0),
  net_source text check (net_source is null or net_source in ('provider','calculated')),
  year_to_date jsonb not null default '{}'::jsonb check (jsonb_typeof(year_to_date) = 'object' and octet_length(year_to_date::text) < 4000),
  provider_reference text check (provider_reference is null or length(provider_reference) <= 80),
  imported_at timestamptz,
  imported_by uuid references public.app_users(id),
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  published_by uuid references public.app_users(id),
  created_by uuid references public.app_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start),
  check ((status = 'draft') or (published_at is not null and net_pence is not null and imported_at is not null)),
  unique (organization_id, id),
  unique (organization_id, run_id, employee_id),
  foreign key (organization_id, run_id) references public.pay_runs(organization_id, id) on delete cascade,
  foreign key (organization_id, employee_id) references public.employees(organization_id, id) deferrable initially deferred
);
create index payslips_employee_idx on public.payslips(organization_id, employee_id, status, pay_date desc);
create index payslips_run_idx on public.payslips(organization_id, run_id);

-- Payslips can only be made from a locked run, and a published payslip never changes or disappears (apart from the whole company being deleted).
create or replace function public.payslips_guard() returns trigger language plpgsql security invoker set search_path = '' as $$
declare run_status text;
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.organizations o where o.id = old.organization_id) then return old; end if;
    if old.status = 'published' then raise exception 'A published payslip cannot be deleted' using errcode = '42501'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    select status into run_status from public.pay_runs where organization_id = new.organization_id and id = new.run_id;
    if run_status is distinct from 'locked' then raise exception 'Payslips can only be created from a locked pay run' using errcode = '42501'; end if;
    return new;
  end if;
  if old.status = 'published' then raise exception 'A published payslip cannot be changed' using errcode = '42501'; end if;
  return new;
end;
$$;
revoke all on function public.payslips_guard() from public, anon, authenticated;
drop trigger if exists payslips_guard on public.payslips;
create trigger payslips_guard before insert or update or delete on public.payslips for each row execute function public.payslips_guard();

alter table public.payslips enable row level security;
revoke all on public.payslips from public, anon, authenticated;
grant select, insert, update, delete on public.payslips to service_role;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'vardren_app') then
    grant select, insert, update, delete on public.payslips to vardren_app;
    drop policy if exists vardren_app_company on public.payslips;
    create policy vardren_app_company on public.payslips as permissive for all to vardren_app using (organization_id = public.current_organization_id()) with check (organization_id = public.current_organization_id());
  end if;
end $$;
