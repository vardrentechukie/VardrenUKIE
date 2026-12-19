-- Platform announcements: notices from Vardren to companies (planned maintenance, security notices), written in the Platform Console and shown as a banner
-- inside the company workspace. Additive only: two new tables. Reached only through the service role.
--  * platform_announcements: content cannot be edited once published (a trigger enforces it); an announcement is only ever withdrawn. Critical ones cannot be dismissed by people.
--  * announcement_dismissals: one row per person who dismissed a non-critical announcement.
-- Reverse with supabase/migrations-down/20261219050000_announcements.down.sql.
create table public.platform_announcements (
 id uuid primary key default gen_random_uuid(),
 title text not null check (length(title) between 3 and 120),
 body text not null check (length(body) between 1 and 1000),
 severity text not null default 'info' check (severity in ('info','warning','critical')),
 audience_all boolean not null default true,
 organization_ids uuid[] not null default '{}',
 starts_at timestamptz not null default now(),
 ends_at timestamptz,
 created_by uuid not null references public.app_users(id),
 created_at timestamptz not null default now(),
 withdrawn_at timestamptz,
 withdrawn_by uuid references public.app_users(id),
 check (ends_at is null or ends_at > starts_at),
 check ((audience_all and cardinality(organization_ids) = 0) or (not audience_all and cardinality(organization_ids) between 1 and 200))
);
create index platform_announcements_live_idx on public.platform_announcements (starts_at desc) where withdrawn_at is null;
create table public.announcement_dismissals (
 announcement_id uuid not null references public.platform_announcements(id) on delete cascade,
 user_id uuid not null references public.app_users(id),
 dismissed_at timestamptz not null default now(),
 primary key (announcement_id, user_id)
);
create function public.platform_announcements_guard() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 if tg_op = 'DELETE' then raise exception 'An announcement cannot be deleted. Withdraw it instead.'; end if;
 if (new.id, new.title, new.body, new.severity, new.audience_all, new.organization_ids, new.starts_at, new.ends_at, new.created_by, new.created_at)
    is distinct from (old.id, old.title, old.body, old.severity, old.audience_all, old.organization_ids, old.starts_at, old.ends_at, old.created_by, old.created_at) then
  raise exception 'A published announcement cannot be edited. Withdraw it and publish a new one.';
 end if;
 if old.withdrawn_at is not null and (new.withdrawn_at is distinct from old.withdrawn_at or new.withdrawn_by is distinct from old.withdrawn_by) then
  raise exception 'A withdrawn announcement cannot be changed.';
 end if;
 return new;
end $$;
revoke all on function public.platform_announcements_guard() from public, anon, authenticated;
create trigger platform_announcements_guard before update or delete on public.platform_announcements for each row execute function public.platform_announcements_guard();
alter table public.platform_announcements enable row level security;
alter table public.announcement_dismissals enable row level security;
revoke all on public.platform_announcements, public.announcement_dismissals from public, anon, authenticated;
grant select, insert, update on public.platform_announcements to service_role;
grant select, insert on public.announcement_dismissals to service_role;
