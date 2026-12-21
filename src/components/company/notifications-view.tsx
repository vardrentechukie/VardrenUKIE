"use client";
import * as React from "react";
import { AlertTriangle, BellOff, CheckCheck, CircleAlert, CircleCheck, Info, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Timestamp } from "@/components/ui/ref";
import { EmptyState } from "@/components/patterns/states";
import { cn } from "@/lib/utils";
import { tintClass, type Tint } from "@/lib/tint";
import { useVardren } from "@/prototype/store";

type Tone = "info" | "warning" | "critical" | "success";
const toneLook: Record<Tone, { Icon: React.ElementType; tint: Tint; word: string }> = {
  critical: { Icon: AlertTriangle, tint: "peach", word: "Critical" },
  warning: { Icon: CircleAlert, tint: "amber", word: "Warning" },
  success: { Icon: CircleCheck, tint: "mint", word: "Done" },
  info: { Icon: Info, tint: "sky", word: "Information" },
};
const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
const dayLabel = (key: string) => {
  const today = dayKey(new Date().toISOString());
  const yesterday = dayKey(new Date(Date.now() - 86_400_000).toISOString());
  if (key === today) return "Today";
  if (key === yesterday) return "Yesterday";
  return new Date(`${key}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
};

/** Desktop notifications: newest first, grouped by day, with read and unread filters. Marking read is saved with the person's other records. */
export function NotificationsView() {
  const s = useVardren();
  return <NotificationsList items={s.notifications} onMark={(id, read) => s.setNotifications((all) => all.map((entry) => (entry.id === id ? { ...entry, read } : entry)))} onMarkAll={() => s.setNotifications((all) => all.map((entry) => ({ ...entry, read: true })))} />;
}

export type NotificationItem = { id: string; at: string; title: string; body: string; tone: Tone; read: boolean };
/** The page itself, separate from where the records come from so it can be shown on its own. */
export function NotificationsList({ items, onMark, onMarkAll }: { items: readonly NotificationItem[]; onMark: (id: string, read: boolean) => void; onMarkAll: () => void }) {
  const [filter, setFilter] = React.useState<"all" | "unread">("all");
  const sorted = React.useMemo(() => [...items].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)), [items]);
  const unread = sorted.filter((entry) => !entry.read).length;
  const shown = filter === "unread" ? sorted.filter((entry) => !entry.read) : sorted;
  const groups = React.useMemo(() => { const map = new Map<string, typeof shown>(); for (const entry of shown) { const key = dayKey(entry.at); map.set(key, [...(map.get(key) ?? []), entry]); } return [...map]; }, [shown]);
  const mark = onMark;
  const markAll = onMarkAll;
  return (
    <div className="mx-auto grid max-w-4xl content-start gap-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight">Notifications</h1><p className="text-sm text-fg-secondary" aria-live="polite">{unread ? `${unread} unread` : "You are all caught up."}</p></div>
        <Button variant="secondary" disabled={!unread} onClick={markAll}><CheckCheck /> Mark all as read</Button>
      </div>
      <div role="tablist" aria-label="Show" className="flex w-fit gap-1 rounded-full bg-surface-raised p-1 shadow-xs">
        {([["all", "All"], ["unread", unread ? `Unread (${unread})` : "Unread"]] as const).map(([id, label]) => (
          <button key={id} role="tab" type="button" aria-selected={filter === id} onClick={() => setFilter(id)} className={cn("h-8 rounded-full px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-border-focus", filter === id ? "bg-action text-action-foreground" : "text-fg-secondary hover:text-fg")}>{label}</button>
        ))}
      </div>
      {!shown.length
        ? <EmptyState icon={BellOff} title={filter === "unread" ? "Nothing unread" : "No notifications yet"} body={filter === "unread" ? "Everything has been read." : "Alerts about your work will appear here."} />
        : groups.map(([key, list]) => (
          <section key={key} aria-label={dayLabel(key)} className="grid gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">{dayLabel(key)}</h2>
            <ul className="grid gap-2">
              {list.map((entry) => {
                const { Icon, tint, word } = toneLook[entry.tone] ?? toneLook.info;
                return (
                  <li key={entry.id} className={cn("flex items-start gap-3 rounded-xl p-4 shadow-xs", entry.read ? "bg-surface-raised/70" : "bg-surface-raised")}>
                    <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-lg [&_svg]:size-5", tintClass[tint])}><Icon /></span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 text-sm"><span className={cn(entry.read ? "font-medium" : "font-semibold")}>{entry.title}</span>{!entry.read && <span className="rounded-full bg-action-subtle px-2 py-0.5 text-2xs font-semibold text-action-text">New</span>}<span className="text-2xs font-medium uppercase tracking-wide text-fg-muted">{word}</span></p>
                      <p className="mt-0.5 text-sm text-fg-secondary">{entry.body}</p>
                      <p className="mt-1 text-xs text-fg-muted"><Timestamp iso={entry.at} /></p>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => mark(entry.id, !entry.read)} aria-label={`${entry.read ? "Mark as unread" : "Mark as read"}: ${entry.title}`}>{entry.read ? <><Undo2 /> Unread</> : <><CheckCheck /> Read</>}</Button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
    </div>
  );
}
