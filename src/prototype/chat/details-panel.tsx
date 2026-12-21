"use client";
import * as React from "react";
import { Archive, ArchiveRestore, Bell, BellOff, FileText, Lock, Pin, PinOff, ShieldCheck, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { chatCall } from "@/services/api";
import { isMuted, muteOptions, muteUntil } from "@/domain/chat-list";
import { ChannelIcon, type PrefsChange } from "./channel-list";
import { Attachment } from "./attachment";
import { clock, dayLabel } from "./format";
import type { ChatChannel, ChatDetails } from "./types";

const notifyOptions: { id: NonNullable<ChatChannel["notify"]>; label: string }[] = [
  { id: "all", label: "Urgent messages and mentions" }, { id: "urgent", label: "Urgent messages only" }, { id: "mentions", label: "Mentions only" }, { id: "none", label: "Nothing" },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="grid gap-2 border-t border-border px-4 py-3"><h3 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">{title}</h3>{children}</section>;
}

/**
 * The contextual panel for one conversation: who can see it, shared files, pinned messages, the linked record and this person's own settings.
 * Everything comes from chat.details, which applies the same access rules as reading the conversation.
 */
export function DetailsPanel({ channel, refreshKey, onClose, onPrefs, onNotify, onRecord, className }: {
  channel: ChatChannel; refreshKey: number; onClose: () => void; onPrefs: (channel: ChatChannel, change: PrefsChange) => void; onNotify: (channel: ChatChannel, setting: NonNullable<ChatChannel["notify"]>) => void; onRecord?: () => void; className?: string;
}) {
  const [details, setDetails] = React.useState<{ id: string; data: ChatDetails } | null>(null);
  const [failed, setFailed] = React.useState<string | null>(null);
  React.useEffect(() => {
    let live = true;
    chatCall<ChatDetails>("chat.details", { channelId: channel.id }).then((data) => { if (live) { setDetails({ id: channel.id, data }); setFailed(null); } }).catch((cause) => { if (live) setFailed(cause instanceof Error ? cause.message : "Details could not be loaded."); });
    return () => { live = false; };
  }, [channel.id, refreshKey]);
  const data = details?.id === channel.id ? details.data : null;
  const muted = isMuted(channel);
  return (
    <aside aria-label="Conversation details" className={cn("flex min-h-0 flex-col overflow-y-auto bg-surface", className)}>
      <header className="flex items-start gap-3 px-4 py-4">
        <ChannelIcon channel={channel} size={28} />
        <div className="min-w-0 flex-1"><h2 className="truncate text-md font-semibold text-fg">{channel.name}</h2><p className="text-xs text-fg-muted">{data?.audience ?? " "}</p></div>
        <Button size="icon-sm" variant="ghost" aria-label="Close details" onClick={onClose}><X /></Button>
      </header>
      {failed && <p role="alert" className="px-4 pb-3 text-sm text-critical-text">{failed}</p>}
      {!data && !failed && <div className="grid gap-2 px-4 pb-4" aria-busy="true"><Skeleton className="h-8" /><Skeleton className="h-8" /><Skeleton className="h-8" /></div>}
      <Section title="Your settings">
        <div className="grid gap-2">
          <Button variant="secondary" size="sm" onClick={() => onPrefs(channel, { pinned: !channel.pinned })}>{channel.pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}{channel.pinned ? "Unpin conversation" : "Pin conversation"}</Button>
          <Button variant="secondary" size="sm" onClick={() => onPrefs(channel, { archived: !channel.archived })}>{channel.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}{channel.archived ? "Move back to inbox" : "Archive for me"}</Button>
          <label className="grid gap-1 text-sm text-fg-secondary">
            <span className="flex items-center gap-1.5">{muted ? <BellOff size={14} aria-hidden /> : <Bell size={14} aria-hidden />}Mute</span>
            <select aria-label="Mute this conversation" value={muted ? "muted" : "off"} onChange={(event) => onPrefs(channel, { mutedUntil: event.target.value === "off" ? null : event.target.value === "muted" ? channel.mutedUntil : muteUntil(event.target.value) })}
              className="h-10 rounded-md border border-border-strong bg-surface px-2 text-sm text-fg">
              <option value="off">Not muted</option>
              {muted && <option value="muted">Muted{channel.mutedUntil && !channel.mutedUntil.startsWith("2999") ? ` until ${dayLabel(channel.mutedUntil)}, ${clock(channel.mutedUntil)}` : " until you turn it on"}</option>}
              {muteOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          {channel.kind !== "client" && (
            <label className="grid gap-1 text-sm text-fg-secondary">
              <span>Push notifications</span>
              <select aria-label="Push notifications for this conversation" value={channel.notify ?? "all"} onChange={(event) => onNotify(channel, event.target.value as NonNullable<ChatChannel["notify"]>)} className="h-10 rounded-md border border-border-strong bg-surface px-2 text-sm text-fg">
                {notifyOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
              </select>
            </label>
          )}
          <p className="text-xs text-fg-muted">Emergency alerts and broadcasts always notify, whatever you choose.</p>
        </div>
      </Section>
      {data && (
        <>
          <Section title={`People (${data.memberTotal})`}>
            <ul className="grid gap-1">
              {data.members.map((member) => <li key={member.id} className="flex items-center gap-2 text-sm text-fg"><Avatar name={member.name} size={28} tint="lavender" /><span className="truncate">{member.name}</span></li>)}
            </ul>
            {data.memberTotal > data.members.length && <p className="text-xs text-fg-muted">and {data.memberTotal - data.members.length} more</p>}
          </Section>
          {data.pinned.length > 0 && (
            <Section title="Pinned messages">
              <ul className="grid gap-2">{data.pinned.map((message) => <li key={message.id} className="rounded-lg bg-surface-sunken p-2 text-sm text-fg"><span className="text-xs text-fg-muted">{message.from.name}, {dayLabel(message.at)}</span><span className="mt-0.5 line-clamp-3 block">{message.body}</span></li>)}</ul>
            </Section>
          )}
          <Section title="Shared files">
            {data.files.length === 0 ? <p className="text-sm text-fg-muted">No files shared yet.</p> : (
              <ul className="grid gap-2">{data.files.map((item) => <li key={item.messageId}><p className="flex items-center gap-1 text-xs text-fg-muted"><FileText size={12} aria-hidden />{item.from}, {dayLabel(item.at)}</p><Attachment messageId={item.messageId} file={item.file} /></li>)}</ul>
            )}
          </Section>
          <Section title="Linked records">
            {data.incidentRef ? <p className="text-sm text-fg">Incident <span className="font-medium">{data.incidentRef}</span></p> : <p className="text-sm text-fg-muted">Nothing linked. Operational cards arrive in a later release.</p>}
          </Section>
          <Section title="Record">
            <p className="flex items-center gap-1.5 text-sm text-fg-secondary"><ShieldCheck size={14} aria-hidden />Messages are kept as a record. Edits and withdrawals keep the original.</p>
            {channel.restricted && <p className="flex items-center gap-1.5 text-sm text-fg-secondary"><Lock size={14} aria-hidden />Restricted conversation.</p>}
            {onRecord && <Button variant="secondary" size="sm" onClick={onRecord}>Record, export and holds</Button>}
            {data.legalHold && <p className="text-sm text-warning-text">Legal hold applies. Nothing in this conversation can be purged.</p>}
          </Section>
        </>
      )}
    </aside>
  );
}
