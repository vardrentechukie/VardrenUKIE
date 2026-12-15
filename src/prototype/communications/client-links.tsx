"use client";
import * as React from "react";
import { Building2, Copy, Link2Off, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { services, dataSource } from "@/services";
import type { ClientLinkSummary } from "@/services/contracts";
import type { Channel } from "@/services/mock/data/ops";
import { useVardren } from "../store";
import { useNow } from "@/lib/use-now";

const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });

/** Supervisors give a client a private page for this channel. Only updates they choose to share appear on it. */
export function ClientLinks({ channel }: { channel: Channel }) {
  const now = useNow();
  const s = useVardren();
  const [links, setLinks] = React.useState<ClientLinkSummary[]>([]);
  const [label, setLabel] = React.useState("");
  const [days, setDays] = React.useState(30);
  const [busy, setBusy] = React.useState(false);
  const [fresh, setFresh] = React.useState<string | null>(null);

  const load = React.useCallback(async () => { try { setLinks(await services.communications.clientLinks(channel.id)); } catch { /* the list stays as it was */ } }, [channel.id]);
  React.useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  const create = async () => {
    setBusy(true);
    try {
      const result = await services.communications.issueClientLink(channel.id, label.trim() || `${channel.name} client`, days);
      setFresh(result.url); setLabel("");
      s.log("Client link created", channel.name, `${days} days`);
      await load();
    } catch (error) { toast({ tone: "critical", title: "Link not created", description: error instanceof Error ? error.message : "Try again." }); }
    finally { setBusy(false); }
  };
  const revoke = async (link: ClientLinkSummary) => {
    try { await services.communications.revokeClientLink(link.id); s.log("Client link revoked", channel.name, link.label); await load(); toast({ tone: "success", title: "Link revoked", description: "The client page stops working straight away." }); }
    catch (error) { toast({ tone: "critical", title: "Not revoked", description: error instanceof Error ? error.message : "Try again." }); }
  };
  const active = links.filter((link) => !link.revoked && Date.parse(link.expires) > now);

  return (
    <section className="grid gap-2">
      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-fg-muted"><Building2 className="size-3.5" />Client page</h3>
      <p className="text-xs text-fg-muted">Give your client a private page for this channel. They see only the updates you choose with &ldquo;Show on client page&rdquo;, and can send you requests that count towards your response times.</p>
      <Input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Who is it for? e.g. Centre management" maxLength={120} aria-label="Who is the client link for" />
      <div className="flex gap-2">
        <select value={days} onChange={(event) => setDays(Number(event.target.value))} aria-label="Link lasts" className="h-10 flex-1 rounded-md border border-border bg-surface px-2 text-sm"><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option></select>
        <Button size="sm" loading={busy} onClick={() => void create()} className="h-10"><Plus />Create link</Button>
      </div>
      {fresh && (
        <div className="grid gap-2 rounded-md border border-primary/40 bg-primary-subtle p-2.5">
          <p className="text-xs font-semibold">Copy this link now. It is shown once.</p>
          <code className="break-all text-xs">{fresh}</code>
          <div className="flex gap-2"><Button size="sm" variant="secondary" onClick={() => { void navigator.clipboard?.writeText(fresh).then(() => toast({ tone: "success", title: "Link copied" })); }}><Copy />Copy</Button><Button size="sm" variant="ghost" onClick={() => setFresh(null)}>Done</Button></div>
        </div>
      )}
      {active.map((link) => (
        <div key={link.id} className="flex items-center gap-2 rounded-md border border-border p-2 text-sm">
          <span className="min-w-0 flex-1"><span className="block truncate font-medium">{link.label}</span><span className="text-xs text-fg-muted">Expires {date(link.expires)} · by {link.createdBy}</span></span>
          <Button size="sm" variant="critical-outline" onClick={() => void revoke(link)}><Link2Off />Revoke</Button>
        </div>
      ))}
      {active.length === 0 && !fresh && <p className="text-xs text-fg-muted">No active client links.</p>}
    </section>
  );
}
