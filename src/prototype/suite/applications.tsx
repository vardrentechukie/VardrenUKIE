"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import { suite, useLoad } from "./client";
import { Page } from "./collection-view";

type CatalogueRow = { id: string; name: string; group: string; description: string; includedInPlan: boolean; switchedOff: boolean; available: boolean; locked: boolean };
export function Applications({ embedded }: { embedded?: boolean } = {}) {
  const { data, error, loading, reload } = useLoad<CatalogueRow[]>(() => suite("suite.catalogue"), "catalogue");
  const [busy, setBusy] = React.useState("");
  const toggle = async (row: CatalogueRow) => {
    setBusy(row.id);
    try { await suite("suite.setApp", { app: row.id, enabled: row.switchedOff }); toast({ title: row.switchedOff ? `${row.name} switched on` : `${row.name} switched off`, description: "People will see the change the next time they open the workspace." }); reload(); }
    catch (caught) { toast({ title: "Could not change that", description: caught instanceof Error ? caught.message : undefined, tone: "critical" }); } finally { setBusy(""); }
  };
  return (
    <Wrapper embedded={embedded}>
      {error ? <EmptyState title="Modules could not be loaded" body={error} /> : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p> :
        <div className="grid gap-2">{data?.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 rounded-[28px] bg-surface-raised shadow-xs p-3"><div><div className="font-medium">{row.name}</div><div className="text-xs text-fg-secondary">{row.description}</div></div>
          {!row.includedInPlan ? <span className="text-xs text-fg-muted">Not in your plan</span> : row.locked ? <span className="text-xs text-fg-muted">Always on</span> : <Button size="sm" variant={row.switchedOff ? "primary" : "secondary"} loading={busy === row.id} onClick={() => toggle(row)}>{row.switchedOff ? "Switch on" : "Switch off"}</Button>}</div>)}</div>}
    </Wrapper>
  );
}

function Wrapper({ embedded, children }: { embedded?: boolean; children: React.ReactNode }) {
  const intro = "Modules included in your plan can be switched on or off for the whole company. Switching one off hides all of its sections and blocks their data. Nothing is deleted.";
  return embedded ? <div className="grid gap-3"><p className="text-sm text-fg-secondary">{intro}</p>{children}</div> : <Page title="Modules" sub={intro}>{children}</Page>;
}
