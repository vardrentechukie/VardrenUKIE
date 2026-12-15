"use client";
import * as React from "react";
import { AtSign, Megaphone, Paperclip, SendHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { chatUpload } from "@/services/api";
import { MentionDialog } from "./dialogs";
import type { ChatChannel, ChatMessage, Person, Pending } from "./types";

const drafts = (channelId: string) => "vardren.chat.draft." + channelId;
const readDraft = (channelId: string) => { try { return localStorage.getItem(drafts(channelId)) ?? ""; } catch { return ""; } };
const writeDraft = (channelId: string, text: string) => { try { if (text) localStorage.setItem(drafts(channelId), text); else localStorage.removeItem(drafts(channelId)); } catch { /* storage unavailable */ } };

export function Composer({ channel, replyTo, editing, identity, people, canLead, clientVisible, onCancel, onSend, onEdit, onUploaded }: {
  channel: ChatChannel; replyTo: ChatMessage | null; editing: ChatMessage | null; identity: string; people: Person[]; canLead: boolean; clientVisible: boolean;
  onCancel: () => void; onSend: (draft: Omit<Pending, "clientMsgId" | "at" | "state">) => void; onEdit: (message: ChatMessage, body: string) => Promise<void>; onUploaded: () => void;
}) {
  const [text, setText] = React.useState("");
  const [mentions, setMentions] = React.useState<Person[]>([]);
  const [priority, setPriority] = React.useState<"normal" | "urgent">("normal");
  const [shareToClient, setShareToClient] = React.useState(false);
  const [pickMentions, setPickMentions] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const input = React.useRef<HTMLTextAreaElement>(null);
  const files = React.useRef<HTMLInputElement>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- switching channel or edit target restores that conversation's draft
  React.useEffect(() => { setText(editing?.body ?? readDraft(channel.id)); setMentions([]); setShareToClient(false); setPriority("normal"); }, [channel.id, editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (!editing) writeDraft(channel.id, text); }, [text, channel.id, editing]);
  React.useEffect(() => { if (replyTo || editing) input.current?.focus(); }, [replyTo, editing]);
  React.useEffect(() => { const node = input.current; if (node) { node.style.height = "auto"; node.style.height = Math.min(node.scrollHeight, 160) + "px"; } }, [text]);
  if (!channel.canPost) return <p className="border-t border-border bg-surface px-4 py-3 text-center text-sm text-fg-muted">Only supervisors and control can post here.</p>;
  const trimmed = text.trim();
  const submit = async () => {
    if (!trimmed) return;
    if (editing) { await onEdit(editing, trimmed); setText(""); return; }
    const used = mentions.filter((person) => trimmed.includes("@" + person.name));
    onSend({ channelId: channel.id, body: trimmed, kind: "message", priority, replyTo: replyTo?.id, mentions: used.map((person) => person.id), visibility: shareToClient ? "shared" : "internal" });
    setText(""); setMentions([]); setPriority("normal"); onCancel();
    writeDraft(channel.id, "");
  };
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try { await chatUpload(file, { channelId: channel.id, requestId: crypto.randomUUID(), visibility: shareToClient ? "shared" : "internal" }, identity); onUploaded(); }
    catch (cause) { toast({ tone: "critical", title: "File not sent", description: cause instanceof Error ? cause.message : "Try again." }); }
    finally { setUploading(false); if (files.current) files.current.value = ""; }
  };
  return (
    <div className="border-t border-border bg-surface p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      {(replyTo || editing) && (
        <div className="mb-2 flex items-center gap-2 rounded-md bg-surface-sunken px-3 py-1.5 text-sm"><span className="min-w-0 flex-1 truncate text-fg-secondary">{editing ? "Editing your message" : `Replying to ${replyTo?.from.name}: ${replyTo?.body ?? "a file"}`}</span><Button size="icon-sm" variant="ghost" aria-label="Cancel" onClick={() => { setText(""); onCancel(); }}><X /></Button></div>
      )}
      {clientVisible && !editing && (
        <label className="mb-2 flex items-center gap-2 text-sm text-fg-secondary"><input type="checkbox" checked={shareToClient} onChange={(event) => setShareToClient(event.target.checked)} className="size-4" /> Show this to the client</label>
      )}
      <div className="flex items-end gap-1">
        {!editing && <>
          <input ref={files} type="file" hidden accept="application/pdf,text/plain,image/png,image/jpeg" onChange={(event) => void upload(event.target.files?.[0])} />
          <Button size="icon" variant="ghost" aria-label="Attach a file" disabled={uploading} onClick={() => files.current?.click()}><Paperclip /></Button>
          {people.length > 0 && channel.kind !== "client" && <Button size="icon" variant="ghost" aria-label="Mention people" onClick={() => setPickMentions(true)}><AtSign /></Button>}
        </>}
        <Textarea ref={input} value={text} rows={1} onChange={(event) => setText(event.target.value)} maxLength={8000} aria-label="Message" placeholder="Write a message"
          className="max-h-40 min-h-11 flex-1 resize-none" onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { event.preventDefault(); void submit(); } }} />
        {!editing && canLead && <Button size="icon" variant={priority === "urgent" ? "subtle" : "ghost"} aria-pressed={priority === "urgent"} aria-label="Mark as urgent" onClick={() => setPriority((value) => (value === "urgent" ? "normal" : "urgent"))}><Megaphone /></Button>}
        <Button size="icon" aria-label={editing ? "Save changes" : "Send"} disabled={!trimmed || uploading} onClick={() => void submit()}><SendHorizontal /></Button>
      </div>
      {mentions.length > 0 && <p className="mt-1 px-1 text-xs text-fg-muted">Mentioning {mentions.map((person) => person.name).join(", ")}</p>}
      {pickMentions && <MentionDialog people={people} onClose={() => setPickMentions(false)} onPick={(picked) => { setMentions((list) => [...list, ...picked.filter((person) => !list.some((item) => item.id === person.id))]); setText((value) => value + (value && !value.endsWith(" ") ? " " : "") + picked.map((person) => "@" + person.name).join(" ") + " "); setPickMentions(false); input.current?.focus(); }} />}
    </div>
  );
}
