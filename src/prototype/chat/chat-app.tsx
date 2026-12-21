"use client";
import * as React from "react";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState } from "@/components/patterns/states";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { chatCall } from "@/services/api";
import { useVardren } from "../store";
import { ChannelList } from "./channel-list";
import { Thread } from "./thread";
import { Composer } from "./composer";
import { PeopleDialog, SendDialog } from "./dialogs";
import { ClientsDialog, RecordDialog } from "./admin-dialogs";
import { useChat } from "./use-chat";
import type { ChatMessage, Person } from "./types";

type Dialogs = null | "direct" | "group" | "alert" | "broadcast" | "clients" | "record";

/**
 * Messaging for staff: conversation list, thread and composer in one component for desktop, mobile and the control room.
 * Clients never use this screen; they have their own page and only ever see messages marked as shared.
 */
export function ChatApp({ compact = false, className, initialChannelId, initialIncident, onExit }: { compact?: boolean; className?: string; initialChannelId?: string; initialIncident?: string; onExit?: () => void }) {
  const s = useVardren();
  const identity = s.backendIdentity ?? undefined;
  const [selected, setSelected] = React.useState<string | undefined>(initialChannelId);
  const [showThread, setShowThread] = React.useState(Boolean(initialChannelId || initialIncident));
  const [dialog, setDialog] = React.useState<Dialogs>(null);
  const [people, setPeople] = React.useState<Person[]>([]);
  const [reply, setReply] = React.useState<ChatMessage | null>(null);
  const [editing, setEditing] = React.useState<ChatMessage | null>(null);
  const [busy, setBusy] = React.useState(false);
  const canLead = s.can("ops.supervise") || s.can("command");
  const chat = useChat(identity, selected, !compact);
  const { channels, refreshChannels } = chat;

  React.useEffect(() => { if (identity) void chatCall<Person[]>("chat.people").then(setPeople).catch(() => setPeople([])); }, [identity]);
  React.useEffect(() => {
    if (!initialIncident || !identity) return;
    let live = true;
    chatCall<{ channelId: string }>("chat.openIncident", { ref: initialIncident }).then(async ({ channelId }) => { await refreshChannels(); if (live) { setSelected(channelId); setShowThread(true); } }).catch((cause) => toast({ tone: "critical", title: "Incident channel unavailable", description: cause instanceof Error ? cause.message : "Try again." }));
    return () => { live = false; };
  }, [initialIncident, identity, refreshChannels]);
  const channel = channels?.find((item) => item.id === selected) ?? (!compact ? channels?.[0] : undefined);
  const viewing = Boolean(channel && (showThread || !compact));
  const thread = channel ? chat.messages[channel.id] ?? [] : [];
  const lastSeq = thread.at(-1)?.seq ?? 0;
  React.useEffect(() => {
    if (!channel || !viewing || document.hidden || !lastSeq || channel.readSeq >= lastSeq) return;
    void chat.markRead(channel.id, lastSeq);
  }, [channel?.id, viewing, lastSeq, channel?.readSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (id: string) => { setSelected(id); setShowThread(true); setReply(null); setEditing(null); };
  const run = async (task: () => Promise<void>) => { setBusy(true); try { await task(); } catch (cause) { toast({ tone: "critical", title: "Could not do that", description: cause instanceof Error ? cause.message : "Try again." }); } finally { setBusy(false); } };
  const groupable = (channels ?? []).filter((item) => item.canPost && item.kind !== "client" && item.kind !== "direct" && item.kind !== "group");

  if (!identity && !channels) return <EmptyState title="Messages need a connected workspace" body="Sign in to a workspace to use messaging." />;
  if (chat.error && !channels) return <ErrorState title="Messages could not be loaded" body={chat.error} />;
  if (!channels) return <div className={cn("grid gap-2 p-4", className)} aria-busy="true"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div>;

  return (
    <div className={cn("flex min-h-0 overflow-hidden rounded-[28px] bg-surface-raised shadow-xs", className ?? "h-full")}>
      <ChannelList channels={channels} selectedId={channel?.id} canLead={canLead}
        className={compact ? (showThread ? "hidden" : "flex w-full") : cn("w-full md:w-80 md:shrink-0 md:border-r md:border-border", showThread ? "hidden md:flex" : "flex")}
        onOpen={open} onDirect={() => setDialog("direct")} onGroup={() => setDialog("group")} onAlert={() => setDialog("alert")} onBroadcast={() => setDialog("broadcast")} onClients={canLead ? () => setDialog("clients") : undefined} />
      <div className={cn("min-w-0 flex-1 flex-col", compact ? (viewing ? "flex" : "hidden") : cn(showThread ? "flex" : "hidden md:flex"), !channel && "!hidden")}>
        {channel && (
          <>
            <Thread channel={channel} messages={thread} pending={chat.pending.filter((item) => item.channelId === channel.id)} hasMore={Boolean(chat.more[channel.id])} canLead={canLead}
              onBack={compact ? () => { setShowThread(false); onExit?.(); } : () => setShowThread(false)} onOlder={() => void chat.loadOlder(channel.id)}
              onReply={(message) => { setEditing(null); setReply(message); }} onEdit={(message) => { setReply(null); setEditing(message); }}
              onAct={(action, input) => void chat.act(action, input, channel.id)} onRetry={chat.retry} onDiscard={chat.discard} onDetails={canLead ? () => setDialog("record") : undefined} />
            <Composer channel={channel} replyTo={reply} editing={editing} identity={identity ?? ""} people={people} canLead={canLead} clientVisible={channel.kind === "client" && canLead}
              onCancel={() => { setReply(null); setEditing(null); }} onSend={chat.send}
              onEdit={async (message, body) => { await chat.act("chat.edit", { messageId: message.id, body }, channel.id); setEditing(null); }} onUploaded={() => { void chat.reload(channel.id); void refreshChannels(); }} />
          </>
        )}
      </div>
      {!channel && !compact && <div className="hidden flex-1 place-items-center md:grid"><EmptyState title="No conversations yet" body="Start a message with a colleague, or create a group." /></div>}

      {dialog === "direct" && <PeopleDialog title="New message" description="Choose a colleague to message privately." people={people} max={1} confirm="Message" busy={busy} onClose={() => setDialog(null)}
        onDone={([person]) => void run(async () => { const { channelId } = await chatCall<{ channelId: string }>("chat.startDirect", person.id); await refreshChannels(); setDialog(null); open(channelId); })} />}
      {dialog === "group" && <PeopleDialog title="New group" description="Pick up to 29 colleagues. Only people in the group can see it." people={people} max={29} confirm="Create group" withName busy={busy} onClose={() => setDialog(null)}
        onDone={(chosen, name) => void run(async () => { const { channelId } = await chatCall<{ channelId: string }>("chat.startGroup", { requestId: crypto.randomUUID(), name, participants: chosen.map((person) => person.id) }); await refreshChannels(); setDialog(null); open(channelId); })} />}
      {(dialog === "alert" || dialog === "broadcast") && <SendDialog mode={dialog} channels={dialog === "alert" ? (channels.filter((item) => item.canPost && item.kind !== "client")) : groupable} busy={busy} onClose={() => setDialog(null)}
        onSend={(channelId, body) => void run(async () => {
          await chatCall("chat.send", { channelId, clientMsgId: crypto.randomUUID(), body: dialog === "alert" ? `EMERGENCY: ${body}` : body, kind: dialog === "alert" ? "alert" : "broadcast", priority: dialog === "alert" ? "critical" : "urgent" });
          await refreshChannels(); setDialog(null); open(channelId);
          toast({ tone: "success", title: dialog === "alert" ? "Alert sent" : "Broadcast sent" });
        })} />}
      {dialog === "clients" && <ClientsDialog onClose={() => setDialog(null)} onChanged={() => void refreshChannels()} onOpen={open} />}
      {dialog === "record" && channel && <RecordDialog channel={channel} canAdmin={s.can("admin")} onClose={() => setDialog(null)} onChanged={() => void refreshChannels()} />}
    </div>
  );
}

