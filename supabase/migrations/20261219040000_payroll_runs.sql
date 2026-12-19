-- Payroll stage 1: pay runs. Additive only (new tables, new triggers); nothing existing is changed.
-- A pay run is a snapshot of one pay period: one line per employee with every pay element, in whole pence.
-- States: draft -> approved -> locked. A locked run can never change. Corrections are attributable adjustments in a later run.
-- Reverse with supabase/migrations-down/20261219040000_payroll_runs.down.sql (only safe while no run is locked).

create table public.payroll_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  employer_name text check (employer_name is null or length(trim(employer_name)) between 1 and 160),
  paye_reference text check (paye_reference is null or length(paye_reference) <= 40),
  accounts_office_reference text check (accounts_office_reference is null or length(accounts_office_reference) <= 40),
  employer_address text check (employer_address is null or length(employer_address) <= 400),
  require_second_approver boolean not null default false,
  updated_by uuid references public.app_users(id),
  updated_at timestamptz not null default now()
);

create table public.pay_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  reference text not null,
  name text not null check (length(trim(name)) between 1 and 160),
  pay_period_id uuid not null,
  period_start date not null,
  period_end date not null,
  pay_date date,
  status text not null default 'draft' check (status in ('draft','approved','locked')),
  line_count integer not null default 0 check (line_count >= 0),
  gross_pence bigint not null default 0 check (gross_pence >= 0),
  reimbursement_pence bigint not null default 0 check (reimbursement_pence >= 0),
  deduction_pence bigint not null default 0 check (deduction_pence >= 0),
  calculated_at timestamptz,
  calculated_by uuid references public.app_users(id),
  approved_at timestamptz,
  approved_by uuid references public.app_users(id),
  locked_at timestamptz,
  locked_by uuid references public.app_users(id),
  settled_at timestamptz,
  version integer not null default 1,
  created_by uuid references public.app_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start),
  check ((status = 'draft') or (approved_at is not null and approved_by is not null)),
  check ((status <> 'locked') or (locked_at is not null and locked_by is not null)),
  unique (organization_id, id),
  unique (organization_id, reference),
  unique (organization_id, pay_period_id),
  foreign key (organization_id, pay_period_id) references public.suite_records(organization_id, id) deferrable initially deferred
);
create index pay_runs_org_status_idx on public.pay_runs(organization_id, status, created_at desc);

create table public.pay_run_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  run_id uuid not null,
  employee_id uuid not null,
  employee_number text not null,
  employee_name text not null,
  regular_minutes integer not null default 0 check (regular_minutes >= 0),
  overtime_minutes integer not null default 0 check (overtime_minutes >= 0),
  elements jsonb not null default '[]'::jsonb check (jsonb_typeof(elements) = 'array' and octet_length(elements::text) < 60000),
  issues jsonb not null default '[]'::jsonb check (jsonb_typeof(issues) = 'array' and octet_length(issues::text) < 20000),
  gross_pence bigint not null default 0 check (gross_pence >= 0),
  reimbursement_pence bigint not null default 0 check (reimbursement_pence >= 0),
  deduction_pence bigint not null default 0 check (deduction_pence >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (run_id, employee_id),
  foreign key (organization_id, run_id) references public.pay_runs(organization_id, id) on delete cascade,
  -- Deferred so that deleting a whole company (which removes its employees and its pay runs in separate steps) still works. Deleting one employee who has pay lines is refused.
  foreign key (organization_id, employee_id) references public.employees(organization_id, id) deferrable initially deferred
);
create index pay_run_lines_employee_idx on public.pay_run_lines(organization_id, employee_id);

-- Which source records (timesheets, allowances, expenses, deductions) an approved run has taken. A record can be in at most one run,
-- so nobody is paid twice for the same timesheet even if two people approve at the same moment.
create table public.pay_run_sources (
  organization_id uuid not null,
  run_id uuid not null,
  record_id uuid not null,
  collection text not null check (collection in ('timesheets','allowances','expenses','deductions')),
  primary key (organization_id, record_id),
  foreign key (organization_id, run_id) references public.pay_runs(organization_id, id) on delete cascade,
  foreign key (organization_id, record_id) references public.suite_records(organization_id, id) deferrable initially deferred
);
create index pay_run_sources_run_idx on public.pay_run_sources(organization_id, run_id);

-- Every manual change to a run, who made it and why. Append-only.
create table public.pay_run_amendments (
  id bigint generated always as identity primary key,
  organization_id uuid not null,
  run_id uuid not null,
  employee_id uuid,
  action text not null check (action in ('adjustment_added','adjustment_removed','recalculated','approved','reopened','locked')),
  reason text not null check (length(trim(reason)) between 3 and 500),
  amount_pence bigint,
  detail jsonb not null default '{}'::jsonb check (octet_length(detail::text) < 20000),
  actor_id uuid references public.app_users(id),
  created_at timestamptz not null default now(),
  foreign key (organization_id, run_id) references public.pay_runs(organization_id, id) on delete cascade
);
create index pay_run_amendments_run_idx on public.pay_run_amendments(organization_id, run_id, id);

