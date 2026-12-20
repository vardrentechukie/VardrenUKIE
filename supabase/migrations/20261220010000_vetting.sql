-- Vetting stage 1: employee vetting cases, checks, documents, decisions and a file access log. Additive only (six new tables).
-- A case belongs to one employee. Its checks (identity, right to work, histories, references, criminal record check, SIA licence...)
-- each carry their own documents and attributable decisions. Decisions and the access log are append-only. Original documents are never
-- overwritten: a replacement supersedes the old file, which is kept. A case can only be approved when every required check has passed or been
-- waived with a reason, and never by the applicant. Reverse with supabase/migrations-down/20261220010000_vetting.down.sql.

create table public.vetting_check_templates (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  check_type text not null check (check_type in ('identity','right-to-work','address-history','employment-history','references','criminal-record','sia-licence','credit','other')),
  label text not null check (length(trim(label)) between 1 and 120),
  instructions text check (instructions is null or length(instructions) <= 1000),
  required boolean not null default true,
  active boolean not null default true,
  slots smallint not null default 1 check (slots between 1 and 5),
  updated_by uuid references public.app_users(id),
  updated_at timestamptz not null default now(),
  primary key (organization_id, check_type)
);

create table public.vetting_cases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  reference text not null,
  employee_id uuid not null,
  standard text not null default 'BS7858' check (standard in ('BS7858','BS7858-BPSS','own-policy')),
  status text not null default 'invited' check (status in ('invited','in-progress','submitted','in-review','referred','approved','rejected','withdrawn')),
  assigned_to uuid references public.app_users(id),
  opened_by uuid references public.app_users(id),
  opened_at timestamptz not null default now(),
  submitted_at timestamptz,
  decided_by uuid references public.app_users(id),
  decided_at timestamptz,
  decision_note text check (decision_note is null or length(decision_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, reference),
  foreign key (organization_id, employee_id) references public.employees(organization_id, id) deferrable initially deferred,
  check (status not in ('approved','rejected') or (decided_by is not null and decided_at is not null)),
  check (status <> 'rejected' or (decision_note is not null and length(trim(decision_note)) > 0))
);
-- One live case per employee.
create unique index vetting_cases_one_open_idx on public.vetting_cases(organization_id, employee_id) where status not in ('approved','rejected','withdrawn');
create index vetting_cases_queue_idx on public.vetting_cases(organization_id, status, submitted_at);
create index vetting_cases_employee_idx on public.vetting_cases(organization_id, employee_id);

create table public.vetting_checks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  case_id uuid not null,
  check_type text not null check (check_type in ('identity','right-to-work','address-history','employment-history','references','criminal-record','sia-licence','credit','other')),
  slot smallint not null default 1 check (slot between 1 and 5),
  label text not null check (length(trim(label)) between 1 and 120),
  required boolean not null default true,
  status text not null default 'not-started' check (status in ('not-started','in-progress','submitted','in-review','passed','failed','referred','waived')),
  -- What the applicant declared (history entries, referee details, licence number...). Reviewers verify it; it is never evidence by itself.
  declaration jsonb not null default '{}'::jsonb check (jsonb_typeof(declaration) = 'object' and octet_length(declaration::text) < 40000),
  declared_at timestamptz,
  reviewed_by uuid references public.app_users(id),
  reviewed_at timestamptz,
  review_note text check (review_note is null or length(review_note) <= 2000),
  waiver_reason text check (waiver_reason is null or length(waiver_reason) <= 1000),
  expires_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, case_id, check_type, slot),
  foreign key (organization_id, case_id) references public.vetting_cases(organization_id, id) on delete cascade,
  check (status <> 'waived' or (waiver_reason is not null and length(trim(waiver_reason)) > 0)),
  check (status not in ('passed','failed','waived') or (reviewed_by is not null and reviewed_at is not null))
);
create index vetting_checks_case_idx on public.vetting_checks(organization_id, case_id);
create index vetting_checks_expiry_idx on public.vetting_checks(organization_id, expires_on) where expires_on is not null;

create table public.vetting_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  case_id uuid not null,
  check_id uuid not null,
  file_name text not null check (length(file_name) between 1 and 260),
  content_type text not null check (length(content_type) between 3 and 120),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 26214400),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  storage_path text not null unique check (storage_path like organization_id::text || '/%' and storage_path not like '%..%'),
  description text check (description is null or length(description) <= 300),
  status text not null default 'current' check (status in ('current','superseded')),
  supersedes_id uuid,
  uploaded_by uuid not null references public.app_users(id),
  uploaded_at timestamptz not null default now(),
  superseded_at timestamptz,
  unique (organization_id, id),
  foreign key (organization_id, case_id) references public.vetting_cases(organization_id, id) on delete cascade,
  foreign key (organization_id, check_id) references public.vetting_checks(organization_id, id) on delete cascade,
  foreign key (organization_id, supersedes_id) references public.vetting_documents(organization_id, id),
  check ((status = 'superseded') = (superseded_at is not null))
);
create index vetting_documents_check_idx on public.vetting_documents(organization_id, check_id, uploaded_at desc);
create index vetting_documents_case_idx on public.vetting_documents(organization_id, case_id);

