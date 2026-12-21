"use client";
import * as React from "react";
import { Hash, Megaphone, MessageSquarePlus, ShieldAlert, Siren, Users, UserRound, Briefcase, Building2, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { SearchField } from "@/components/ui/search-field";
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

type Filter = "all" | "unread" | "direct" | "groups" | "channels" | "clients";
const filters: { id: Filter; label: string }[] = [{ id: "all", label: "All" }, { id: "unread", label: "Unread" }, { id: "direct", label: "Direct" }, { id: "groups", label: "Groups" }, { id: "channels", label: "Channels" }, { id: "clients", label: "Clients" }];
const kindLabel: Record<ChatChannel["kind"], string> = { direct: "Direct message", group: "Group", site: "Site channel", regional: "Regional channel", announcement: "Announcements", incident: "Incident", client: "Client" };

export function ChannelIcon({ channel, size = 20 }: { channel: Pick<ChatChannel, "kind" | "name">; size?: number }) {
  if (channel.kind === "direct") return <Avatar name={channel.name} size={size + 12} />;
  const Icon = channel.kind === "announcement" ? Megaphone : channel.kind === "incident" ? Siren : channel.kind === "group" ? Users : channel.kind === "client" ? Building2 : channel.kind === "regional" ? Briefcase : Hash;
  return <span aria-hidden className="grid shrink-0 place-items-center rounded-full bg-surface-sunken text-fg-secondary" style={{ width: size + 12, height: size + 12 }}><Icon size={size - 2} /></span>;
}

export function ChannelList({ channels, selectedId, canLead, onOpen, onDirect, onGroup, onAlert, onBroadcast, onClients, className }: {
  channels: ChatChannel[]; selectedId?: string; canLead: boolean; onOpen: (id: string) => void; onDirect: () => void; onGroup: () => void; onAlert: () => void; onBroadcast: () => void; onClients?: () => void; className?: string;
}) {
  const [query, setQuery] = React.useState("");
  const [filter, setFilter] = React.useState<Filter>("all");
  const needle = query.trim().toLowerCase();
  const search = useMessageSearch(query);
  const shown = channels
    .filter((channel) => (!needle || channel.name.toLowerCase().includes(needle)) && (filter === "all" || (filter === "unread" ? channel.unread > 0 : filter === "direct" ? channel.kind === "direct" : filter === "groups" ? channel.kind === "group" : filter === "clients" ? channel.kind === "client" : !["direct", "group", "client"].includes(channel.kind))))
    .sort((a, b) => Number(b.unread > 0) - Number(a.unread > 0) || b.lastSeq - a.lastSeq || a.name.localeCompare(b.name));
  return (
    <section aria-label="Conversations" className={cn("flex min-h-0 flex-col bg-surface", className)}>
      <header className="grid gap-2 border-b border-border p-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-fg">Messages</h2>
          <div className="flex gap-1">
            {onClients && <Button size="icon-sm" variant="ghost" aria-label="Client access" onClick={onClients}><Building2 /></Button>}
            {canLead && <Button size="icon-sm" variant="ghost" aria-label="Send a broadcast" onClick={onBroadcast}><Megaphone /></Button>}
            <Button size="icon-sm" variant="critical-outline" aria-label="Raise an emergency alert" onClick={onAlert}><ShieldAlert /></Button>
            <Button size="icon-sm" variant="ghost" aria-label="New group" onClick={onGroup}><Users /></Button>
            <Button size="icon-sm" variant="subtle" aria-label="New message" onClick={onDirect}><MessageSquarePlus /></Button>
          </div>
        </div>
        <SearchField value={query} onValueChange={setQuery} placeholder="Search conversations and messages" aria-label="Search conversations and messages" />
        <div role="tablist" aria-label="Filter conversations" className="flex gap-1 overflow-x-auto pb-0.5">
          {filters.filter((item) => item.id !== "clients" || channels.some((channel) => channel.kind === "client")).map((item) => (
            <button key={item.id} role="tab" aria-selected={filter === item.id} onClick={() => setFilter(item.id)}
              className={cn("h-9 shrink-0 rounded-full px-3 text-sm font-medium", filter === item.id ? "bg-primary-subtle text-primary-subtle-foreground" : "text-fg-secondary hover:bg-surface-hover")}>{item.label}</button>
          ))}
        </div>
      </header>
      <ul className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
        {shown.length === 0 && <li className="p-6 text-center text-sm text-fg-muted">{channels.length ? "No conversation matches." : "No conversations yet. Start one with the pencil button."}</li>}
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
        {shown.map((channel) => (
          <li key={channel.id}>
            <button onClick={() => onOpen(channel.id)} aria-current={selectedId === channel.id ? "true" : undefined}
              className={cn("flex min-h-16 w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-hover", selectedId === channel.id && "bg-primary-subtle/40")}>
              <ChannelIcon channel={channel} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className={cn("truncate text-sm text-fg", channel.unread ? "font-semibold" : "font-medium")}>{channel.name}</span>
                  {channel.restricted && <Lock aria-label="Restricted" size={12} className="shrink-0 text-fg-muted" />}
                  {channel.legalHold && <span className="shrink-0 rounded bg-warning-subtle px-1 text-xs text-warning-text">Hold</span>}
                </span>
                <span className="block truncate text-xs text-fg-muted">{kindLabel[channel.kind]}{channel.kind === "incident" && channel.incidentRef ? ` · ${channel.incidentRef}` : ""}</span>
              </span>
              {channel.unread > 0 && <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-tint-blush px-1.5 text-xs font-semibold text-black ring-1 ring-black/10" aria-label={`${channel.unread} unread`}>{channel.unread > 99 ? "99+" : channel.unread}</span>}
            </button>
          </li>
        ))}
      </ul>
      <footer className="flex items-center gap-1.5 border-t border-border px-3 py-2 text-xs text-fg-muted"><UserRound size={12} aria-hidden /> Conversations are kept as a record.</footer>
    </section>
  );
}
