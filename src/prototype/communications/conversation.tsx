"use client";
import { isSender, sameSender } from "@/domain/sender";
import * as React from "react";
import { ArrowDown, ArrowLeft, ArrowUpRight, Building2, ChevronDown, ChevronUp, FileText, Hash, Lock, Megaphone, Pin, Radio, Search, ShieldAlert, User, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Ref } from "@/components/ui/ref";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isEditable, shownText, type Thread, type ThreadMessage } from "@/domain/message-thread";
import { escalationState } from "@/domain/escalation";
import { useVardren, D } from "../store";
import { makeEvent } from "./compose";
import { Composer, type ComposerHandle } from "./composer";
import { MessageRow, type RowActions } from "./message-row";
import { DetailsPanel } from "./details-panel";
import { expectedNames, usePeople } from "./people";
import { useNow } from "./use-escalations";
import { FilePreviewDialog, hasFile } from "./file-preview";
import type { Channel } from "@/services/mock/data/ops";

type Attached = ThreadMessage & { file: NonNullable<ThreadMessage["file"]> };
const LONDON = "Europe/London";
export const kindIcon = { direct: User, group: Users, site: Building2, regional: Radio, announcement: Megaphone } as const;
export const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { timeZone: LONDON });
function dayLabel(iso: string) {
  const key = dayKey(iso), now = new Date();
  if (key === dayKey(now.toISOString())) return "Today";
  if (key === dayKey(new Date(now.getTime() - 86_400_000).toISOString())) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: LONDON });
}

