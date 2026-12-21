-- Communications phase 1: per-person conversation preferences (pin, archive, mute) and a last-activity time for ordering the list.
-- Additive only. chat_post and the immutability trigger on chat_messages are not touched.

alter table public.chat_members
 add column if not exists pinned_at timestamptz,
 add column if not exists archived_at timestamptz,
 add column if not exists muted_until timestamptz;

alter table public.chat_channels add column if not exists last_message_at timestamptz;

-- Backfill from the messages already there (messages are only read, never changed).
update public.chat_channels c
set last_message_at = m.latest
from (select channel_id, max(created_at) as latest from public.chat_messages group by channel_id) m
where m.channel_id = c.id and c.last_message_at is null;

-- Keeps last_message_at current without changing chat_post.
create or replace function public.chat_touch_channel() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 update public.chat_channels set last_message_at = new.created_at where id = new.channel_id and (last_message_at is null or last_message_at < new.created_at);
 return new;
end;
$$;
drop trigger if exists chat_messages_touch_channel on public.chat_messages;
create trigger chat_messages_touch_channel after insert on public.chat_messages for each row execute function public.chat_touch_channel();
revoke all on function public.chat_touch_channel() from public, anon, authenticated;
