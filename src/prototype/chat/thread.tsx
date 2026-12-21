"use client";
import * as React from "react";
import { ArrowLeft, Bell, BellOff, Check, Clock, CornerUpLeft, Megaphone, MoreHorizontal, Pencil, Pin, PinOff, RefreshCcw, ShieldAlert, SmilePlus, Trash2, TriangleAlert, Eye, EyeOff, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Attachment } from "./attachment";
import { ChannelIcon } from "./channel-list";
import { clock, dayKey, dayLabel } from "./format";
import type { ChatChannel, ChatMessage, Pending } from "./types";

const quick = ["👍", "✅", "👀", "🙏", "❗"];

type Row = { kind: "day"; key: string; label: string } | { kind: "message"; message: ChatMessage; grouped: boolean } | { kind: "pending"; item: Pending };

function rowsOf(messages: ChatMessage[], pending: Pending[]): Row[] {
  const rows: Row[] = [];
  let day = "", previous: ChatMessage | null = null;
  for (const message of messages) {
    const key = dayKey(message.at);
    if (key !== day) { rows.push({ kind: "day", key, label: dayLabel(message.at) }); day = key; previous = null; }
    const grouped = Boolean(previous && previous.from.name === message.from.name && previous.kind === "message" && message.kind === "message" && !message.file && !previous.file && new Date(message.at).getTime() - new Date(previous.at).getTime() < 5 * 60_000);
    rows.push({ kind: "message", message, grouped }); previous = message;
  }
  for (const item of pending) rows.push({ kind: "pending", item });
  return rows;
}

const notifyOptions: { id: NonNullable<ChatChannel["notify"]>; label: string }[] = [
  { id: "all", label: "Urgent messages and mentions" }, { id: "urgent", label: "Urgent messages only" }, { id: "mentions", label: "Mentions only" }, { id: "none", label: "Nothing" },
];

