"use client";
import * as React from "react";
import { Plus } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { announcementSeverities } from "@/domain/platform/announcements";
import { Async, Empty, Panel } from "./common";
import { call, useAdminActions, useAdminData, useCan, when } from "./api";
import { PageHeader } from "./shell";
import { useNow } from "@/lib/use-now";
import type { AnnouncementsData, Overview } from "./types";

const statusTone: Record<string, BadgeTone> = { live: "success", scheduled: "info", ended: "neutral", withdrawn: "neutral" };
const selectClass = "h-10 rounded-md border border-border bg-surface-raised px-2 text-sm sm:h-8";

export function AnnouncementsPage() {
  const state = useAdminData<AnnouncementsData>("platform.announcements");
  const companies = useAdminData<Overview>("platform.overview");
  const { change } = useAdminActions();
  const mayChange = useCan("manage_companies");
  const [creating, setCreating] = React.useState(false);
  return <>
    <PageHeader title="Announcements" description="Notices shown as a banner inside company workspaces: planned maintenance, security notices. A published notice cannot be edited; withdraw it and publish a new one."
      action={mayChange ? <Button onClick={() => setCreating(true)}><Plus /> New announcement</Button> : undefined} />
    <Async state={state}>{(data) => <>
      {!data.migrationApplied && <p role="status" className="rounded-lg border border-warning/30 bg-warning-subtle px-3 py-2 text-sm text-warning-subtle-foreground">Announcements are not available yet: their database migration has not been applied to this environment.</p>}
      <Panel><ul className="divide-y divide-border">
        {data.announcements.map((row) => <li key={row.id} className="grid gap-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-4">
          <div className="min-w-0"><p className="flex flex-wrap items-center gap-2 text-sm font-medium">{row.title}<Badge tone={statusTone[row.status]}>{row.status}</Badge><Badge tone={row.severity === "critical" ? "critical" : row.severity === "warning" ? "warning" : "info"}>{row.severity}</Badge></p>
            <p className="mt-0.5 whitespace-pre-line break-words text-sm text-fg-secondary">{row.body}</p>
            <p className="mt-1 text-xs text-fg-muted">{row.audience_all ? "All companies" : `${row.organization_ids.length} compan${row.organization_ids.length === 1 ? "y" : "ies"}`} · from {when(row.starts_at)}{row.ends_at ? ` until ${when(row.ends_at)}` : ", no end"}</p></div>
          {mayChange && (row.status === "live" || row.status === "scheduled") && <Button size="sm" variant="critical-outline" onClick={() => void change(() => call("platform.withdrawAnnouncement", { id: row.id }), "Announcement withdrawn.", state.reload)}>Withdraw</Button>}
        </li>)}
        {!data.announcements.length && <Empty>No announcements yet.</Empty>}
      </ul></Panel>
    </>}</Async>
    <CreateDialog open={creating} onOpenChange={setCreating} companies={companies.data?.companies.map((item) => ({ id: item.id, name: item.name })) ?? []}
      onCreate={(input) => change(async () => { await call("platform.createAnnouncement", input); setCreating(false); }, "Announcement published.", state.reload)} />
  </>;
}

type Input_ = { title: string; body: string; severity: (typeof announcementSeverities)[number]; organizationIds: string[] | null; endsAt: string | null };

function CreateDialog({ open, onOpenChange, companies, onCreate }: { open: boolean; onOpenChange: (open: boolean) => void; companies: { id: string; name: string }[]; onCreate: (input: Input_) => Promise<void> }) {
  const [title, setTitle] = React.useState(""); const [body, setBody] = React.useState(""); const [severity, setSeverity] = React.useState<Input_["severity"]>("info");
  const [everyone, setEveryone] = React.useState(true); const [chosen, setChosen] = React.useState<string[]>([]); const [ends, setEnds] = React.useState(""); const [busy, setBusy] = React.useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the dialog's fields when it closes
  React.useEffect(() => { if (!open) { setTitle(""); setBody(""); setSeverity("info"); setEveryone(true); setChosen([]); setEnds(""); } }, [open]);
  const now = useNow();
  const endIso = ends ? new Date(ends).toISOString() : null;
  const valid = title.trim().length >= 3 && body.trim().length >= 1 && (everyone || chosen.length > 0) && (!endIso || Date.parse(endIso) > now);
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent>
    <DialogHeader><DialogTitle>New announcement</DialogTitle><DialogDescription>It appears straight away as a banner for everyone in the chosen companies. Critical notices cannot be dismissed by people, so use them sparingly.</DialogDescription></DialogHeader>
    <div className="grid gap-3">
      <label className="grid gap-1 text-sm font-medium">Title<Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="Planned maintenance on Sunday 02:00 to 03:00" /></label>
      <label className="grid gap-1 text-sm font-medium">Message<textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={1000} rows={4} className="rounded-md border border-border bg-surface-raised p-2 text-sm" placeholder="Plain text only." /></label>
      <label className="grid gap-1 text-sm font-medium">Severity<select className={selectClass} value={severity} onChange={(event) => setSeverity(event.target.value as Input_["severity"])}>{announcementSeverities.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
      <label className="grid gap-1 text-sm font-medium">Ends <span className="font-normal text-fg-muted">(optional, your local time)</span><Input type="datetime-local" value={ends} onChange={(event) => setEnds(event.target.value)} /></label>
      <fieldset className="grid gap-1 text-sm"><legend className="font-medium">Who sees it</legend>
        <label className="flex items-center gap-2"><input type="radio" name="audience" checked={everyone} onChange={() => setEveryone(true)} className="accent-primary" /> Every company</label>
        <label className="flex items-center gap-2"><input type="radio" name="audience" checked={!everyone} onChange={() => setEveryone(false)} className="accent-primary" /> Only these companies</label>
        {!everyone && <div className="grid max-h-40 gap-1 overflow-y-auto rounded-md border border-border p-2">{companies.map((item) => <label key={item.id} className="flex items-center gap-2"><input type="checkbox" className="accent-primary" checked={chosen.includes(item.id)} onChange={(event) => setChosen((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} />{item.name}</label>)}</div>}
      </fieldset>
    </div>
    <DialogFooter><Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
      <Button loading={busy} disabled={!valid} onClick={() => { setBusy(true); void onCreate({ title: title.trim(), body: body.trim(), severity, organizationIds: everyone ? null : chosen, endsAt: endIso }).finally(() => setBusy(false)); }}>Publish</Button></DialogFooter>
  </DialogContent></Dialog>;
}
