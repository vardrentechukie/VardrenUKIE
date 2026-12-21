"use client";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { SearchField } from "@/components/ui/search-field";
import { incidentInsights, registerInsights, searchAll, type Count } from "@/domain/insights";
import { useVardren } from "../store";

function Bars({ title, rows }: { title: string; rows: Count[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <section className="rounded-[28px] bg-surface-raised shadow-xs p-4"><h3 className="mb-3 text-sm font-semibold">{title}</h3>
      {rows.length === 0 ? <p className="text-sm text-fg-muted">No data yet.</p> : <ul className="grid gap-2">{rows.map((row) => (
        <li key={row.label} className="grid grid-cols-[8rem_1fr_2rem] items-center gap-2 text-sm"><span className="truncate">{row.label}</span><span className="h-2 rounded-full bg-surface-sunken"><span className="block h-2 rounded-full bg-primary" style={{ width: `${(row.value / max) * 100}%` }} /></span><span className="text-right font-medium">{row.value}</span></li>))}</ul>}
    </section>
  );
}

export function InsightsApp() {
  const s = useVardren();
  const [tab, setTab] = React.useState<"analytics" | "search">("analytics");
  const [query, setQuery] = React.useState("");
  const [now] = React.useState(() => Date.now());
  const incidents = React.useMemo(() => incidentInsights(s.incidents, now), [s.incidents, now]);
  const records = React.useMemo(() => registerInsights(s.registers), [s.registers]);
  const hits = React.useMemo(() => searchAll(query, s.incidents, s.registers), [query, s.incidents, s.registers]);
  const tile = (label: string, value: number) => <div className="rounded-[28px] bg-surface-raised shadow-xs p-4"><p className="text-xs text-fg-muted">{label}</p><p className="text-2xl font-semibold">{value}</p></div>;
  return (
    <div className="mx-auto grid max-w-[1400px] gap-4 p-3 sm:gap-5 sm:p-5 lg:p-6">
      <div><h1 className="text-[1.75rem] font-medium leading-tight tracking-[-0.03em] sm:text-[2rem]">Insights</h1><p className="text-sm text-fg-secondary">Trends from the last 30 days, and search across incidents and records you can access.</p></div>
      <div role="tablist" className="flex gap-1 border-b border-border">
        {(["analytics", "search"] as const).map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={cn("h-10 rounded-full px-4 text-sm font-medium capitalize", tab === item ? "bg-action text-action-foreground" : "bg-surface-raised text-fg ring-1 ring-border hover:ring-border-strong")}>{item}</button>)}
      </div>
      {tab === "analytics" ? (
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{tile("Incidents (30 days)", incidents.total)}{tile("Still open", incidents.open)}{tile("Open cases", records.openCases)}{tile("Evidence without a hash", records.unverifiedEvidence)}</div>
          <div className="grid gap-4 md:grid-cols-2"><Bars title="Incidents by category" rows={incidents.byCategory} /><Bars title="Incidents by priority" rows={incidents.byPriority} /><Bars title="Locations with most incidents" rows={incidents.hotspots} /><Bars title="Records by type" rows={records.byKind} /></div>
          <p className="text-xs text-fg-muted">{incidents.busiestDay ? `Busiest day: ${incidents.busiestDay[0]} with ${incidents.busiestDay[1]} incidents. ` : ""}Counts describe reported circumstances and do not show cause or blame. Active exclusions: {records.activeExclusions}.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          <SearchField value={query} onValueChange={setQuery} placeholder="Search references, names, titles and notes" aria-label="Search everything" className="max-w-xl" />
          {query.trim().length < 2 ? <p className="text-sm text-fg-muted">Type at least two characters.</p> : hits.length === 0 ? <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-fg-muted">Nothing found.</p> : (
            <ul className="grid gap-2">{hits.map((hit) => <li key={hit.ref} className="flex flex-wrap items-center justify-between gap-2 rounded-[28px] bg-surface-raised shadow-xs p-3"><span className="grid gap-0.5"><span className="text-sm font-semibold">{hit.title}</span><code className="font-mono text-xs text-primary">{hit.ref}</code></span><span className="flex items-center gap-2"><Badge tone="neutral">{hit.kind}</Badge><span className="text-xs text-fg-muted">{hit.detail}</span></span></li>)}</ul>)}
        </div>
      )}
    </div>
  );
}
