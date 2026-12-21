"use client";
import * as React from "react";
import { AlertTriangle, Clock, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { officerStatuses } from "@/domain/codes";
import { dispatchQueue, officerRoster, overdueWelfare, responseTargets } from "@/domain/board";
import type { RegisterRecord } from "@/domain/registers";

const duration = (mins: number) => (mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`);

export function LiveBoard({ records, onOpen }: { records: RegisterRecord[]; onOpen: (ref: string, kind: string) => void }) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(timer); }, []);
  const queue = dispatchQueue(records, now), welfare = overdueWelfare(records, now), roster = officerRoster(records, now);
  const emergencies = records.filter((record) => record.kind === "emergency" && ["EMG-A", "EMG-K", "EMG-R"].includes(record.status));
  const breached = queue.filter((row) => row.breached).length;
  const stat = (label: string, value: number, bad?: boolean) => (
    <div className="rounded-[28px] bg-surface-raised shadow-xs p-4"><p className="text-xs text-fg-muted">{label}</p><p className={`text-2xl font-semibold ${bad && value ? "text-critical" : ""}`}>{value}</p></div>
  );
  return (
    <div className="grid gap-4">
      {emergencies.map((record) => (
        <button key={record.ref} type="button" onClick={() => onOpen(record.ref, "emergency")} className="flex w-full items-center justify-between gap-2 rounded-xl border border-critical bg-critical-subtle p-3 text-left">
          <span className="text-sm font-semibold">Emergency: {record.fields.title}</span><Badge tone="critical">{record.status === "EMG-A" ? "Not yet acknowledged" : record.status === "EMG-K" ? "Acknowledged" : "Responders on the way"}</Badge>
        </button>))}
      <p className="rounded-lg bg-warning-subtle p-3 text-sm text-warning-subtle-foreground">This board is a coordination aid. It does not replace the emergency services or a certified lone-worker alarm. Call 999 first in an emergency.</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{stat("Open dispatch tasks", queue.length)}{stat("Past response target", breached, true)}{stat("Awaiting assignment", queue.filter((row) => row.unassigned).length)}{stat("Overdue welfare checks", welfare.length, true)}</div>
      <section className="grid gap-2"><h2 className="flex items-center gap-2 text-sm font-semibold"><Clock className="size-4" />Dispatch queue</h2>
        {queue.length === 0 ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-fg-muted">No open dispatch tasks.</p> : (
          <ul className="grid gap-2">{queue.map((row) => (
            <li key={row.record.ref}><button type="button" onClick={() => onOpen(row.record.ref, "dispatch")} className="flex w-full flex-wrap items-center justify-between gap-2 rounded-[28px] bg-surface-raised shadow-xs p-3 text-left hover:border-primary">
              <span className="grid gap-0.5"><span className="text-sm font-semibold">{row.record.fields.title}</span><span className="font-mono text-xs text-fg-muted">{row.record.ref}{row.record.fields.assignee ? ` · ${row.record.fields.assignee}` : " · unassigned"}</span></span>
              <span className="flex items-center gap-2"><Badge tone={row.record.fields.priority === "P1" ? "critical" : "neutral"}>{row.record.fields.priority}</Badge><Badge tone={row.breached ? "critical" : "info"}>{duration(row.ageMinutes)} / target {duration(row.targetMinutes)}</Badge></span>
            </button></li>))}</ul>)}
        <p className="text-xs text-fg-muted">Default response targets: {Object.entries(responseTargets).map(([p, m]) => `${p} ${duration(m)}`).join(", ")}.</p>
      </section>
      <section className="grid gap-2"><h2 className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="size-4" />Overdue welfare checks</h2>
        {welfare.length === 0 ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-fg-muted">No welfare checks are overdue.</p> : (
          <ul className="grid gap-2">{welfare.map((row) => (
            <li key={row.record.ref}><button type="button" onClick={() => onOpen(row.record.ref, "welfare")} className="flex w-full items-center justify-between gap-2 rounded-xl border border-critical/40 bg-critical-subtle p-3 text-left">
              <span className="text-sm font-semibold">{row.record.fields.title}</span><Badge tone="critical">{duration(row.overdueMinutes)} overdue</Badge>
            </button></li>))}</ul>)}
      </section>
      <section className="grid gap-2"><h2 className="flex items-center gap-2 text-sm font-semibold"><Users className="size-4" />Officer status</h2>
        {roster.length === 0 ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-fg-muted">Status appears here for officers assigned to a dispatch task or with an overdue welfare check.</p> : (
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{roster.map((row) => (
            <li key={row.name} className="flex items-center justify-between gap-2 rounded-[28px] bg-surface-raised shadow-xs p-3"><span className="text-sm font-semibold">{row.name}</span><Badge tone={["ST11", "ST12", "ST13"].includes(row.status) ? "critical" : "info"}>{row.status} · {officerStatuses.find((item) => item.code === row.status)?.label}</Badge></li>))}</ul>)}
      </section>
    </div>
  );
}