/** Push alerts for this conversation. Emergency alerts, critical messages and broadcasts always get through, whatever is chosen here. */
function NotifyMenu({ channel, onChoose }: { channel: ChatChannel; onChoose: (setting: NonNullable<ChatChannel["notify"]>) => void }) {
  const current = channel.notify ?? "all";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button size="icon-sm" variant="ghost" aria-label={`Notifications for this conversation: ${notifyOptions.find((item) => item.id === current)?.label}`}>{current === "none" ? <BellOff /> : <Bell />}</Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {notifyOptions.map((item) => <DropdownMenuItem key={item.id} onSelect={() => onChoose(item.id)}>{item.id === current && <Check size={14} aria-hidden />}{item.label}</DropdownMenuItem>)}
        <p className="px-2 py-1.5 text-xs text-fg-muted">Emergency alerts and broadcasts always notify.</p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Thread({ channel, messages, pending, hasMore, canLead, isClientSide = false, onBack, onOlder, onReply, onEdit, onAct, onRetry, onDiscard, onDetails }: {
  channel: ChatChannel; messages: ChatMessage[]; pending: Pending[]; hasMore: boolean; canLead: boolean; isClientSide?: boolean; onBack?: () => void; onOlder: () => void;
  onReply: (message: ChatMessage) => void; onEdit: (message: ChatMessage) => void; onAct: (action: string, input: Record<string, unknown>) => void; onRetry: (id: string) => void; onDiscard: (id: string) => void; onDetails?: () => void;
}) {
  const end = React.useRef<HTMLDivElement>(null);
  const scroller = React.useRef<HTMLDivElement>(null);
  const stuck = React.useRef(true);
  const rows = React.useMemo(() => rowsOf(messages, pending), [messages, pending]);
  const byId = React.useMemo(() => new Map(messages.map((message) => [message.id, message])), [messages]);
  const pinned = messages.filter((message) => message.pinned && !message.withdrawn);
  React.useEffect(() => { stuck.current = true; }, [channel.id]);
  React.useEffect(() => { if (stuck.current) end.current?.scrollIntoView({ block: "end" }); }, [rows.length, channel.id]);
  return (
    <section aria-label={channel.name} className="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas">
      <header className="flex items-center gap-2 border-b border-border bg-surface px-3 py-2">
        {onBack && <Button size="icon-sm" variant="ghost" aria-label="Back to conversations" onClick={onBack}><ArrowLeft /></Button>}
        <ChannelIcon channel={channel} />
        <div className="min-w-0 flex-1"><h2 className="truncate text-md font-semibold text-fg">{channel.name}</h2><p className="truncate text-xs text-fg-muted">{channel.kind === "client" ? "Shared with the client" : channel.kind === "incident" ? `Incident ${channel.incidentRef ?? ""}` : channel.restricted ? "Restricted to supervisors and control" : "Team conversation"}</p></div>
        {channel.kind !== "client" && <NotifyMenu channel={channel} onChoose={(setting) => onAct("chat.notify", { channelId: channel.id, setting })} />}
        {onDetails && <Button size="icon-sm" variant="ghost" aria-label="Conversation details" onClick={onDetails}><MoreHorizontal /></Button>}
      </header>
      {pinned.length > 0 && (
        <div className="flex items-center gap-2 border-b border-border bg-warning-subtle/40 px-3 py-1.5 text-sm text-fg"><Pin size={14} aria-hidden className="shrink-0" /><span className="truncate">{pinned.at(-1)?.body}</span><span className="shrink-0 text-xs text-fg-muted">{pinned.length > 1 ? `+${pinned.length - 1} more` : "Pinned"}</span></div>
      )}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-3 py-3" onScroll={(event) => { const node = event.currentTarget; stuck.current = node.scrollHeight - node.scrollTop - node.clientHeight < 80; }} role="log" aria-live="polite" aria-label="Messages">
        {hasMore && <div className="mb-3 text-center"><Button size="sm" variant="secondary" onClick={onOlder}>Load earlier messages</Button></div>}
        {rows.length === 0 && <p className="py-16 text-center text-sm text-fg-muted">No messages yet. Say hello.</p>}
        <ul className="grid gap-1">
          {rows.map((row) => {
            if (row.kind === "day") return <li key={row.key} className="my-2 text-center text-xs font-medium text-fg-muted">{row.label}</li>;
            if (row.kind === "pending") return <PendingRow key={row.item.clientMsgId} item={row.item} onRetry={onRetry} onDiscard={onDiscard} />;
            return <MessageRow key={row.message.id} message={row.message} grouped={row.grouped} quoted={row.message.replyTo ? byId.get(row.message.replyTo) : undefined} canLead={canLead} isClientSide={isClientSide} channelKind={channel.kind} onReply={onReply} onEdit={onEdit} onAct={onAct} />;
          })}
        </ul>
        <div ref={end} />
      </div>
    </section>
  );
}

function PendingRow({ item, onRetry, onDiscard }: { item: Pending; onRetry: (id: string) => void; onDiscard: (id: string) => void }) {
  const failed = item.state === "failed";
  return (
    <li className="flex justify-end">
      <div className={cn("max-w-[85%] rounded-[22px] rounded-br-md px-4 py-2.5 text-sm", failed ? "border border-critical/40 bg-critical-subtle text-fg" : "bg-tint-blush text-black")}>
        <p className="whitespace-pre-wrap break-words">{item.body}</p>
        <p className="mt-1 flex items-center justify-end gap-1.5 text-xs opacity-80">
          {failed ? <><TriangleAlert size={12} aria-hidden /> {item.error ?? "Not sent"} <button className="font-semibold underline" onClick={() => onRetry(item.clientMsgId)}><RefreshCcw size={12} className="mr-0.5 inline" aria-hidden />Retry</button><button className="underline" onClick={() => onDiscard(item.clientMsgId)}>Discard</button></> : <><Clock size={12} aria-hidden /> Sending…</>}
        </p>
      </div>
    </li>
  );
}

function MessageRow({ message, grouped, quoted, canLead, isClientSide, channelKind, onReply, onEdit, onAct }: {
  message: ChatMessage; grouped: boolean; quoted?: ChatMessage; canLead: boolean; isClientSide: boolean; channelKind: string;
  onReply: (message: ChatMessage) => void; onEdit: (message: ChatMessage) => void; onAct: (action: string, input: Record<string, unknown>) => void;
}) {
  const [picker, setPicker] = React.useState(false);
  const mine = message.mine;
  const alert = message.kind === "alert", broadcast = message.kind === "broadcast", status = message.kind === "status";
  if (message.kind === "system") return <li className="my-1 text-center text-xs text-fg-muted">{message.body}</li>;
  const tone = alert ? "border-critical bg-critical-subtle" : broadcast ? "border-primary/40 bg-primary-subtle" : message.priority === "urgent" ? "border-warning/50 bg-warning-subtle" : mine ? "border-transparent bg-tint-blush text-black" : "border-border bg-surface-raised";
  const showSender = !mine && !grouped;
  return (
    <li className={cn("group flex gap-2", mine ? "justify-end" : "justify-start", grouped && "mt-0")}>
      {!mine && (showSender ? <Avatar name={message.from.name} size={32} className="mt-1" /> : <span className="w-8 shrink-0" />)}
      <div className={cn("flex max-w-[85%] flex-col", mine && "items-end")}>
        {showSender && <span className="mb-0.5 px-1 text-xs font-medium text-fg-secondary">{message.from.name}{message.from.kind === "client" && !isClientSide ? " · client" : ""}</span>}
        <div className={cn("relative rounded-2xl border px-3 py-2 text-sm", tone, mine ? "rounded-br-sm" : "rounded-bl-sm")}>
          {(alert || broadcast) && <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide">{alert ? <ShieldAlert size={14} aria-hidden /> : <Megaphone size={14} aria-hidden />}{alert ? "Emergency alert" : "Broadcast"}</p>}
          {status && <p className="mb-1 text-xs font-semibold uppercase tracking-wide opacity-80">Status update</p>}
          {quoted && <p className="mb-1.5 truncate rounded border-l-2 border-current/40 bg-black/5 px-2 py-1 text-xs opacity-80">{quoted.from.name}: {quoted.withdrawn ? "Message withdrawn" : quoted.body ?? "Shared a file"}</p>}
          {message.withdrawn ? <p className="italic opacity-70">This message was withdrawn.</p> : <>
            {message.body && !(message.file && message.body === "Shared a file") && <p className="whitespace-pre-wrap break-words">{message.body}</p>}
            {message.file ? <Attachment messageId={message.id} file={message.file} /> : null}
          </>}
          <p className={cn("mt-1 flex items-center justify-end gap-1.5 text-xs", mine && !alert && !broadcast && message.priority !== "urgent" ? "text-primary-foreground/80" : "text-fg-muted")}>
            {message.pinned && <Pin size={11} aria-label="Pinned" />}
            {!isClientSide && channelKind === "client" && message.from.kind !== "client" && (message.shared ? <span className="inline-flex items-center gap-0.5"><Eye size={11} aria-hidden /> Client sees</span> : <span className="inline-flex items-center gap-0.5"><EyeOff size={11} aria-hidden /> Team only</span>)}
            {message.edited && <span>edited</span>}
            <span>{clock(message.at)}</span>{mine && <Check size={12} aria-label="Sent" />}
          </p>
        </div>
        {message.reactions.length > 0 && (
          <div className="mt-0.5 flex flex-wrap gap-1">
            {message.reactions.map((reaction) => (
              <button key={reaction.emoji} onClick={() => onAct("chat.react", { messageId: message.id, emoji: reaction.emoji, on: !reaction.mine })} aria-pressed={reaction.mine} aria-label={`${reaction.emoji} ${reaction.by.length}`}
                className={cn("h-7 rounded-full border px-2 text-xs", reaction.mine ? "border-primary bg-primary-subtle" : "border-border bg-surface")}>{reaction.emoji} {reaction.by.length}</button>
            ))}
          </div>
        )}
        {picker && <div className="mt-1 flex gap-1 rounded-full border border-border bg-surface p-1 shadow-overlay">{quick.map((emoji) => <button key={emoji} className="grid size-9 place-items-center rounded-full text-lg hover:bg-surface-hover" aria-label={`React ${emoji}`} onClick={() => { setPicker(false); onAct("chat.react", { messageId: message.id, emoji, on: !message.reactions.find((reaction) => reaction.emoji === emoji)?.mine }); }}>{emoji}</button>)}</div>}
      </div>
      {!message.withdrawn && (
        <div className="flex items-start gap-0.5 self-center opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          {!isClientSide && <Button size="icon-sm" variant="ghost" aria-label="React" onClick={() => setPicker((value) => !value)}><SmilePlus /></Button>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button size="icon-sm" variant="ghost" aria-label="Message actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align={mine ? "end" : "start"}>
              <DropdownMenuItem onSelect={() => onReply(message)}><CornerUpLeft /> Reply</DropdownMenuItem>
              {!isClientSide && mine && message.kind === "message" && !message.file && <DropdownMenuItem onSelect={() => onEdit(message)}><Pencil /> Edit</DropdownMenuItem>}
              {!isClientSide && mine && message.kind !== "alert" && <DropdownMenuItem onSelect={() => onAct("chat.withdraw", { messageId: message.id })}><Trash2 /> Withdraw</DropdownMenuItem>}
              {!isClientSide && canLead && <DropdownMenuItem onSelect={() => onAct("chat.pin", { messageId: message.id, on: !message.pinned })}>{message.pinned ? <PinOff /> : <Pin />} {message.pinned ? "Unpin" : "Pin"}</DropdownMenuItem>}
              {!isClientSide && canLead && channelKind === "client" && message.from.kind !== "client" && <DropdownMenuItem onSelect={() => onAct("chat.share", { messageId: message.id, on: !message.shared })}><Users /> {message.shared ? "Hide from client" : "Show to client"}</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </li>
  );
}
