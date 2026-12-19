begin;
insert into public.app_users(id) values ('dc29392e-f64e-4917-9b04-ae4f0789b8a0'),('dc29392e-f64e-4917-9b04-ae4f0789b8a1');
insert into public.platform_announcements(id,title,body,severity,audience_all,created_by,starts_at) values ('dc29392e-f64e-4917-9b04-ae4f0789b8b0','Maintenance','Short break','warning',true,'dc29392e-f64e-4917-9b04-ae4f0789b8a0', now());
do $$
declare refused boolean;
begin
 refused:=false; begin update public.platform_announcements set body='changed' where id='dc29392e-f64e-4917-9b04-ae4f0789b8b0'; exception when others then refused:=true; end;
 if not refused then raise exception 'A published announcement was edited'; end if;
 refused:=false; begin delete from public.platform_announcements where id='dc29392e-f64e-4917-9b04-ae4f0789b8b0'; exception when others then refused:=true; end;
 if not refused then raise exception 'An announcement was deleted'; end if;
 refused:=false; begin insert into public.platform_announcements(title,body,severity,audience_all,created_by) values ('x','y','info',true,'dc29392e-f64e-4917-9b04-ae4f0789b8a0'); exception when check_violation then refused:=true; end;
 if not refused then raise exception 'A too-short title was accepted'; end if;
 refused:=false; begin insert into public.platform_announcements(title,body,severity,audience_all,organization_ids,created_by) values ('Targeted','y','info',false,'{}','dc29392e-f64e-4917-9b04-ae4f0789b8a0'); exception when check_violation then refused:=true; end;
 if not refused then raise exception 'A notice with no audience was accepted'; end if;
 refused:=false; begin insert into public.platform_announcements(title,body,severity,audience_all,created_by,starts_at,ends_at) values ('Backwards','y','info',true,'dc29392e-f64e-4917-9b04-ae4f0789b8a0', now(), now() - interval '1 hour'); exception when check_violation then refused:=true; end;
 if not refused then raise exception 'An end before the start was accepted'; end if;
 update public.platform_announcements set withdrawn_at = now(), withdrawn_by = 'dc29392e-f64e-4917-9b04-ae4f0789b8a0' where id='dc29392e-f64e-4917-9b04-ae4f0789b8b0';
 refused:=false; begin update public.platform_announcements set withdrawn_at = null where id='dc29392e-f64e-4917-9b04-ae4f0789b8b0'; exception when others then refused:=true; end;
 if not refused then raise exception 'A withdrawn announcement was revived'; end if;
 insert into public.announcement_dismissals(announcement_id,user_id) values ('dc29392e-f64e-4917-9b04-ae4f0789b8b0','dc29392e-f64e-4917-9b04-ae4f0789b8a1');
 refused:=false; begin insert into public.announcement_dismissals(announcement_id,user_id) values ('dc29392e-f64e-4917-9b04-ae4f0789b8b0','dc29392e-f64e-4917-9b04-ae4f0789b8a1'); exception when unique_violation then refused:=true; end;
 if not refused then raise exception 'A person dismissed the same notice twice'; end if;
end $$;
rollback;
select 'Announcement checks passed' as result;
