"use client";
import * as React from "react";
import { Copy, Download, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { chatCall } from "@/services/api";
import { D } from "../store";
import type { ChatChannel } from "./types";

type ClientRow = { id: string; name: string; siteIds: string[]; expiresAt: string | null; revoked: boolean; createdAt: string; channelId: string | null };
const fail = (cause: unknown) => toast({ tone: "critical", title: "Could not do that", description: cause instanceof Error ? cause.message : "Try again." });
const dateText = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" }) : "No expiry");

/** Client access is per client organisation: one revocable link with an expiry date, no personal accounts. */
export function ClientsDialog({ onClose, onChanged, onOpen }: { onClose: () => void; onChanged: () => void; onOpen: (channelId: string) => void }) {
  const [rows, setRows] = React.useState<ClientRow[] | null>(null);
  const [name, setName] = React.useState("");
  const [days, setDays] = React.useState(90);
  const [busy, setBusy] = React.useState(false);
  const [issued, setIssued] = React.useState<{ url: string; name: string; expires: string } | null>(null);
  const load = React.useCallback(async () => { try { setRows(await chatCall<ClientRow[]>("chat.clients")); } catch (cause) { fail(cause); setRows([]); } }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads server data when the screen opens; the loading flag is set before the request
  React.useEffect(() => { void load(); }, [load]);
  const issue = async () => {
    setBusy(true);
    try {
      const result = await chatCall<{ token: string; expires: string; channelId: string }>("chat.clientIssue", { name: name.trim(), days });
      setIssued({ url: new URL("/client#" + result.token, window.location.origin).toString(), name: name.trim(), expires: result.expires });
      setName(""); await load(); onChanged();
    } catch (cause) { fail(cause); } finally { setBusy(false); }
  };
  const revoke = async (row: ClientRow) => { try { await chatCall("chat.clientRevoke", { clientId: row.id }); await load(); onChanged(); toast({ tone: "success", title: "Link revoked", description: `${row.name} can no longer open their link.` }); } catch (cause) { fail(cause); } };
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>Client access</DialogTitle><DialogDescription>Each client organisation gets one private link. They see replies as “Security team”, never individual names. Revoke it at any time.</DialogDescription></DialogHeader>
        {issued ? (
          <div className="grid gap-3 rounded-lg border border-border bg-surface-sunken p-3">
            <p className="text-sm font-medium text-fg">Link for {issued.name}. It is shown once and expires {dateText(issued.expires)}.</p>
            <code className="break-all rounded bg-surface p-2 text-xs">{issued.url}</code>
            <div className="flex gap-2"><Button variant="secondary" onClick={() => { void navigator.clipboard.writeText(issued.url).then(() => toast({ tone: "success", title: "Link copied" })).catch(() => toast({ tone: "warning", title: "Copy failed", description: "Select the link and copy it." })); }}><Copy /> Copy link</Button><Button variant="ghost" onClick={() => setIssued(null)}>Done</Button></div>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Client organisation name" aria-label="Client organisation name" maxLength={120} />
            <select value={days} onChange={(event) => setDays(Number(event.target.value))} aria-label="Link lasts" className="h-11 rounded-md border border-border-strong bg-surface px-2 text-sm sm:h-8">{[30, 90, 180, 365].map((value) => <option key={value} value={value}>{value} days</option>)}</select>
            <Button disabled={name.trim().length < 2 || busy} onClick={() => void issue()}>Create link</Button>
          </div>
        )}
        <ul className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border">
          {rows === null && <li className="p-4 text-sm text-fg-muted">Loading…</li>}
          {rows?.length === 0 && <li className="p-4 text-center text-sm text-fg-muted">No clients yet.</li>}
          {rows?.map((row) => (
            <li key={row.id} className="flex items-center gap-2 p-3">
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-fg">{row.name}</span><span className="block text-xs text-fg-muted">{row.revoked ? "Revoked" : row.expiresAt && new Date(row.expiresAt) < new Date() ? "Expired " + dateText(row.expiresAt) : "Expires " + dateText(row.expiresAt)}</span></span>
              {row.channelId && <Button size="sm" variant="secondary" onClick={() => { onOpen(row.channelId!); onClose(); }}>Open</Button>}
              {!row.revoked && <Button size="sm" variant="critical-outline" onClick={() => void revoke(row)}>Revoke</Button>}
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

const csvCell = (value: unknown) => { const text = String(value ?? ""); return /^[=+\-@\t\r]/.test(text) ? `"'${text.replace(/"/g, '""')}"` : /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text; };

/** Record tools for a conversation: hold, integrity check and export for disclosure. */
export function RecordDialog({ channel, canAdmin, onClose, onChanged }: { channel: ChatChannel; canAdmin: boolean; onClose: () => void; onChanged: () => void }) {
  const [busy, setBusy] = React.useState(false);
  const [chain, setChain] = React.useState<{ checked: number; ok: boolean; firstBadSeq: number | null; gaps: number } | null>(null);
  const [days, setDays] = React.useState<number | null | undefined>(undefined);
  React.useEffect(() => { void chatCall<{ days: number | null }>("chat.retention").then((value) => setDays(value.days)).catch(() => setDays(undefined)); }, []);
  const run = async (task: () => Promise<void>) => { setBusy(true); try { await task(); } catch (cause) { fail(cause); } finally { setBusy(false); } };
  const download = (name: string, type: string, content: string) => { const url = URL.createObjectURL(new Blob([content], { type })); const link = document.createElement("a"); link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url); };
  const exportRecord = (format: "json" | "csv") => run(async () => {
    const record = await chatCall<{ exportedAt: string; chain: unknown; messages: { seq: number; at: string; kind: string; priority: string; from: { name: string }; body: string | null; withdrawn: boolean; edited: unknown; file: unknown }[] }>("chat.export", { channelId: channel.id });
    const base = channel.name.replace(/[^\w -]/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "conversation";
    if (format === "json") download(`${base}.json`, "application/json", JSON.stringify(record, null, 2));
    else download(`${base}.csv`, "text/csv", ["seq,time,from,kind,priority,message,withdrawn,edited,file", ...record.messages.map((m) => [m.seq, m.at, m.from.name, m.kind, m.priority, m.body ?? "", m.withdrawn, Boolean(m.edited), (m.file as { name?: string } | null)?.name ?? ""].map(csvCell).join(","))].join("\n"));
    toast({ tone: "success", title: "Export ready", description: "The export was recorded in the audit log." });
  });
  const setRetention = (value: number | null) => run(async () => { await chatCall("chat.retention", { days: value }); setDays(value); toast({ tone: "success", title: "Retention updated" }); });
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{channel.name}: record</DialogTitle><DialogDescription>Messages cannot be altered after they are sent. Edits and withdrawals are kept as history.</DialogDescription></DialogHeader>
        <div className="grid gap-3">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <span className="text-sm"><span className="block font-medium text-fg">Hold this conversation</span><span className="block text-xs text-fg-muted">Nothing here is removed by retention while it is on hold.</span></span>
            <Button variant={channel.legalHold ? "subtle" : "secondary"} disabled={busy} onClick={() => void run(async () => { await chatCall("chat.hold", { channelId: channel.id, on: !channel.legalHold }); onChanged(); })}>{channel.legalHold ? "Release hold" : "Place hold"}</Button>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <span className="text-sm"><span className="block font-medium text-fg">Check integrity</span><span className="block text-xs text-fg-muted">{chain ? (chain.ok ? `Verified ${chain.checked} messages with no changes found.${chain.gaps ? ` ${chain.gaps} gap(s) from retention.` : ""}` : `A message was changed at number ${chain.firstBadSeq}.`) : "Recomputes the chain that links every message to the one before."}</span></span>
            <Button variant="secondary" disabled={busy} onClick={() => void run(async () => setChain(await chatCall("chat.verify", { channelId: channel.id })))}><ShieldCheck /> Check</Button>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <span className="text-sm"><span className="block font-medium text-fg">Export for disclosure</span><span className="block text-xs text-fg-muted">Includes the integrity result. Asks for your PIN.</span></span>
            <span className="flex gap-1"><Button variant="secondary" disabled={busy} onClick={() => void exportRecord("csv")}><Download /> CSV</Button><Button variant="secondary" disabled={busy} onClick={() => void exportRecord("json")}>JSON</Button></span>
          </div>
          {canAdmin && days !== undefined && (
            <div className="grid gap-2 rounded-lg border border-border p-3">
              <span className="text-sm"><span className="block font-medium text-fg">How long messages are kept</span><span className="block text-xs text-fg-muted">For the whole organisation. Incident conversations and held conversations are never removed automatically. Currently: {days === null ? "kept until you choose otherwise" : `${days} days`}.</span></span>
              <div className="flex flex-wrap gap-1">{[{ v: null, l: "Keep" }, { v: 365, l: "1 year" }, { v: 730, l: "2 years" }, { v: 1825, l: "5 years" }, { v: 2555, l: "7 years" }].map((option) => <Button key={option.l} size="sm" variant={days === option.v ? "subtle" : "secondary"} disabled={busy} onClick={() => void setRetention(option.v)}>{option.l}</Button>)}</div>
            </div>
          )}
        </div>
        <DialogFooter><Button variant="secondary" onClick={onClose}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
