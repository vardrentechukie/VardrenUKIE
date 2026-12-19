-- Down for 20261219050000_announcements.sql: removes platform announcements and who dismissed them.
drop table if exists public.announcement_dismissals;
drop table if exists public.platform_announcements;
drop function if exists public.platform_announcements_guard();