create table public.vetting_decisions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  case_id uuid not null,
  check_id uuid,
  decision text not null check (decision in ('submitted','info-requested','check-passed','check-failed','check-referred','check-waived','check-reopened','case-referred','case-approved','case-rejected','case-withdrawn','assigned')),
  note text check (note is null or length(note) <= 2000),
  actor_id uuid not null references public.app_users(id),
  created_at timestamptz not null default now(),
  foreign key (organization_id, case_id) references public.vetting_cases(organization_id, id) on delete cascade,
  foreign key (organization_id, check_id) references public.vetting_checks(organization_id, id) on delete cascade,
  check (decision not in ('check-failed','check-referred','check-waived','case-rejected','case-referred','case-withdrawn','info-requested') or (note is not null and length(trim(note)) > 0))
);
create index vetting_decisions_case_idx on public.vetting_decisions(organization_id, case_id, created_at);

create table public.vetting_access_log (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  case_id uuid not null,
  document_id uuid,
  actor_id uuid not null references public.app_users(id),
  action text not null check (action in ('view','download','upload','replace','case-view')),
  created_at timestamptz not null default now(),
  foreign key (organization_id, case_id) references public.vetting_cases(organization_id, id) on delete cascade,
  foreign key (organization_id, document_id) references public.vetting_documents(organization_id, id) on delete cascade
);
create index vetting_access_log_case_idx on public.vetting_access_log(organization_id, case_id, created_at desc);

-- Decisions and the access log never change and never go (apart from the whole company being deleted). Reuses audit_append_only().
do $$ begin
  if to_regprocedure('public.audit_append_only()') is null then raise exception 'Apply 20261218010000_append_only_audit first'; end if;
end $$;
drop trigger if exists vetting_decisions_append_only on public.vetting_decisions;
create trigger vetting_decisions_append_only before update or delete on public.vetting_decisions for each row execute function public.audit_append_only();
drop trigger if exists vetting_access_log_append_only on public.vetting_access_log;
create trigger vetting_access_log_append_only before update or delete on public.vetting_access_log for each row execute function public.audit_append_only();

-- A stored file is never rewritten: the only permitted change is marking it superseded. It can only be deleted with its company.
create or replace function public.vetting_documents_guard() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.organizations o where o.id = old.organization_id) then return old; end if;
    raise exception 'A vetting document cannot be deleted' using errcode = '42501';
  end if;
  if (new.id, new.organization_id, new.case_id, new.check_id, new.file_name, new.content_type, new.size_bytes, new.sha256, new.storage_path, new.description, new.supersedes_id, new.uploaded_by, new.uploaded_at)
     is distinct from (old.id, old.organization_id, old.case_id, old.check_id, old.file_name, old.content_type, old.size_bytes, old.sha256, old.storage_path, old.description, old.supersedes_id, old.uploaded_by, old.uploaded_at) then
    raise exception 'A vetting document cannot be changed; upload a replacement instead' using errcode = '42501';
  end if;
  if old.status = 'superseded' and new.status <> 'superseded' then raise exception 'A superseded vetting document cannot become current again' using errcode = '42501'; end if;
  return new;
end;
$$;
revoke all on function public.vetting_documents_guard() from public, anon, authenticated;
drop trigger if exists vetting_documents_guard on public.vetting_documents;
create trigger vetting_documents_guard before update or delete on public.vetting_documents for each row execute function public.vetting_documents_guard();

-- Case rules the database refuses to bend, whatever the application does.
create or replace function public.vetting_cases_guard() returns trigger language plpgsql security invoker set search_path = '' as $$
declare outstanding int; applicant uuid;
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.organizations o where o.id = old.organization_id) then return old; end if;
    raise exception 'A vetting case cannot be deleted' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if old.status in ('approved','rejected','withdrawn') then raise exception 'A closed vetting case cannot be changed' using errcode = '42501'; end if;
    if new.employee_id <> old.employee_id or new.reference <> old.reference then raise exception 'A vetting case cannot move to another employee' using errcode = '42501'; end if;
  end if;
  if new.status in ('approved','rejected') then
    select user_id into applicant from public.employees where organization_id = new.organization_id and id = new.employee_id;
    if applicant is not null and applicant = new.decided_by then raise exception 'Nobody can decide their own vetting case' using errcode = '42501'; end if;
  end if;
  if new.status = 'approved' then
    select count(*) into outstanding from public.vetting_checks c where c.organization_id = new.organization_id and c.case_id = new.id and c.required and c.status not in ('passed','waived');
    if outstanding > 0 then raise exception 'Every required check must pass or be waived before approval' using errcode = '23514'; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.vetting_cases_guard() from public, anon, authenticated;
drop trigger if exists vetting_cases_guard on public.vetting_cases;
create trigger vetting_cases_guard before update or delete on public.vetting_cases for each row execute function public.vetting_cases_guard();

do $$ declare t text; begin
  foreach t in array array['vetting_check_templates','vetting_cases','vetting_checks','vetting_documents','vetting_decisions','vetting_access_log'] loop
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

-- Private bucket for vetting files. Never public; files are only ever served by the server after a permission check and an access-log entry.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vardren-vetting', 'vardren-vetting', false, 26214400, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;
