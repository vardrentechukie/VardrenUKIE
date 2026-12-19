-- Payroll stage 2: CSV export templates and an export history. Additive only (two new tables). Needs 20261219040000_payroll_runs.
-- A template is a company's own column layout for a payroll provider. Every export records the exact layout used and a SHA-256 of the file,
-- so the same file can be produced again and checked, and any later change to the run is detected. Export records are append-only.
-- Reverse with supabase/migrations-down/20261219050000_payroll_exports.down.sql.

create table public.payroll_export_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 80),
  definition jsonb not null check (jsonb_typeof(definition) = 'object' and octet_length(definition::text) < 20000),
  created_by uuid references public.app_users(id),
  updated_by uuid references public.app_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, name)
);

create table public.payroll_exports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  run_id uuid not null,
  template_name text not null,
  definition jsonb not null check (jsonb_typeof(definition) = 'object' and octet_length(definition::text) < 20000),
  filename text not null check (length(filename) between 1 and 200),
  row_count integer not null check (row_count >= 0),
  employee_count integer not null check (employee_count >= 0),
  gross_pence bigint not null check (gross_pence >= 0),
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  created_by uuid references public.app_users(id),
  created_at timestamptz not null default now(),
  foreign key (organization_id, run_id) references public.pay_runs(organization_id, id) on delete cascade
);
create index payroll_exports_run_idx on public.payroll_exports(organization_id, run_id, created_at desc);

drop trigger if exists payroll_exports_append_only on public.payroll_exports;
create trigger payroll_exports_append_only before update or delete on public.payroll_exports for each row execute function public.audit_append_only();

do $$
declare t text;
begin
  foreach t in array array['payroll_export_templates','payroll_exports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    if exists (select 1 from pg_roles where rolname = 'vardren_app') then
      execute format('grant select, insert, update, delete on public.%I to vardren_app', t);
      execute format('drop policy if exists vardren_app_company on public.%I', t);
      execute format('create policy vardren_app_company on public.%I as permissive for all to vardren_app using (organization_id = public.current_organization_id()) with check (organization_id = public.current_organization_id())', t);
    end if;
  end loop;
end $$;
