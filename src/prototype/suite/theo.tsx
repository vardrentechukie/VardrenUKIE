"use client";
import * as React from "react";
import { ArrowUp, Check, Lock, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { TheoAvatar } from "@/components/brand/theo-avatar";
import { suite } from "./client";
import { theoChat, theoRpc, type TheoAction, type TheoMessage } from "./theo-client";

type Status = { enabled: true; maxInputChars: number } | { enabled: false; reason: string };
type Turn = TheoMessage & { pending?: boolean };
const stateLabel: Record<TheoAction["status"], string> = { pending: "Waiting for your approval", executing: "Being made…", executed: "Done", rejected: "Declined", expired: "Expired", failed: "Not done" };

/**
 * Theo, the floating assistant. Only drawn for people whose server-side session holds the Theo capability
 * (administrators, schedulers and payroll officers); every Theo endpoint checks the same capability itself.
 * Changes Theo proposes appear as cards and happen only when the person approves them.
 */
export function TheoBubble({ context }: { context: string }) {
  const [open, setOpen] = React.useState(false);
  const [state, setState] = React.useState<{ status?: Status; error?: string; loading: boolean }>({ loading: false });
  const [conversationId, setConversationId] = React.useState<string>();
  const [turns, setTurns] = React.useState<Turn[]>([]);
  const [actions, setActions] = React.useState<TheoAction[]>([]);
  const [tools, setTools] = React.useState<string[]>([]);
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string>();
  const fab = React.useRef<HTMLButtonElement>(null);
  const close = React.useRef<HTMLButtonElement>(null);
  const input = React.useRef<HTMLTextAreaElement>(null);
  const end = React.useRef<HTMLDivElement>(null);
  const abort = React.useRef<AbortController | null>(null);
  const requested = React.useRef(false);
  const isOpen = React.useRef(false);
  React.useEffect(() => { isOpen.current = open; }, [open]);
  React.useEffect(() => () => abort.current?.abort(), []);

  const toggle = React.useCallback((next?: boolean) => setOpen((value) => next ?? !value), []);

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "j") { event.preventDefault(); toggle(); }
      else if (event.key === "Escape" && isOpen.current) { setOpen(false); fab.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  React.useEffect(() => {
    if (!open) return;
    close.current?.focus();
    if (requested.current) return;
    requested.current = true;
    setState({ loading: true });
    suite<Status>("theo.status").then((status) => setState({ status, loading: false })).catch((error: Error) => { requested.current = false; setState({ error: error.message, loading: false }); });
  }, [open]);

  React.useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [turns, actions, tools]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const message = text.trim();
    if (!message || busy) return;
    setText(""); setNotice(undefined); setTools([]); setBusy(true);
    setTurns((list) => [...list, { id: `u${Date.now()}`, role: "user", content: message, sources: [] }, { id: `a${Date.now()}`, role: "assistant", content: "", sources: [], pending: true }]);
    const controller = new AbortController();
    abort.current = controller;
    try {
      await theoChat(message, conversationId, (item) => {
        if (item.type === "conversation") setConversationId(item.id);
        else if (item.type === "delta") setTurns((list) => list.map((turn, index) => (index === list.length - 1 ? { ...turn, content: turn.content + item.text } : turn)));
        else if (item.type === "tool") setTools((list) => (item.outcome === "ok" && !list.includes(item.label) ? [...list, item.label] : list));
        else if (item.type === "proposal") setActions((list) => [...list, item.action]);
        else if (item.type === "done") setTurns((list) => list.map((turn, index) => (index === list.length - 1 ? { ...turn, id: item.messageId, sources: item.sources, pending: false } : turn)));
        else if (item.type === "error") setNotice(item.message);
      }, controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) setNotice((error as Error).message);
    } finally {
      // An unfinished answer is dropped rather than shown as if it were complete.
      setTurns((list) => list.filter((turn) => !(turn.pending && !turn.content)).map((turn) => ({ ...turn, pending: false })));
      setBusy(false);
      input.current?.focus();
    }
  };

  const decide = async (action: TheoAction, decision: "approve" | "reject") => {
    setNotice(undefined);
    try {
      const updated = await theoRpc<TheoAction>("decide", { actionId: action.id, decision });
      setActions((list) => list.map((item) => (item.id === updated.id ? updated : item)));
    } catch (error) { setNotice((error as Error).message); }
  };

  const restart = () => { abort.current?.abort(); setConversationId(undefined); setTurns([]); setActions([]); setTools([]); setNotice(undefined); setBusy(false); input.current?.focus(); };
  const enabled = state.status?.enabled === true;
  const limit = state.status?.enabled ? state.status.maxInputChars : 4000;

  return (
    <>
      {open && (
        <section id="theo-panel" role="dialog" aria-label="Theo" className="fixed bottom-40 right-4 z-40 flex h-[min(34rem,calc(100dvh-11rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-overlay md:bottom-24">
          <header className="flex items-center gap-2.5 border-b border-border px-4 py-3">
            <TheoAvatar size={32} alt="" />
            <div className="min-w-0 flex-1"><div className="text-sm font-semibold leading-tight">Theo</div><div className="text-xs text-fg-muted">Uses your own permissions</div></div>
            {enabled && <button type="button" onClick={restart} aria-label="New conversation" title="New conversation" className="grid size-8 place-items-center rounded-lg text-fg-muted hover:bg-surface-hover hover:text-fg"><Plus className="size-4" /></button>}
            <button ref={close} type="button" onClick={() => { setOpen(false); fab.current?.focus(); }} aria-label="Close Theo" className="grid size-8 place-items-center rounded-lg text-fg-muted hover:bg-surface-hover hover:text-fg"><X className="size-4" /></button>
          </header>
          <p className="mx-4 mt-3 rounded-lg bg-surface-sunken px-3 py-1.5 text-xs text-fg-secondary">Looking at: {context}</p>
          <div className="flex-1 overflow-y-auto px-4 py-4 text-sm" aria-live="polite" aria-busy={busy}>
            {state.loading ? <p className="text-fg-muted">Checking Theo…</p> : state.error ? <p role="alert" className="rounded-[28px] bg-surface-raised shadow-xs p-3 text-critical-text">{state.error}</p> : state.status && !state.status.enabled ? (
              <div className="grid gap-3 rounded-[28px] bg-surface-raised shadow-xs p-4">
                <div className="flex items-center gap-2 font-medium"><Lock className="size-4 text-fg-muted" aria-hidden />Theo is not switched on yet</div>
                <p className="text-fg-secondary">{state.status.reason}</p>
                <p className="text-fg-secondary">Everything else in Vardren works as normal.</p>
              </div>
            ) : enabled ? (
              <div className="grid gap-3">
                {!turns.length && <p className="text-fg-secondary">Ask about the roster, open shifts, cover, labour cost estimates or leave balances. Theo shows where its answers came from and asks you to approve any change before it is made.</p>}
                {turns.map((turn) => {
                  const bubble = (
                    <div className={cn("max-w-[92%] whitespace-pre-wrap rounded-2xl px-3 py-2", turn.role === "user" ? "ml-auto bg-primary text-primary-foreground" : "bg-surface-sunken text-fg")}>
                      {turn.content || (turn.pending ? <span className="text-fg-muted">Thinking…</span> : "")}
                      {turn.role === "assistant" && turn.sources.length > 0 && <div className="mt-1.5 text-xs text-fg-muted">From: {turn.sources.join(", ")}</div>}
                    </div>
                  );
                  return turn.role === "assistant" ? <div key={turn.id} className="flex items-end gap-2"><TheoAvatar size={24} alt="Theo" className="mb-1" />{bubble}</div> : <React.Fragment key={turn.id}>{bubble}</React.Fragment>;
                })}
                {busy && tools.length > 0 && <p className="text-xs text-fg-muted">Looked at: {tools.join(", ")}</p>}
                {actions.map((action) => (
                  <div key={action.id} className="grid gap-2 rounded-[28px] bg-surface-raised shadow-xs p-3">
                    <div className="text-xs font-medium uppercase tracking-wide text-fg-muted">Proposed change · {stateLabel[action.status]}</div>
                    <p>{action.summary}</p>
                    {action.failure && <p role="alert" className="text-critical-text">{action.failure}</p>}
                    {action.status === "pending" && (
                      <div className="flex gap-2">
                        <button type="button" onClick={() => decide(action, "approve")} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground"><Check className="size-4" aria-hidden />Approve</button>
                        <button type="button" onClick={() => decide(action, "reject")} className="h-9 rounded-lg border border-border px-3 text-sm hover:bg-surface-hover">Decline</button>
                      </div>
                    )}
                  </div>
                ))}
                {notice && <p role="alert" className="rounded-[28px] bg-surface-raised shadow-xs p-3 text-critical-text">{notice}</p>}
                <div ref={end} />
              </div>
            ) : null}
          </div>
          <form onSubmit={send} className="border-t border-border p-3">
            <div className={cn("flex items-end gap-2 rounded-[28px] bg-surface-raised shadow-xs px-3 py-1.5", !enabled && "opacity-70")}>
              <textarea ref={input} value={text} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} disabled={!enabled || busy} maxLength={limit} rows={1} aria-label="Message Theo" placeholder={enabled ? "Ask Theo" : "Theo is not available yet"} className="max-h-28 min-h-8 min-w-0 flex-1 resize-none bg-transparent py-1.5 text-sm outline-none placeholder:text-fg-muted" />
              <button type="submit" disabled={!enabled || busy || !text.trim()} aria-label="Send" className="mb-0.5 grid size-8 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"><ArrowUp className="size-4" /></button>
            </div>
          </form>
        </section>
      )}
      <button ref={fab} type="button" onClick={() => toggle()} aria-label={open ? "Close Theo" : "Open Theo"} aria-expanded={open} aria-controls={open ? "theo-panel" : undefined} title="Theo (Ctrl or Cmd + J)"
        className={cn("fixed bottom-24 right-4 z-40 grid size-14 place-items-center overflow-hidden rounded-full shadow-[0_12px_28px_-8px_rgba(99,91,223,0.7)] ring-1 ring-white/60 transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:bottom-6")}>
        <TheoAvatar size={56} alt="" className="ring-0" />
      </button>
    </>
  );
}
