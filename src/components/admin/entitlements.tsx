"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Async, Panel } from "./common";
import { call, useAdminActions, useAdminData } from "./api";
import { PageHeader } from "./shell";
import type { CompanyDetail } from "./types";

export function EntitlementsPage({ id }: { id: string }) {
  const state = useAdminData<CompanyDetail>("platform.company", { id });
  return <Async state={state}>{(data) => <Editor id={id} data={data} />}</Async>;
}

function Editor({ id, data }: { id: string; data: CompanyDetail }) {
  const { change } = useAdminActions();
  const router = useRouter();
  const [chosen, setChosen] = React.useState<string[]>(data.modules.granted);
  const [deferred, setDeferred] = React.useState<string[]>(data.modules.deferred.granted);
  const [busy, setBusy] = React.useState(false);
  const differs = (a: string[], b: string[]) => a.length !== b.length || a.some((entry) => !b.includes(entry));
  const changed = differs(chosen, data.modules.granted) || differs(deferred, data.modules.deferred.granted);
  const toggle = (moduleId: string, on: boolean) => setChosen((current) => on ? [...current, moduleId] : current.filter((entry) => entry !== moduleId));
  const save = async () => { setBusy(true); await change(() => call("platform.setModules", { id, modules: chosen.length === data.modules.available.length && deferred.length === 0 ? null : [...chosen, ...deferred.map((entry) => `deferred:${entry}`)] }), `Modules updated for ${data.company.name}.`, () => router.push(`/admin/organisations/${id}`)); setBusy(false); };
  return <>
    <PageHeader title={`Modules for ${data.company.name}`} description="Choose what this company has bought. My work and Settings come with every plan. Switching a module off hides it from everyone in the company at once; nothing is deleted, and switching it back on restores access." />
    <nav aria-label="Breadcrumb" className="-mt-4 text-xs text-fg-muted"><Link className="underline" href="/admin/organisations">Companies</Link> / <Link className="underline" href={`/admin/organisations/${id}`}>{data.company.name}</Link> / Modules</nav>
    <Panel><ul className="divide-y divide-border">
      {data.modules.available.map((entry) => <li key={entry.id}><label className="flex cursor-pointer items-start gap-3 px-4 py-3">
        <input type="checkbox" className="mt-1 size-4 accent-primary" checked={chosen.includes(entry.id)} onChange={(event) => toggle(entry.id, event.target.checked)} />
        <span className="min-w-0"><span className="block text-sm font-medium">{entry.label}</span><span className="block text-xs text-fg-muted">{entry.description}</span></span></label></li>)}
    </ul></Panel>
    <PageHeader title="Outside the version 1 launch" description="Off for every company by default and closed on the server, not only hidden. Switch on only for a company that has agreed to use an unfinished area. Existing records are kept either way." />
    <Panel><ul className="divide-y divide-border">
      {data.modules.deferred.available.map((entry) => <li key={entry.id}><label className="flex cursor-pointer items-start gap-3 px-4 py-3">
        <input type="checkbox" className="mt-1 size-4 accent-primary" checked={deferred.includes(entry.id)} onChange={(event) => setDeferred((current) => event.target.checked ? [...current, entry.id] : current.filter((item) => item !== entry.id))} />
        <span className="min-w-0"><span className="block text-sm font-medium">{entry.label}</span><span className="block text-xs text-fg-muted">{entry.reason}</span></span></label></li>)}
    </ul></Panel>
    {chosen.length === 0 && <p role="alert" className="text-sm text-critical-text">Choose at least one module, or suspend the company instead.</p>}
    <div className="flex gap-2"><Button loading={busy} disabled={!changed || chosen.length === 0} onClick={() => void save()}>Save modules</Button><Button asChild variant="secondary"><Link href={`/admin/organisations/${id}`}>Cancel</Link></Button></div>
  </>;
}
