"use client";
import * as React from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Async, Empty, Panel } from "./common";
import { ago, call, useAdminActions, useAdminData, useCan } from "./api";
import { CreateCompanyDialog, IssuedLinkDialog } from "./dialogs";
import { PageHeader } from "./shell";
import { useNow } from "@/lib/use-now";
import type { Overview } from "./types";

const grid = "lg:grid-cols-[minmax(0,2fr)_7rem_repeat(3,5rem)_6.5rem]";

export function CompaniesPage() {
  const state = useAdminData<Overview>("platform.overview");
  const { change } = useAdminActions();
  const now = useNow();
  const manage = useCan("manage_companies");
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [link, setLink] = React.useState<{ url: string; email: string } | null>(null);
  return <>
    <PageHeader title="Companies" description="Open a company to change its plan, modules and status. Usage shows counts only." action={manage ? <Button onClick={() => setCreating(true)}><Plus /> New company</Button> : undefined} />
    <div className="relative max-w-sm"><Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-fg-muted" /><Input aria-label="Search companies" placeholder="Search companies" className="pl-8" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
    <Async state={state}>{(data) => {
      const list = data.companies.filter((item) => !query || `${item.name} ${item.slug}`.toLowerCase().includes(query.toLowerCase()));
      return <Panel>
        <div className={`hidden gap-3 border-b border-border bg-surface-sunken px-4 py-2 text-2xs font-medium uppercase tracking-wide text-fg-muted lg:grid ${grid}`}><span>Company</span><span>Plan</span><span className="text-right">People</span><span className="text-right">Sites</span><span className="text-right">Incidents</span><span>Last activity</span></div>
        <ul className="divide-y divide-border">
          {list.map((item) => <li key={item.id}><Link href={`/admin/organisations/${item.id}`} className={`grid gap-2 px-4 py-3 hover:bg-surface-hover lg:items-center lg:gap-3 ${grid}`}>
            <span className="min-w-0"><span className="flex items-center gap-2 truncate text-sm font-medium">{item.name}{item.suspended_at && <Badge tone="warning">Suspended</Badge>}</span><span className="block truncate font-mono text-xs text-fg-muted">/{item.slug}</span></span>
            <span className="text-sm capitalize">{item.plan}</span>
            <span className="text-sm tabular lg:text-right">{item.active_members.toLocaleString("en-GB")}<span className="text-xs text-fg-muted lg:hidden"> people</span></span>
            <span className="text-sm tabular lg:text-right">{item.sites.toLocaleString("en-GB")}<span className="text-xs text-fg-muted lg:hidden"> sites</span></span>
            <span className="text-sm tabular lg:text-right">{item.incidents.toLocaleString("en-GB")}<span className="text-xs text-fg-muted lg:hidden"> incidents</span></span>
            <span className="text-xs text-fg-muted">{ago(item.last_activity, now)}</span></Link></li>)}
          {!list.length && <Empty>{data.companies.length ? "No companies match." : "No companies yet. Create the first one."}</Empty>}
        </ul></Panel>;
    }}</Async>
    <CreateCompanyDialog open={creating} onOpenChange={setCreating} onCreate={(input) => change(async () => {
      const result = await call<{ company: { name: string }; invite: { email: string; emailed: boolean; path?: string } | null }>("platform.createCompany", input); setCreating(false);
      if (result.invite && !result.invite.emailed && result.invite.path) setLink({ url: `${location.origin}${result.invite.path}`, email: result.invite.email });
      return result.invite?.emailed ? `${result.company.name} was created and an activation email was sent to ${result.invite.email}.` : `${result.company.name} was created. The owner invitation was not emailed.`;
    }, "Company created.", state.reload)} />
    <IssuedLinkDialog link={link} onClose={() => setLink(null)} />
  </>;
}
