import { HttpError } from "./auth-session";
import type { Context } from "./context";
import type { Db } from "./chat";
import { announcementVisible, dismissible, type AnnouncementRow } from "@/domain/platform/announcements";

const columns = "id,title,body,severity,audience_all,organization_ids,starts_at,ends_at,withdrawn_at";

/**
 * Platform announcements this person should see now: live, aimed at their company, and not already dismissed by them.
 * If the table is missing (migration not applied) or cannot be read, nobody sees a banner: this must never get in the way of work.
 */
export async function activeAnnouncements(ctx: Context) {
  const db = ctx.db as unknown as Db;
  const now = Date.now();
  const { data, error } = await db.from("platform_announcements").select(columns).is("withdrawn_at", null).lte("starts_at", new Date(now).toISOString()).order("starts_at", { ascending: false }).limit(50);
  if (error) return [];
  const rows = ((data ?? []) as AnnouncementRow[]).filter((row) => announcementVisible(row, ctx.organization.id, now));
  if (!rows.length) return [];
  const { data: gone } = await db.from("announcement_dismissals").select("announcement_id").eq("user_id", ctx.user.id).in("announcement_id", rows.map((row) => row.id));
  const dismissed = new Set(((gone ?? []) as { announcement_id: string }[]).map((row) => row.announcement_id));
  return rows.filter((row) => !dismissed.has(row.id))
    .map((row) => ({ id: row.id, title: row.title, body: row.body, severity: row.severity, endsAt: row.ends_at, canDismiss: dismissible(row.severity) }));
}

export async function dismissAnnouncement(ctx: Context, id: string) {
  const db = ctx.db as unknown as Db;
  const { data } = await db.from("platform_announcements").select(columns).eq("id", id).maybeSingle();
  const row = data as AnnouncementRow | null;
  if (!row || !announcementVisible(row, ctx.organization.id, Date.now())) throw new HttpError(404, "Not found.");
  if (!dismissible(row.severity)) throw new HttpError(409, "This notice cannot be dismissed. It will disappear when it ends.");
  const { error } = await db.from("announcement_dismissals").upsert({ announcement_id: row.id, user_id: ctx.user.id }, { onConflict: "announcement_id,user_id", ignoreDuplicates: true });
  if (error) throw new Error("The notice could not be dismissed.");
  return null;
}