-- Append-only amendments. Reuses the audit guard (rows may still go when the whole company is deleted).
drop trigger if exists pay_run_amendments_append_only on public.pay_run_amendments;
create trigger pay_run_amendments_append_only before update or delete on public.pay_run_amendments for each row execute function public.audit_append_only();

-- Pay runs: only draft -> approved, approved -> draft, approved -> locked. A locked run is frozen, and a run can only be deleted while it is a draft.
create or replace function public.pay_runs_guard() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.organizations o where o.id = old.organization_id) then return old; end if;
    if old.status <> 'draft' then raise exception 'Only a draft pay run can be deleted' using errcode = '42501'; end if;
    return old;
  end if;
  if old.status = 'locked' then
    -- The only change allowed on a locked run is recording that its source records have been settled.
    if new.settled_at is not null and old.settled_at is null and (to_jsonb(new) - 'settled_at' - 'updated_at' - 'version') = (to_jsonb(old) - 'settled_at' - 'updated_at' - 'version') then return new; end if;
    raise exception 'A locked pay run cannot be changed' using errcode = '42501';
  end if;
  if new.status <> old.status and not ((old.status = 'draft' and new.status = 'approved') or (old.status = 'approved' and new.status in ('draft','locked'))) then
    raise exception 'A pay run cannot move from % to %', old.status, new.status using errcode = '42501';
  end if;
  if old.status = 'approved' and new.status = 'approved' and (new.gross_pence, new.line_count) is distinct from (old.gross_pence, old.line_count) then
    raise exception 'An approved pay run cannot be recalculated; reopen it first' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.pay_runs_guard() from public, anon, authenticated;
drop trigger if exists pay_runs_guard on public.pay_runs;
create trigger pay_runs_guard before update or delete on public.pay_runs for each row execute function public.pay_runs_guard();

-- Lines and claimed sources can only change while their run is a draft.
create or replace function public.pay_run_children_guard() returns trigger language plpgsql security invoker set search_path = '' as $$
declare run_status text; row_org uuid; row_run uuid;
begin
  row_org := case when tg_op = 'DELETE' then old.organization_id else new.organization_id end;
  row_run := case when tg_op = 'DELETE' then old.run_id else new.run_id end;
  if tg_op = 'DELETE' and not exists (select 1 from public.organizations o where o.id = row_org) then return old; end if;
  select status into run_status from public.pay_runs where organization_id = row_org and id = row_run;
  -- Claims are taken at the moment of approval and released on reopen, so they follow the run's own transition.
  if tg_table_name = 'pay_run_sources' then
    if run_status is null then return case when tg_op = 'DELETE' then old else new end; end if;
    if tg_op = 'DELETE' and run_status = 'locked' then raise exception 'A locked pay run cannot be changed' using errcode = '42501'; end if;
    if tg_op = 'INSERT' and run_status = 'locked' then raise exception 'A locked pay run cannot be changed' using errcode = '42501'; end if;
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if run_status is null then return case when tg_op = 'DELETE' then old else new end; end if; -- run is being deleted (draft cascade)
  if run_status <> 'draft' then raise exception 'Only a draft pay run can be changed' using errcode = '42501'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function public.pay_run_children_guard() from public, anon, authenticated;
drop trigger if exists pay_run_lines_guard on public.pay_run_lines;
create trigger pay_run_lines_guard before insert or update or delete on public.pay_run_lines for each row execute function public.pay_run_children_guard();
drop trigger if exists pay_run_sources_guard on public.pay_run_sources;
create trigger pay_run_sources_guard before insert or delete on public.pay_run_sources for each row execute function public.pay_run_children_guard();

-- Privileges: the server (service role) does the work; browsers never touch these tables directly.
do $$
declare t text;
begin
  foreach t in array array['payroll_settings','pay_runs','pay_run_lines','pay_run_sources','pay_run_amendments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
grant usage, select on all sequences in schema public to service_role;

-- Database-level company isolation (ADR 0003), group "payroll". Used only when VARDREN_DB_ISOLATION includes "payroll".
do $$
declare t text;
begin
  if exists (select 1 from pg_roles where rolname = 'vardren_app') then
    foreach t in array array['payroll_settings','pay_runs','pay_run_lines','pay_run_sources','pay_run_amendments'] loop
      execute format('grant select, insert, update, delete on public.%I to vardren_app', t);
      execute format('drop policy if exists vardren_app_company on public.%I', t);
      execute format('create policy vardren_app_company on public.%I as permissive for all to vardren_app using (organization_id = public.current_organization_id()) with check (organization_id = public.current_organization_id())', t);
    end loop;
    grant usage, select on all sequences in schema public to vardren_app;
    grant select, insert, update, delete on public.suite_records to vardren_app;
  end if;
end $$;
