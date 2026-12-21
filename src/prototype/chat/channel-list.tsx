"use client";
import * as React from "react";
import { Archive, ArchiveRestore, BellOff, Hash, Megaphone, MoreHorizontal, Pin, PinOff, Plus, ShieldAlert, Siren, Users, UserRound, Briefcase, Building2, Lock, PhoneCall } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { SearchField } from "@/components/ui/search-field";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { categoryChip, categoryCounts, categoryLabel, isMuted, matches, muteOptions, muteUntil, ordered, type Category } from "@/domain/chat-list";
import { chatCall } from "@/services/api";
import { clock, dayLabel } from "./format";
import type { ChatChannel, ChatMessage } from "./types";

type Hit = { message: ChatMessage; channelId: string; channelName: string };

/** Searches message text across the conversations this person can read. The server applies the same access rules as reading. */
function useMessageSearch(query: string) {
  const [hits, setHits] = React.useState<Hit[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const needle = query.trim();
  React.useEffect(() => {
    if (needle.length < 2) return;
    let live = true;
    const timer = window.setTimeout(() => { chatCall<Hit[]>("chat.search", { q: needle }).then((found) => { if (live) { setHits(found); setFailed(false); } }).catch(() => { if (live) setFailed(true); }); }, 350);
    return () => { live = false; window.clearTimeout(timer); };
  }, [needle]);
  return needle.length < 2 ? { hits: null, failed: false } : { hits, failed };
}

const kindLabel: Record<ChatChannel["kind"], string> = { direct: "Direct message", group: "Group", site: "Site channel", regional: "Regional channel", announcement: "Announcements", incident: "Incident", client: "Client" };

export function ChannelIcon({ channel, size = 20 }: { channel: Pick<ChatChannel, "kind" | "name">; size?: number }) {
  if (channel.kind === "direct") return <Avatar name={channel.name} size={size + 12} tint="lavender" />;
  const Icon = channel.kind === "announcement" ? Megaphone : channel.kind === "incident" ? Siren : channel.kind === "group" ? Users : channel.kind === "client" ? Building2 : channel.kind === "regional" ? Briefcase : Hash;
  return <span aria-hidden className="grid shrink-0 place-items-center rounded-full bg-tint-lavender text-tint-lavender-ink" style={{ width: size + 12, height: size + 12 }}><Icon size={size - 2} /></span>;
}

export type PrefsChange = { pinned?: boolean; archived?: boolean; mutedUntil?: string | null };

function RowMenu({ channel, onPrefs }: { channel: ChatChannel; onPrefs: (channel: ChatChannel, change: PrefsChange) => void }) {
  const muted = isMuted(channel);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button size="icon-sm" variant="ghost" aria-label={`Options for ${channel.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onPrefs(channel, { pinned: !channel.pinned })}>{channel.pinned ? <PinOff size={14} aria-hidden /> : <Pin size={14} aria-hidden />}{channel.pinned ? "Unpin" : "Pin to top"}</DropdownMenuItem>
        {muted
          ? <DropdownMenuItem onSelect={() => onPrefs(channel, { mutedUntil: null })}><BellOff size={14} aria-hidden />Unmute</DropdownMenuItem>
          : muteOptions.map((option) => <DropdownMenuItem key={option.id} onSelect={() => onPrefs(channel, { mutedUntil: muteUntil(option.id) })}><BellOff size={14} aria-hidden />Mute {option.label.toLowerCase()}</DropdownMenuItem>)}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => onPrefs(channel, { archived: !channel.archived })}>{channel.archived ? <ArchiveRestore size={14} aria-hidden /> : <Archive size={14} aria-hidden />}{channel.archived ? "Move back to inbox" : "Archive for me"}</DropdownMenuItem>
        <p className="px-2 py-1.5 text-xs text-fg-muted">Muting does not silence emergency alerts or broadcasts.</p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Touch: drag a row left to reveal Pin and Archive. The same actions are always available from the row menu, so swiping is a shortcut and never the only way. */
function SwipeRow({ children, enabled, channel, onPrefs }: { children: React.ReactNode; enabled: boolean; channel: ChatChannel; onPrefs: (channel: ChatChannel, change: PrefsChange) => void }) {
  const [dx, setDx] = React.useState(0);
  const start = React.useRef<{ x: number; y: number; locked: boolean } | null>(null);
  if (!enabled) return <>{children}</>;
  const reveal = 144;
  return (
    <div className="relative overflow-hidden">
      <div className="absolute inset-y-0 right-0 flex" style={{ width: reveal }} aria-hidden={dx === 0}>
        <button tabIndex={dx === 0 ? -1 : 0} className="flex-1 bg-tint-lavender text-sm font-semibold text-tint-lavender-ink" onClick={() => { setDx(0); onPrefs(channel, { pinned: !channel.pinned }); }}>{channel.pinned ? "Unpin" : "Pin"}</button>
        <button tabIndex={dx === 0 ? -1 : 0} className="flex-1 bg-surface-sunken text-sm font-semibold text-fg" onClick={() => { setDx(0); onPrefs(channel, { archived: !channel.archived }); }}>{channel.archived ? "Restore" : "Archive"}</button>
      </div>
      <div className="relative bg-surface transition-transform duration-150 motion-reduce:transition-none" style={{ transform: `translateX(${dx}px)` }}
        onTouchStart={(event) => { const touch = event.touches[0]; start.current = { x: touch.clientX, y: touch.clientY, locked: false }; }}
        onTouchMove={(event) => {
          const from = start.current; if (!from) return;
          const touch = event.touches[0], moveX = touch.clientX - from.x, moveY = touch.clientY - from.y;
          if (!from.locked && Math.abs(moveY) > Math.abs(moveX)) { start.current = null; return; }
          from.locked = true;
          setDx(Math.max(-reveal, Math.min(0, (dx === -reveal ? -reveal : 0) + moveX)));
        }}
        onTouchEnd={() => { setDx((value) => (value < -reveal / 2 ? -reveal : 0)); start.current = null; }}>
        {children}
      </div>
    </div>
  );
}

function relativeTime(at: string | null) {
  if (!at) return "";
  const date = new Date(at), now = new Date();
  if (date.toDateString() === now.toDateString()) return clock(at);
  const days = Math.floor((now.getTime() - date.getTime()) / 86_400_000);
  return days < 6 ? date.toLocaleDateString("en-GB", { weekday: "short" }) : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function ChannelList({ channels, selectedId, canLead, mobile = false, onOpen, onDirect, onGroup, onAlert, onBroadcast, onClients, onPrefs, onContactDuty, className }: {
  channels: ChatChannel[]; selectedId?: string; canLead: boolean; mobile?: boolean; onOpen: (id: string) => void; onDirect: () => void; onGroup: () => void; onAlert: () => void; onBroadcast: () => void;
  onClients?: () => void; onPrefs: (channel: ChatChannel, change: PrefsChange) => void; onContactDuty?: () => void; className?: string;
}) {
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<Category>("all");
  const [showArchived, setShowArchived] = React.useState(false);
  const needle = query.trim().toLowerCase();
  const search = useMessageSearch(query);
  const counts = categoryCounts(channels);
  const archivedCount = channels.filter((channel) => channel.archived).length;
  const shown = ordered(channels.filter((channel) => matches(channel, category, showArchived) && (!needle || channel.name.toLowerCase().includes(needle))));
  const pinned = shown.filter((channel) => channel.pinned), rest = shown.filter((channel) => !channel.pinned);
  const row = (channel: ChatChannel) => {
    const muted = isMuted(channel);
    return (
      <li key={channel.id} className="group relative">
        <SwipeRow enabled={mobile} channel={channel} onPrefs={onPrefs}>
          <button onClick={() => onOpen(channel.id)} aria-current={selectedId === channel.id ? "true" : undefined}
            className={cn("flex w-full items-center gap-3 px-3 text-left hover:bg-surface-hover", mobile ? "min-h-[4.5rem] py-3" : "min-h-16 py-2", selectedId === channel.id && "bg-tint-lavender/50")}>
            <ChannelIcon channel={channel} size={mobile ? 24 : 20} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className={cn("truncate text-sm text-fg", mobile && "text-base", channel.unread && !muted ? "font-semibold" : "font-medium")}>{channel.name}</span>
                {channel.restricted && <Lock aria-label="Restricted" size={12} className="shrink-0 text-fg-muted" />}
                {channel.pinned && <Pin aria-label="Pinned" size={12} className="shrink-0 text-fg-muted" />}
                {muted && <BellOff aria-label="Muted" size={12} className="shrink-0 text-fg-muted" />}
                {channel.legalHold && <span className="shrink-0 rounded bg-warning-subtle px-1 text-xs text-warning-text">Hold</span>}
              </span>
              <span className="block truncate text-xs text-fg-muted">{kindLabel[channel.kind]}{channel.kind === "incident" && channel.incidentRef ? ` · ${channel.incidentRef}` : ""}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <span className="text-xs text-fg-muted">{relativeTime(channel.lastAt)}</span>
              {channel.unread > 0 && <span className={cn("grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-semibold", muted ? "bg-surface-sunken text-fg-secondary" : "bg-action text-action-foreground")} aria-label={`${channel.unread} unread${muted ? ", muted" : ""}`}>{channel.unread > 99 ? "99+" : channel.unread}</span>}
            </span>
          </button>
        </SwipeRow>
        {!mobile && <span className="absolute right-1 top-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100"><RowMenu channel={channel} onPrefs={onPrefs} /></span>}
        {mobile && <span className="sr-only"><RowMenu channel={channel} onPrefs={onPrefs} /></span>}
      </li>
    );
  };
  return (
    <section aria-label="Conversations" className={cn("flex min-h-0 flex-col bg-surface", className)}>
      <header className="grid gap-2 border-b border-border p-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className={cn("font-semibold text-fg", mobile ? "text-xl" : "text-lg")}>Messages</h2>
          <div className="flex items-center gap-1">
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="icon-sm" variant="ghost" aria-label="More messaging actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={onGroup}><Users size={14} aria-hidden />New group</DropdownMenuItem>
                {canLead && <DropdownMenuItem onSelect={onBroadcast}><Megaphone size={14} aria-hidden />Send a broadcast</DropdownMenuItem>}
                {onClients && <DropdownMenuItem onSelect={onClients}><Building2 size={14} aria-hidden />Client access</DropdownMenuItem>}
                <DropdownMenuItem onSelect={onAlert}><ShieldAlert size={14} aria-hidden />Raise an emergency alert</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button size={mobile ? "md" : "sm"} onClick={onDirect}><Plus aria-hidden />New message</Button>
          </div>
        </div>
        <SearchField value={query} onValueChange={setQuery} placeholder="Search conversations and messages" aria-label="Search conversations and messages" />
        {onContactDuty && <Button variant="secondary" size={mobile ? "lg" : "sm"} block onClick={onContactDuty}><PhoneCall aria-hidden />Contact a supervisor or control</Button>}
        <div role="tablist" aria-label="Conversation categories" className="flex gap-1 overflow-x-auto pb-0.5">
          {counts.map((item) => (
            <button key={item.id} role="tab" aria-selected={!showArchived && category === item.id} onClick={() => { setCategory(item.id); setShowArchived(false); }}
              className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium", mobile ? "h-11" : "h-9", !showArchived && category === item.id ? "bg-tint-lavender text-tint-lavender-ink" : "text-fg-secondary hover:bg-surface-hover")}>
              {categoryChip[item.id]}{item.unread > 0 && item.id !== "all" && <span className="rounded-full bg-action px-1.5 text-xs font-semibold text-action-foreground" aria-label={`${item.unread} unread`}>{item.unread > 99 ? "99+" : item.unread}</span>}
            </button>
          ))}
          {archivedCount > 0 && <button role="tab" aria-selected={showArchived} onClick={() => setShowArchived(true)} className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium", mobile ? "h-11" : "h-9", showArchived ? "bg-tint-lavender text-tint-lavender-ink" : "text-fg-secondary hover:bg-surface-hover")}><Archive size={14} aria-hidden />Archived ({archivedCount})</button>}
        </div>
      </header>
      <ul className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
        {shown.length === 0 && <li className="p-6 text-center text-sm text-fg-muted">{channels.length ? (showArchived ? "Nothing archived." : category === "unread" ? "You are all caught up." : "No conversation matches.") : "No conversations yet. Start one with New message."}</li>}
        {needle.length >= 2 && (
          <li className="bg-surface-sunken px-3 py-1.5 text-xs font-medium text-fg-muted" aria-live="polite">
            {search.failed ? "Message search is not available right now." : search.hits === null ? "Searching messages…" : search.hits.length ? `Messages (${search.hits.length}${search.hits.length === 30 ? "+" : ""})` : "No messages match."}
          </li>
        )}
        {search.hits?.map((hit) => (
          <li key={hit.message.id}>
            <button onClick={() => onOpen(hit.channelId)} className="grid w-full gap-0.5 px-3 py-2 text-left hover:bg-surface-hover">
              <span className="flex items-center justify-between gap-2 text-xs text-fg-muted"><span className="truncate font-medium text-fg-secondary">{hit.channelName}</span><span className="shrink-0">{dayLabel(hit.message.at)}, {clock(hit.message.at)}</span></span>
              <span className="line-clamp-2 text-sm text-fg"><span className="font-medium">{hit.message.from.name}: </span>{hit.message.body}</span>
            </button>
          </li>
        ))}
        {pinned.length > 0 && <li className="bg-surface-sunken px-3 py-1 text-xs font-medium text-fg-muted">Pinned</li>}
        {pinned.map(row)}
        {pinned.length > 0 && rest.length > 0 && <li className="bg-surface-sunken px-3 py-1 text-xs font-medium text-fg-muted">{showArchived ? categoryLabel.all : categoryLabel[category]}</li>}
        {rest.map(row)}
      </ul>
      <footer className="flex items-center gap-1.5 border-t border-border px-3 py-2 text-xs text-fg-muted"><UserRound size={12} aria-hidden /> Conversations are kept as a record.</footer>
    </section>
  );
}
