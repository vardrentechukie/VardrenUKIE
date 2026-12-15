"use client";
import * as React from "react";
import { chatCall } from "@/services/api";
import { toast } from "@/components/ui/toast";
import type { ChatChannel, ChatMessage, Pending } from "./types";

type Topic = { topic: string | null; live: boolean; url: string | null; key: string | null };
type Page = { lastSeq: number; hasMore: boolean; messages: ChatMessage[] };

const outboxKey = (identity: string) => "vardren.chat.outbox." + identity;
const load = (identity: string): Pending[] => { try { return JSON.parse(localStorage.getItem(outboxKey(identity)) ?? "[]") as Pending[]; } catch { return []; } };
const save = (identity: string, list: Pending[]) => { try { localStorage.setItem(outboxKey(identity), JSON.stringify(list.slice(-50))); } catch { /* storage unavailable */ } };
const merge = (current: ChatMessage[], incoming: ChatMessage[]) => {
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.seq - b.seq);
};

/**
 * Client state for messaging. Content only ever comes from the permission-checked API. The live signal just tells this hook
 * "channel X changed", and a slow refresh runs regardless, so a missed signal is repaired within seconds.
 */
export function useChat(identity: string | undefined, selectedId: string | undefined, openFirst = false) {
  const [channels, setChannels] = React.useState<ChatChannel[] | null>(null);
  /* On a wide screen the first conversation is shown when none is chosen. It has to be loaded and kept up to date like a chosen one. */
  const openId = selectedId && (!openFirst || !channels || channels.some((channel) => channel.id === selectedId)) ? selectedId : openFirst ? channels?.[0]?.id : undefined;
  const [messages, setMessages] = React.useState<Record<string, ChatMessage[]>>({});
  const [more, setMore] = React.useState<Record<string, boolean>>({});
  const [pending, setPending] = React.useState<Pending[]>([]);
  const [live, setLive] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const openRef = React.useRef(openId);
  React.useLayoutEffect(() => { openRef.current = openId; }, [openId]);
  const lastSeq = React.useRef<Record<string, number>>({});
  const busy = React.useRef(new Set<string>());

  const refreshChannels = React.useCallback(async () => {
    try { setChannels(await chatCall<ChatChannel[]>("chat.channels")); setError(null); } catch (cause) { setError(cause instanceof Error ? cause.message : "Messages could not be loaded."); }
  }, []);

  const pull = React.useCallback(async (channelId: string) => {
    if (busy.current.has(channelId)) return;
    busy.current.add(channelId);
    try {
      // Keep reading pages until the channel is caught up (one request at a time per channel).
      for (;;) {
        const after = lastSeq.current[channelId];
        const page = await chatCall<Page>("chat.since", after === undefined ? { channelId, limit: 50 } : { channelId, afterSeq: after, limit: 100 });
        if (after === undefined) setMore((current) => ({ ...current, [channelId]: page.hasMore }));
        if (page.messages.length || after === undefined) setMessages((current) => ({ ...current, [channelId]: merge(current[channelId] ?? [], page.messages) }));
        lastSeq.current[channelId] = Math.max(after ?? 0, page.messages.at(-1)?.seq ?? 0);
        if (!(page.hasMore && after !== undefined)) break;
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Messages could not be loaded."); }
    finally { busy.current.delete(channelId); }
  }, []);

  /** Edits, withdrawals, reactions and pins change old messages, so the open conversation is reloaded as a whole when they happen. */
  const reload = React.useCallback(async (channelId: string) => {
    delete lastSeq.current[channelId];
    await pull(channelId);
  }, [pull]);

  const loadOlder = React.useCallback(async (channelId: string) => {
    const first = messages[channelId]?.[0];
    if (!first) return;
    const page = await chatCall<Page>("chat.since", { channelId, beforeSeq: first.seq, limit: 50 });
    setMessages((current) => ({ ...current, [channelId]: merge(current[channelId] ?? [], page.messages) }));
    setMore((current) => ({ ...current, [channelId]: page.hasMore }));
  }, [messages]);

  /* Outbox: anything not yet confirmed is kept on this device and sent again with the same id, so a retry can never double-post. */
  const deliver = React.useCallback(async (item: Pending) => {
    try {
      const result = await chatCall<{ id: string; seq: number }>("chat.send", { channelId: item.channelId, clientMsgId: item.clientMsgId, body: item.body, kind: item.kind, priority: item.priority, replyTo: item.replyTo, mentions: item.mentions, visibility: item.visibility });
      setPending((current) => current.map((entry) => entry.clientMsgId === item.clientMsgId ? { ...entry, serverId: result.id, state: "sending" } : entry));
      await pull(item.channelId); await refreshChannels();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Not sent.";
      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      setPending((current) => current.map((entry) => entry.clientMsgId === item.clientMsgId ? { ...entry, state: "failed", error: offline ? "No connection. It will send when you are back online." : message } : entry));
    }
  }, [pull, refreshChannels]);

  React.useEffect(() => {
    if (!identity) return;
    const stored = load(identity).map((item) => ({ ...item, state: "sending" as const }));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restores unsent messages from device storage after hydration
    setPending(stored);
    for (const item of stored) void deliver(item);
  }, [identity]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (identity) save(identity, pending.filter((item) => !item.serverId)); }, [identity, pending]);
  React.useEffect(() => {
    const resend = () => { for (const item of pending.filter((entry) => entry.state === "failed" && !entry.serverId)) { setPending((current) => current.map((entry) => entry.clientMsgId === item.clientMsgId ? { ...entry, state: "sending" } : entry)); void deliver(item); } };
    window.addEventListener("online", resend);
    return () => window.removeEventListener("online", resend);
  }, [pending, deliver]);
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- drops pending messages once the server has confirmed them
    setPending((current) => current.filter((item) => !(item.serverId && (messages[item.channelId] ?? []).some((message) => message.id === item.serverId))));
  }, [messages]);

  const send = React.useCallback((draft: Omit<Pending, "clientMsgId" | "at" | "state">) => {
    const item: Pending = { ...draft, clientMsgId: crypto.randomUUID(), at: new Date().toISOString(), state: "sending" };
    setPending((current) => [...current, item]);
    void deliver(item);
  }, [deliver]);
  const retry = React.useCallback((clientMsgId: string) => {
    const item = pending.find((entry) => entry.clientMsgId === clientMsgId);
    if (!item) return;
    setPending((current) => current.map((entry) => entry.clientMsgId === clientMsgId ? { ...entry, state: "sending", error: undefined } : entry));
    void deliver(item);
  }, [pending, deliver]);
  const discard = React.useCallback((clientMsgId: string) => setPending((current) => current.filter((entry) => entry.clientMsgId !== clientMsgId)), []);

  /* Live signal: subscribe to this person's own topic. Any signal just triggers a refresh. */
  React.useEffect(() => {
    if (!identity) return;
    let channel: { unsubscribe: () => void } | null = null, dead = false;
    void (async () => {
      try {
        const topic = await chatCall<Topic>("chat.topic");
        if (dead || !topic.live || !topic.topic || !topic.url || !topic.key) return;
        const { createClient } = await import("@supabase/supabase-js");
        const client = createClient(topic.url, topic.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, realtime: { params: { eventsPerSecond: 10 } } });
        const subscription = client.channel(topic.topic, { config: { broadcast: { self: false } } })
          .on("broadcast", { event: "chat" }, ({ payload }: { payload: { c?: string; m?: string } }) => {
            void refreshChannels();
            if (payload.c && payload.c === openRef.current) void (payload.m ? reload(payload.c) : pull(payload.c));
          })
          .subscribe((status: string) => { if (!dead) setLive(status === "SUBSCRIBED"); });
        channel = { unsubscribe: () => { void subscription.unsubscribe(); void client.removeAllChannels(); } };
      } catch { setLive(false); }
    })();
    return () => { dead = true; channel?.unsubscribe(); };
  }, [identity, pull, reload, refreshChannels]);

  /* Regular refresh: slow when the live signal is working, quick when it is not. */
  React.useEffect(() => {
    if (!identity) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads server data when the screen opens; the loading flag is set before the request
    void refreshChannels();
    const every = live ? 60_000 : 12_000;
    const timer = window.setInterval(() => { if (document.hidden) return; void refreshChannels(); if (openRef.current) void reload(openRef.current); }, every);
    const visible = () => { if (!document.hidden) { void refreshChannels(); if (openRef.current) void reload(openRef.current); } };
    document.addEventListener("visibilitychange", visible);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
  }, [identity, live, refreshChannels, reload]);
  React.useEffect(() => { if (identity && openId) void pull(openId); }, [identity, openId, pull]);

  const act = React.useCallback(async (action: string, input: unknown, channelId: string, whole = true) => {
    try { await chatCall(action, input); await (whole ? reload(channelId) : pull(channelId)); await refreshChannels(); }
    catch (cause) { toast({ tone: "critical", title: "Could not do that", description: cause instanceof Error ? cause.message : "Try again." }); }
  }, [reload, pull, refreshChannels]);

  const markRead = React.useCallback(async (channelId: string, seq: number) => {
    try { await chatCall("chat.read", { channelId, seq }); setChannels((current) => current?.map((channel) => channel.id === channelId ? { ...channel, readSeq: seq, unread: Math.max(0, channel.lastSeq - seq) } : channel) ?? current); } catch { /* retried on the next refresh */ }
  }, []);

  return { channels, messages, more, pending, live, error, send, retry, discard, loadOlder, act, markRead, refreshChannels, reload };
}