export function Conversation({ channel, thread, backButton, className, onBack, details, onToggleDetails, onPreview, previewId, onAlert }: {
  channel: Channel; thread: Thread; backButton: boolean; className?: string; onBack: () => void; details: boolean; onToggleDetails: () => void; onPreview: (id: string | null) => void; previewId: string | null; onAlert: () => void;
}) {
  const s = useVardren();
  const scroller = React.useRef<HTMLDivElement>(null);
  const composer = React.useRef<ComposerHandle>(null);
  const stick = React.useRef(true);
  const [dragging, setDragging] = React.useState(false);
  const [replyId, setReplyId] = React.useState<string | null>(null);
  const [editId, setEditId] = React.useState<string | null>(null);
  const [withdrawId, setWithdrawId] = React.useState<string | null>(null);
  const [flash, setFlash] = React.useState<string | null>(null);
  const [tab, setTab] = React.useState<"chat" | "files" | "pinned">("chat");
  const [searching, setSearching] = React.useState(false);
  const [term, setTerm] = React.useState("");
  const [hit, setHit] = React.useState(0);
  const [pinAt, setPinAt] = React.useState(0);
  const [away, setAway] = React.useState(0);
  const [scrolledUp, setScrolledUp] = React.useState(false);
  const canSupervise = s.can("ops.supervise") || s.can("command");
  const blocked = channel.kind === "announcement" && !canSupervise;
  const canPin = canSupervise || channel.kind === "direct" || channel.kind === "group";
  const isPrivate = channel.kind === "direct" || (channel.kind === "group" && Boolean(channel.participantIds));
  const canShare = canSupervise && !isPrivate;
  const now = useNow();
  const people = usePeople();
  const expected = React.useMemo(() => expectedNames(channel, people, D.me), [channel, people]);
  const { items, byId, pins } = thread;
  const files = React.useMemo(() => items.filter((item): item is Attached => hasFile(item) && !item.withdrawn), [items]);
  const senders = React.useMemo(() => [...new Set(items.map((item) => item.from))], [items]);
  const lastId = items.at(-1)?.id;
  const replyTo = replyId ? byId.get(replyId) ?? null : null;
  const editing = editId ? byId.get(editId) ?? null : null;
  const Icon = channel.incident ? Hash : kindIcon[channel.kind];

  // The "new messages" divider sits above the first message that was unread when the chat was opened.
  const [firstUnread] = React.useState(() => {
    if (!channel.unread) return null;
    const theirs = items.filter((item) => !isSender(item, D.me));
    return theirs.at(-channel.unread)?.id ?? null;
  });

  const needle = term.trim().toLowerCase();
  const matches = React.useMemo(() => (needle ? items.filter((item) => !item.withdrawn && (shownText(item).toLowerCase().includes(needle) || item.file?.name.toLowerCase().includes(needle) || item.from.toLowerCase().includes(needle))).map((item) => item.id) : []), [items, needle]);

  const jump = React.useCallback((id: string) => {
    const node = document.getElementById("msg-" + id);
    if (!node) { setSearching(false); setTerm(""); requestAnimationFrame(() => document.getElementById("msg-" + id)?.scrollIntoView({ block: "center", behavior: "smooth" })); }
    else node.scrollIntoView({ block: "center", behavior: "smooth" });
    stick.current = false;
    setFlash(id);
    window.setTimeout(() => setFlash((current) => (current === id ? null : current)), 1600);
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- keeps the scroll position and search highlight in step with the message list
  React.useEffect(() => { if (matches.length) jump(matches[Math.min(hit, matches.length - 1)]); }, [matches.join("|"), hit]); // eslint-disable-line react-hooks/exhaustive-deps

  const toBottom = React.useCallback((smooth = false) => { const node = scroller.current; if (node) node.scrollTo({ top: node.scrollHeight, behavior: smooth ? "smooth" : "auto" }); stick.current = true; setAway(0); setScrolledUp(false); }, []);
  const seenId = React.useRef(lastId);
  React.useEffect(() => {
    const newest = items.at(-1);
    if (!newest || newest.id === seenId.current) return;
    seenId.current = newest.id;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- keeps the scroll position and search highlight in step with the message list
    if (stick.current || isSender(newest, D.me)) toBottom(); else if (!isSender(newest, D.me)) setAway((count) => count + 1);
  }, [lastId, items, toBottom]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- keeps the scroll position and search highlight in step with the message list
  React.useEffect(() => { toBottom(); }, [channel.id, toBottom]);
  const onScroll = () => { const node = scroller.current; if (!node) return; const near = node.scrollHeight - node.scrollTop - node.clientHeight < 120; stick.current = near; setScrolledUp(!near); if (near) setAway(0); };

  const send = (message: ReturnType<typeof makeEvent>) => s.setMessages((all) => [...all, message]);
  const actions: RowActions = {
    onReply: (message) => { setEditId(null); setReplyId(message.id); },
    onReact: (message, emoji) => { const own = message.reactions.find((reaction) => reaction.emoji === emoji)?.by.includes(D.me.name); send(makeEvent({ channel: channel.id, kind: "reaction", targetId: message.id, emoji, op: own ? "remove" : "add" })); },
    onEdit: (message) => { setReplyId(null); setEditId(message.id); },
    onWithdraw: (message) => setWithdrawId(message.id),
    onShare: (message) => send(makeEvent({ channel: channel.id, kind: "share", targetId: message.id, op: message.shared ? "remove" : "add" })),
    onPin: (message) => send(makeEvent({ channel: channel.id, kind: "pin", targetId: message.id, op: message.pinned ? "remove" : "add" })),
    onAck: (message) => s.setMessages((all) => all.map((item) => (item.id === message.id && item.ack && !item.ack.by.includes(D.me.id) ? { ...item, ack: { required: true, by: [...item.ack.by, D.me.id], at: { ...(item.ack.at ?? {}), [D.me.id]: new Date().toISOString() } } } : item))),
    onJump: jump,
    onPreview: onPreview,
    onOpenIncident: () => { if (s.surface === "mobile") s.nav.push("incidents"); else s.setPortalSection("Incidents"); },
  };
  const editLast = () => { const mine = [...items].reverse().find((item) => isSender(item, D.me) && isEditable(item) && !item.withdrawn); if (mine) { setReplyId(null); setEditId(mine.id); } };
  const withdrawing = withdrawId ? byId.get(withdrawId) : undefined;

  const rows: React.ReactNode[] = [];
  let previous: ThreadMessage | undefined;
  for (const message of items) {
    const newDay = !previous || dayKey(previous.at) !== dayKey(message.at);
    const grouped = !newDay && (previous !== undefined && sameSender(previous, message)) && message.id !== firstUnread && new Date(message.at).getTime() - new Date(previous.at).getTime() < 5 * 60_000;
    if (newDay) rows.push(<div key={"day-" + message.id} className="my-4 flex items-center gap-3 text-xs font-semibold text-fg-secondary"><span className="h-px flex-1 bg-border" />{dayLabel(message.at)}<span className="h-px flex-1 bg-border" /></div>);
    if (message.id === firstUnread) rows.push(<div key={"new-" + message.id} className="my-3 flex items-center gap-3 text-2xs font-semibold uppercase tracking-wide text-primary"><span className="h-px flex-1 bg-primary/40" />New messages<span className="h-px flex-1 bg-primary/40" /></div>);
    rows.push(<MessageRow key={message.id} message={message} grouped={grouped} quoted={message.replyTo ? byId.get(message.replyTo) : undefined} mentionNames={senders} canPin={canPin} canShare={canShare} canSeeOriginal={canSupervise} escalation={escalationState(message, now, expected)} search={needle} flash={flash === message.id} actions={actions} />);
    previous = message;
  }

  const pin = pins.length ? pins[pinAt % pins.length] : undefined;
  const subtitle = channel.incident ? <>Incident channel · <Ref>{channel.incident}</Ref></> : channel.kind === "announcement" ? "Announcements · acknowledgement may be required" : channel.kind === "direct" ? "Direct message" : channel.kind === "group" ? "Group" : channel.kind === "site" ? "Site channel" : "Regional channel";

  return (
    <section className={cn("flex min-h-0 min-w-0 flex-1 flex-col", className)}
      onDragOver={(event) => { if (!blocked && event.dataTransfer.types.includes("Files")) { event.preventDefault(); setDragging(true); } }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }}
      onDrop={(event) => { event.preventDefault(); setDragging(false); composer.current?.pick(event.dataTransfer.files[0]); }}>
      <header className="flex items-center gap-2 border-b border-border bg-surface px-3 py-2.5">
        {backButton && <Button size="icon-sm" variant="ghost" className={className ? "md:hidden" : undefined} aria-label="Back to conversations" onClick={onBack}><ArrowLeft /></Button>}
        {channel.kind === "direct" ? <Avatar name={channel.name} size={36} /> : <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-sunken text-fg-secondary"><Icon className="size-5" /></span>}
        <div className="min-w-0 flex-1"><h2 className="truncate text-sm font-semibold">{channel.name}</h2><p className="flex items-center gap-1.5 truncate text-xs text-fg-muted">{channel.restricted && <Lock className="size-3" />}{subtitle}</p></div>
        {channel.incident && <Button size="sm" variant="secondary" className="hidden sm:inline-flex" onClick={actions.onOpenIncident}><ArrowUpRight /> Incident</Button>}
        <Button size="icon-sm" variant={searching ? "secondary" : "ghost"} aria-label="Search in conversation" aria-pressed={searching} onClick={() => { setSearching((value) => !value); setTerm(""); setHit(0); }}><Search /></Button>
        <Button size="icon-sm" variant="ghost" aria-label="Send emergency alert" title="Send emergency alert" className="text-critical hover:bg-critical-subtle" onClick={onAlert}><ShieldAlert /></Button>
        <Button size="sm" variant={details ? "secondary" : "ghost"} aria-pressed={details} onClick={onToggleDetails}><FileText /><span className="hidden sm:inline">Details</span></Button>
      </header>

      <div role="tablist" aria-label="Conversation views" className="flex gap-1 overflow-x-auto border-b border-border bg-surface px-3">
        {([["chat", "Chat", 0], ["files", "Files", files.length], ["pinned", "Pinned", pins.length]] as const).map(([id, label, count]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); if (id === "chat") requestAnimationFrame(() => toBottom()); }}
            className={cn("-mb-px min-h-11 border-b-2 px-3 py-2 text-sm font-medium sm:min-h-0", tab === id ? "border-primary text-primary" : "border-transparent text-fg-secondary hover:text-fg")}>
            {label}{count > 0 && id !== "chat" && <span className="ml-1.5 rounded-full bg-surface-sunken px-1.5 py-0.5 text-2xs text-fg-muted">{count}</span>}
          </button>
        ))}
      </div>

      {tab === "files" && (
        <div className="min-h-0 flex-1 overflow-y-auto bg-surface-sunken p-4">
          {files.length === 0 ? <p className="py-10 text-center text-sm text-fg-muted">No files shared in this conversation yet.</p> : (
            <ul className="mx-auto grid max-w-3xl gap-2">{[...files].reverse().map((file) => (
              <li key={file.id}><button type="button" onClick={() => onPreview(file.id)} className="flex w-full items-center gap-3 rounded-md bg-surface p-3 text-left ring-1 ring-border hover:bg-surface-hover">
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary-subtle text-primary-subtle-foreground"><FileText className="size-5" /></span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{file.file.name}</span><span className="text-xs text-fg-muted">{isSender(file, D.me) ? "You" : file.from} · {dayLabel(file.at)}</span></span>
              </button></li>))}</ul>)}
        </div>
      )}
      {tab === "pinned" && (
        <div className="min-h-0 flex-1 overflow-y-auto bg-surface-sunken p-4">
          {pins.length === 0 ? <p className="py-10 text-center text-sm text-fg-muted">Nothing pinned yet. Supervisors can pin important messages from the message menu.</p> : (
            <ul className="mx-auto grid max-w-3xl gap-2">{pins.map((pinned) => (
              <li key={pinned.id}><button type="button" onClick={() => { setTab("chat"); window.setTimeout(() => jump(pinned.id), 60); }} className="flex w-full items-start gap-3 rounded-md bg-surface p-3 text-left ring-1 ring-border hover:bg-surface-hover">
                <Pin className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-fg-secondary">{isSender(pinned, D.me) ? "You" : pinned.from} · {dayLabel(pinned.at)}</span><span className="line-clamp-3 text-sm">{pinned.file ? pinned.file.name : shownText(pinned)}</span></span>
              </button></li>))}</ul>)}
        </div>
      )}

      {searching && tab === "chat" && (
        <div className="flex items-center gap-2 border-b border-border bg-surface px-3 py-2">
          <Search className="size-4 text-fg-muted" />
          <input autoFocus value={term} onChange={(event) => { setTerm(event.target.value); setHit(0); }} placeholder="Search this conversation" aria-label="Search this conversation"
            onKeyDown={(event) => { if (event.key === "Escape") { setSearching(false); setTerm(""); } else if (event.key === "Enter" && matches.length) { event.preventDefault(); setHit((value) => (event.shiftKey ? value + matches.length - 1 : value + 1) % matches.length); } }}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
          <span className="text-xs text-fg-muted" aria-live="polite">{needle ? (matches.length ? `${Math.min(hit, matches.length - 1) + 1} of ${matches.length}` : "No matches") : ""}</span>
          <Button size="icon-sm" variant="ghost" aria-label="Previous match" disabled={!matches.length} onClick={() => setHit((value) => (value + matches.length - 1) % matches.length)}><ChevronUp /></Button>
          <Button size="icon-sm" variant="ghost" aria-label="Next match" disabled={!matches.length} onClick={() => setHit((value) => (value + 1) % matches.length)}><ChevronDown /></Button>
          <Button size="icon-sm" variant="ghost" aria-label="Close search" onClick={() => { setSearching(false); setTerm(""); }}><X /></Button>
        </div>
      )}

      {pin && tab === "chat" && (
        <div className="flex items-center gap-2 border-b border-border bg-primary-subtle px-3 py-1.5 text-sm">
          <Pin className="size-4 shrink-0 text-primary" />
          <button type="button" onClick={() => jump(pin.id)} className="min-w-0 flex-1 truncate text-left"><span className="font-semibold">{isSender(pin, D.me) ? "You" : pin.from}: </span>{pin.file ? pin.file.name : shownText(pin)}</button>
          {pins.length > 1 && <button type="button" onClick={() => setPinAt((value) => value + 1)} className="shrink-0 text-xs font-medium text-primary">{(pinAt % pins.length) + 1} of {pins.length}</button>}
        </div>
      )}

      <div className={cn("relative flex min-h-0 flex-1", tab !== "chat" && "hidden")}>
        <div className="relative flex min-w-0 flex-1 flex-col">
          <div ref={scroller} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto bg-surface-sunken px-3 pb-3 pt-2 sm:px-6" role="log" aria-live="polite" aria-label={`Messages in ${channel.name}`}>
            {items.length === 0 ? <div className="grid h-full place-items-center text-center text-sm text-fg-muted"><p>No messages yet.<br />Say hello to start the conversation.</p></div> : rows}
          </div>
          {away > 0 || scrolledUp ? (
            <button type="button" onClick={() => toBottom(true)} className="absolute bottom-28 right-4 z-20 inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-2 text-xs font-semibold text-primary shadow-overlay ring-1 ring-border" aria-label={away ? `${away} new messages. Jump to latest` : "Jump to latest"}>
              <ArrowDown className="size-4" />{away ? `${away} new` : "Latest"}
            </button>
          ) : null}
          {dragging && <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center border-2 border-dashed border-primary bg-primary/10 text-sm font-semibold text-primary">Drop a file to share it</div>}
          <Composer key={channel.id} handle={composer} channel={channel} blocked={blocked} canShare={canShare} replyTo={replyTo} editing={editing} senders={senders}
            onClearTarget={() => { setReplyId(null); setEditId(null); }} onSent={() => toBottom(true)} onEditLast={editLast} />
        </div>
        {details && <DetailsPanel channel={channel} thread={thread} canSupervise={canSupervise} isPrivate={isPrivate} files={files} onClose={onToggleDetails} onPreview={onPreview} onJump={(id) => { jump(id); }} />}
      </div>

      <FilePreviewDialog files={files} openId={previewId && files.some((item) => item.id === previewId) ? previewId : null} onClose={() => onPreview(null)} onChange={onPreview} />
      <Dialog open={Boolean(withdrawing)} onOpenChange={(open) => { if (!open) setWithdrawId(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Withdraw this message?</DialogTitle><DialogDescription>Everyone will see that you withdrew it. Because messages are kept as a record, supervisors can still view the original wording.</DialogDescription></DialogHeader>
          {withdrawing && <p className="line-clamp-3 rounded-md bg-surface-sunken p-2.5 text-sm text-fg-secondary">{shownText(withdrawing)}</p>}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setWithdrawId(null)}>Keep message</Button><Button variant="critical" onClick={() => { if (withdrawing) send(makeEvent({ channel: channel.id, kind: "withdraw", targetId: withdrawing.id })); setWithdrawId(null); }}>Withdraw</Button></div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
