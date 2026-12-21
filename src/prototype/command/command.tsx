"use client";
import * as React from "react";
import {
  Plus, Radio, Users, MapPin, Send, ArrowUpRight, UserPlus, X, ArrowRightLeft, Filter, Siren, Stethoscope, Shield, Truck,
  CalendarRange, Wrench, Check, Megaphone, BellRing,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Ref, Timestamp } from "@/components/ui/ref";
import { PriorityBadge, StatusDot } from "@/components/ui/status";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { EmptyState } from "@/components/patterns/states";
import { Messaging } from "../chat/messaging";
import { services, dataSource } from "@/services";
import { isEvent } from "@/domain/message-thread";
import { useVardren, D, nextRef } from "../store";
import type { Incident, Person, ResourceStatus } from "@/services/mock/data/ops";

const nowIso = () => new Date().toISOString();
type Discipline = Incident["discipline"] | "All";
const disciplines: { id: Discipline; Icon: React.ElementType }[] = [
  { id: "All", Icon: Filter }, { id: "Security", Icon: Shield }, { id: "Medical", Icon: Stethoscope }, { id: "Event", Icon: CalendarRange }, { id: "Facilities", Icon: Wrench }, { id: "Patrol", Icon: Truck },
];
const statusTone: Record<ResourceStatus, "success" | "info" | "warning" | "critical" | "neutral"> = {
  available: "success", assigned: "info", "en-route": "info", "on-scene": "warning", break: "neutral", "off-duty": "neutral", "needs-assistance": "critical",
};
const statusText: Record<ResourceStatus, string> = { available: "Available", assigned: "Assigned", "en-route": "En route", "on-scene": "On scene", break: "On break", "off-duty": "Off duty", "needs-assistance": "Needs assistance" };
const pRank = { critical: 0, urgent: 1, routine: 2 } as const;

export function CommandApp() {
  const s = useVardren();
  const [disc, setDisc] = React.useState<Discipline>("All");
  const [siteF, setSiteF] = React.useState<string>("all");
  const [prio, setPrio] = React.useState<"all" | "critical" | "urgent">("all");
  const [sel, setSel] = React.useState<string>("i-4");
  const [newOpen, setNewOpen] = React.useState(false);
  const [assignOpen, setAssignOpen] = React.useState(false);
  const [escOpen, setEscOpen] = React.useState(false);
  const [handoverOpen, setHandoverOpen] = React.useState(false);
  const [clock, setClock] = React.useState(() => new Date());
  React.useEffect(() => { const t = setInterval(() => setClock(new Date()), 1000); return () => clearInterval(t); }, []);

  const queue = s.incidents
    .filter((i) => i.status !== "closed")
    .filter((i) => disc === "All" || i.discipline === disc)
    .filter((i) => siteF === "all" || i.siteId === siteF)
    .filter((i) => prio === "all" || i.priority === prio)
    .sort((a, b) => pRank[a.priority] - pRank[b.priority] || b.reportedAt.localeCompare(a.reportedAt));
  const inc = s.incidents.find((i) => i.id === sel) ?? queue[0];
  const site = D.sites.find((x) => x.id === inc?.siteId) ?? D.sites[0] ?? D.emptySite;
  const assistance = s.staff.filter((x) => x.status === "needs-assistance");
  const assigned = inc ? s.staff.filter((x) => inc.assigned.includes(x.name)) : [];

  const setStatus = (p: Person, st: ResourceStatus) => {
    s.setStaff((xs) => xs.map((x) => (x.id === p.id ? { ...x, status: st } : x)));
    if (inc) addLog(`${p.callsign} ${p.name}: ${statusText[st].toLowerCase()}`);
  };
  const addLog = (text: string) => {
    if (!inc) return;
    s.setIncidents((xs) => xs.map((x) => (x.id === inc.id ? { ...x, timeline: [...x.timeline, { at: nowIso(), text, by: D.me.name }] } : x)));
  };
  const assign = async (p: Person) => {
    if (!inc) return;
    s.setIncidents((xs) => xs.map((x) => (x.id === inc.id ? { ...x, assigned: [...new Set([...x.assigned, p.name])], status: x.status === "open" ? "assigned" : x.status, timeline: [...x.timeline, { at: nowIso(), text: `${p.callsign} ${p.name} (${p.kind}) assigned`, by: D.me.name }] } : x)));
    s.setStaff((xs) => xs.map((x) => (x.id === p.id ? { ...x, status: "assigned" } : x)));
    try{await s.commit(inc.ref,"Assignment");}catch(error){toast({tone:"critical",title:"Assignment not confirmed",description:error instanceof Error?error.message:"Retry sync."});}
  };
  const unassign = (p: Person) => {
    if (!inc) return;
    s.setIncidents((xs) => xs.map((x) => (x.id === inc.id ? { ...x, assigned: x.assigned.filter((n) => n !== p.name), timeline: [...x.timeline, { at: nowIso(), text: `${p.callsign} stood down`, by: D.me.name }] } : x)));
    s.setStaff((xs) => xs.map((x) => (x.id === p.id ? { ...x, status: "available" } : x)));
  };

  if (!site) return <EmptyState title="No active site" body="Add a site to your organisation before opening Command." />;
  return (
    <div className="flex h-full flex-col bg-background">
      {/* Command bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface px-3 py-2">
        <span className="flex items-center gap-2 pr-2"><Radio className="size-5 text-primary" /><span className="font-semibold">Vardren Command</span></span>
        <select value={siteF} onChange={(e) => setSiteF(e.target.value)} className="h-8 rounded-md border border-border bg-surface px-2 text-sm" aria-label="Site filter">
          <option value="all">All sites ({D.sites.length})</option>
          {D.sites.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <div className="flex items-center gap-0.5 rounded-md border border-border p-0.5">
          {disciplines.filter((item)=>dataSource!=="api"||s.preferences?.showSpecialistApps||!["Medical","Event"].includes(item.id)).map(({ id, Icon }) => (
            <button key={id} onClick={() => setDisc(id)} aria-pressed={disc === id} className={cn("inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium", disc === id ? "bg-brand text-white dark:bg-primary" : "text-fg-secondary hover:bg-surface-hover")}><Icon className="size-3.5" />{id}</button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {assistance.length > 0 && <button onClick={() => setSel("i-4")} className="inline-flex h-8 animate-pulse items-center gap-1.5 rounded-md bg-critical px-2.5 text-sm font-semibold text-white"><BellRing className="size-4" /> {assistance.length} assistance request</button>}
          <Button size="sm" variant="ghost" onClick={()=>{s.setSurface("mobile");s.nav.reset("profile");}}>{D.me.name}</Button>
          <Button size="sm" variant="secondary" onClick={() => {if(dataSource==="api"){s.setSurface("mobile");s.nav.reset("handover");}else setHandoverOpen(true);}}><ArrowRightLeft /> Handover</Button>
          <Button size="sm" onClick={() => setNewOpen(true)}><Plus /> New incident</Button>
          <span className="hidden font-mono text-sm tabular text-fg-secondary md:inline">{clock.toLocaleTimeString("en-GB")}</span>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[300px_minmax(0,1fr)_300px] lg:overflow-hidden">
        {/* Queue */}
        <section className="flex min-h-0 flex-col border-r border-border bg-surface" aria-label="Incident queue">
          <div className="flex items-center gap-1 border-b border-border p-2">
            <span className="px-1 text-sm font-semibold">Queue</span><span className="text-xs text-fg-muted">{queue.length}</span>
            <div className="ml-auto flex gap-0.5">{(["all", "critical", "urgent"] as const).map((p) => <button key={p} onClick={() => setPrio(p)} className={cn("h-7 rounded px-2 text-xs capitalize", prio === p ? "bg-neutral-subtle font-semibold" : "text-fg-muted")}>{p}</button>)}</div>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {queue.map((i) => (
              <li key={i.id}>
                <button onClick={() => setSel(i.id)} className={cn("grid w-full gap-1 border-b border-l-4 border-b-border px-3 py-2.5 text-left", inc?.id === i.id ? "border-l-primary bg-primary-subtle/50" : "border-l-transparent hover:bg-surface-hover", i.priority === "critical" && inc?.id !== i.id && "border-l-critical")}>
                  <span className="flex items-center gap-1.5"><PriorityBadge priority={i.priority} /><Badge tone="outline">{i.discipline}</Badge><Timestamp iso={i.reportedAt} className="ml-auto" /></span>
                  <span className="text-sm font-medium leading-snug">{i.title}</span>
                  <span className="flex items-center gap-2 text-xs text-fg-muted"><Ref>{i.ref}</Ref><span className="truncate">{i.zone}</span></span>
                  <span className="flex items-center gap-1 text-xs text-fg-muted"><Users className="size-3.5" />{i.assigned.length ? i.assigned.length + " assigned" : <span className="font-medium text-warning-text">Unassigned</span>}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Map + active incident */}
        <section className="flex min-h-0 flex-col overflow-y-auto" aria-label="Active incident">
          <SiteMap siteId={site.id} staff={s.staff.filter((x) => x.siteId === site.id)} incidents={s.incidents.filter((x) => x.siteId === site.id && x.status !== "closed")} selected={inc?.id} onSelect={setSel} />
          {inc && (
            <div className="grid gap-4 p-4">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5"><PriorityBadge priority={inc.priority} /><Badge tone="outline">{inc.category} · {inc.sub}</Badge><Ref>{inc.ref}</Ref>{inc.police && <Badge tone="info">Police ref {inc.police}</Badge>}</div>
                  <h2 className="mt-1.5 text-xl font-semibold">{inc.title}</h2>
                  <p className="text-sm text-fg-secondary">{site.name} · {inc.zone} · reported <Timestamp iso={inc.reportedAt} /> by {inc.reportedBy}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setAssignOpen(true)}><UserPlus /> Assign</Button>
                  <Button size="sm" variant="critical-outline" onClick={() => setEscOpen(true)}><ArrowUpRight /> Escalate</Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button size="sm" variant="ghost">More</Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => { s.setIncidents((xs) => xs.map((x) => (x.id === inc.id ? { ...x, priority: "critical" } : x))); addLog("Priority raised to critical"); }}>Raise priority</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => { s.setIncidents((xs) => xs.map((x) => (x.id === inc.id ? { ...x, status: "closed" } : x))); toast({ title: "Incident closed in Command", description: "The record stays open for reports and review." }); }}>Close in Command</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
              <p className="rounded-md border border-border bg-surface p-3 text-sm">{inc.summary}</p>

              <div className="grid gap-4 xl:grid-cols-2">
                <div className="grid content-start gap-2">
                  <h3 className="text-2xs font-semibold uppercase tracking-wide text-fg-muted">Assigned resources ({assigned.length})</h3>
                  <div className="divide-y divide-border rounded-[22px] bg-surface-raised shadow-xs">
                    {assigned.map((p) => (
                      <div key={p.id} className="flex items-center gap-2 px-3 py-2">
                        <StatusDot tone={statusTone[p.status]} label="" />
                        <span className="w-14 font-mono text-xs font-semibold">{p.callsign}</span>
                        <span className="min-w-0 flex-1"><span className="block truncate text-sm">{p.name}</span><span className="text-xs text-fg-muted">{p.kind}</span></span>
                        <select value={p.status} onChange={(e) => setStatus(p, e.target.value as ResourceStatus)} className="h-7 rounded border border-border bg-surface px-1 text-xs" aria-label={`Status for ${p.callsign}`}>
                          {(Object.keys(statusText) as ResourceStatus[]).map((k) => <option key={k} value={k}>{statusText[k]}</option>)}
                        </select>
                        <button onClick={() => unassign(p)} className="grid size-7 place-items-center rounded text-fg-muted hover:bg-surface-hover" aria-label={`Stand down ${p.callsign}`}><X className="size-4" /></button>
                      </div>
                    ))}
                    {assigned.length === 0 && <p className="p-3 text-sm text-fg-muted">No resources assigned. <button className="font-medium text-link" onClick={() => setAssignOpen(true)}>Assign now</button></p>}
                  </div>
                  <h3 className="mt-2 text-2xs font-semibold uppercase tracking-wide text-fg-muted">Linked records ({inc.linked.length})</h3>
                  <div className="divide-y divide-border rounded-[22px] bg-surface-raised shadow-xs text-sm">
                    {inc.linked.map((l) => (
                      <div key={l.id} className="flex items-center gap-2 px-3 py-2">
                        <span className="min-w-0 flex-1 truncate">{l.access === "medical" && !s.can("medical.clinical") ? "Medical assistance provided" : l.title}</span>
                        <Ref>{l.ref}</Ref>{l.access !== "standard" && <Badge tone="outline">{l.access}</Badge>}
                      </div>
                    ))}
                  </div>
                </div>
                <Timeline inc={inc} onAdd={addLog} />
              </div>
            </div>
          )}
        </section>

        {/* Resources + comms */}
        <aside className="flex min-h-0 flex-col border-l border-border bg-surface" aria-label="Resources">
          <ResourceBoard siteId={siteF} onAssign={(p) => assign(p)} canAssign={!!inc} />
          <Comms incRef={inc?.ref} />
        </aside>
      </div>

      <AssignDialog open={assignOpen} onOpenChange={setAssignOpen} onAssign={assign} siteId={inc?.siteId} exclude={inc?.assigned ?? []} />
      <NewIncidentDialog open={newOpen} onOpenChange={setNewOpen} onCreate={async (i) => {
        const saved=dataSource==="api"?await services.incidents.create(i):i;
        s.setIncidents((xs) => [saved, ...xs]); setSel(saved.id);
      }} />
      <Dialog open={escOpen} onOpenChange={setEscOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Escalate {inc?.ref}</DialogTitle><DialogDescription>Escalations notify the selected people and are recorded on the incident. Vardren does not contact emergency services; call 999 directly when needed.</DialogDescription></DialogHeader>
          <div className="grid gap-2">
            {["Duty manager (S. Whitlock)", "Clinical lead (on call)", "Client contact", "Record that police have been called", "Record that ambulance has been requested"].map((x) => (
              <Button key={x} variant="secondary" className="justify-start" onClick={() => { addLog(`Escalated: ${x}`); toast({ tone: "success", title: "Escalation recorded", description: x }); setEscOpen(false); }}><Megaphone /> {x}</Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      <HandoverDialog open={handoverOpen} onOpenChange={setHandoverOpen} />
    </div>
  );
}

function SiteMap({ siteId, staff, incidents, selected, onSelect }: { siteId: string; staff: Person[]; incidents: Incident[]; selected?: string; onSelect: (id: string) => void }) {
  const site = D.sites.find((x) => x.id === siteId);
  if (!site) return <EmptyState title="Site unavailable" body="Choose an active site to display its map." />;
  const zones = site.zones.length ? site.zones : ["General"];
  const cols = 4;
  const cells = zones.map((z, i) => ({ z, x: 3 + (i % cols) * 49, y: 3 + Math.floor(i / cols) * 29, w: 47, h: 27 }));
  const at = (zone: string) => cells.find((c) => c.z === zone) ?? cells[0];
  return (
    <div className="relative border-b border-border bg-surface-sunken">
      <div className="absolute left-3 top-2 z-10 flex items-center gap-2 rounded-md bg-surface/90 px-2 py-1 text-xs backdrop-blur"><MapPin className="size-3.5 text-primary" />{site.name} · schematic</div>
      <svg viewBox="0 0 200 62" className="mt-9 h-56 w-full xl:h-64" role="img" aria-label={`Schematic map of ${site.name}`}>
        {cells.map((c) => (
          <g key={c.z}>
            <rect x={c.x} y={c.y} width={c.w} height={c.h} rx="1.5" fill="var(--surface)" stroke="var(--border-strong)" strokeWidth="0.25" />
            <text x={c.x + 1.5} y={c.y + 3.5} fontSize="2.6" fill="var(--text-muted)">{c.z}</text>
          </g>
        ))}
        {incidents.map((i) => {
          const c = at(i.zone);
          return (
            <g key={i.id} onClick={() => onSelect(i.id)} className="cursor-pointer">
              <circle cx={c.x + c.w / 2} cy={c.y + c.h / 2} r={selected === i.id ? 4.5 : 3.5} fill={i.priority === "critical" ? "var(--critical)" : i.priority === "urgent" ? "var(--warning)" : "var(--text-muted)"} opacity="0.18" />
              <circle cx={c.x + c.w / 2} cy={c.y + c.h / 2} r="1.6" fill={i.priority === "critical" ? "var(--critical)" : i.priority === "urgent" ? "var(--warning)" : "var(--text-muted)"} stroke="white" strokeWidth="0.4" />
            </g>
          );
        })}
        {staff.map((p) => {
          const c = at(p.zone === "Control" ? site.zones[0] : p.zone);
          const x = c.x + 3 + ((p.x / 100) * (c.w - 6)), y = c.y + 6 + ((p.y / 100) * (c.h - 9));
          return (
            <g key={p.id}>
              <circle cx={x} cy={y} r="1.3" fill={p.status === "needs-assistance" ? "var(--critical)" : p.kind === "Medical responder" ? "var(--success)" : "var(--primary)"} stroke="white" strokeWidth="0.3" />
              <text x={x + 1.8} y={y + 0.8} fontSize="1.9" fontFamily="var(--font-mono)" fill="var(--text-secondary)">{p.callsign}</text>
            </g>
          );
        })}
      </svg>
      <div className="absolute bottom-2 right-3 flex gap-3 rounded-md bg-surface/90 px-2 py-1 text-2xs text-fg-muted backdrop-blur">
        <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-primary" />Security</span>
        <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-success" />Medical</span>
        <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-warning" />Incident</span>
      </div>
    </div>
  );
}

function Timeline({ inc, onAdd }: { inc: Incident; onAdd: (t: string) => void }) {
  const [t, setT] = React.useState("");
  return (
    <div className="grid content-start gap-2">
      <h3 className="text-2xs font-semibold uppercase tracking-wide text-fg-muted">Log</h3>
      <div className="flex gap-2"><Input value={t} onChange={(e) => setT(e.target.value)} placeholder="Add log entry" onKeyDown={(e) => { if (e.key === "Enter" && t) { onAdd(t); setT(""); } }} /><Button size="icon" aria-label="Add log entry" disabled={!t} onClick={() => { onAdd(t); setT(""); }}><Plus /></Button></div>
      <ol className="grid max-h-72 overflow-y-auto rounded-[22px] bg-surface-raised shadow-xs">
        {[...inc.timeline].reverse().map((e, i) => (
          <li key={i} className="grid grid-cols-[48px_1fr] gap-2 border-b border-border px-3 py-2 text-sm last:border-0">
            <Timestamp iso={e.at} /><span>{e.text}<span className="block text-xs text-fg-muted">{e.by}</span></span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function ResourceBoard({ siteId, onAssign, canAssign }: { siteId: string; onAssign: (p: Person) => void; canAssign: boolean }) {
  const s = useVardren();
  const list = s.staff.filter((x) => siteId === "all" || x.siteId === siteId);
  const types = [...new Set(list.map((x) => x.kind))];
  const counts = (Object.keys(statusText) as ResourceStatus[]).map((k) => [k, list.filter((x) => x.status === k).length] as const).filter(([, n]) => n > 0);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-border p-2"><p className="px-1 text-sm font-semibold">Resources <span className="text-xs font-normal text-fg-muted">{list.length}</span></p>
        <div className="mt-1.5 flex flex-wrap gap-1 px-1">{counts.map(([k, n]) => <Badge key={k} tone={statusTone[k]}>{statusText[k]} {n}</Badge>)}</div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {types.map((t) => (
          <div key={t}>
            <p className="sticky top-0 bg-surface-sunken px-3 py-1 text-2xs font-semibold uppercase tracking-wide text-fg-muted">{t}</p>
            {list.filter((x) => x.kind === t).map((p) => (
              <div key={p.id} className={cn("group flex items-center gap-2 px-3 py-1.5", p.status === "needs-assistance" && "bg-critical-subtle")}>
                <StatusDot tone={statusTone[p.status]} label="" />
                <span className="w-14 font-mono text-xs font-semibold">{p.callsign}</span>
                <span className="min-w-0 flex-1 truncate text-sm">{p.name}<span className="block truncate text-xs text-fg-muted">{statusText[p.status]} · {p.zone}</span></span>
                {canAssign && p.status === "available" && <button onClick={() => onAssign(p)} className="rounded px-1.5 py-0.5 text-xs font-medium text-link opacity-0 hover:bg-surface-hover focus:opacity-100 group-hover:opacity-100">Assign</button>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Comms({ incRef }: { incRef?: string }) {
  return <div className="h-72 shrink-0 border-t border-border"><Messaging compact initialIncident={incRef} className="h-full rounded-none border-0" /></div>;
}

function AssignDialog({ open, onOpenChange, onAssign, siteId, exclude }: { open: boolean; onOpenChange: (o: boolean) => void; onAssign: (p: Person) => void; siteId?: string; exclude: string[] }) {
  const s = useVardren();
  const [kind, setKind] = React.useState<string>("All");
  const list = s.staff.filter((x) => !exclude.includes(x.name) && (kind === "All" || x.kind === kind)).sort((a, b) => Number(b.siteId === siteId) - Number(a.siteId === siteId) || Number(b.status === "available") - Number(a.status === "available"));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Assign resources</DialogTitle><DialogDescription>Assign more than one resource of any type. Nearest site shown first.</DialogDescription></DialogHeader>
        <div className="flex flex-wrap gap-1">{["All", ...new Set(s.staff.map((x) => x.kind))].map((k) => <button key={k} onClick={() => setKind(k)} className={cn("rounded-full border px-2.5 py-1 text-xs", kind === k ? "border-primary bg-primary-subtle" : "border-border")}>{k}</button>)}</div>
        <div className="max-h-80 divide-y divide-border overflow-y-auto rounded-lg border border-border">
          {list.map((p) => (
            <div key={p.id} className="flex items-center gap-2 px-3 py-2">
              <StatusDot tone={statusTone[p.status]} label="" /><span className="w-14 font-mono text-xs font-semibold">{p.callsign}</span>
              <span className="min-w-0 flex-1 text-sm">{p.name}<span className="block text-xs text-fg-muted">{p.kind} · {statusText[p.status]} · {D.sites.find((x) => x.id === p.siteId)?.code} {p.zone}</span></span>
              <Button size="sm" variant={p.status === "available" ? "primary" : "secondary"} onClick={() => onAssign(p)}><Check /> Assign</Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function NewIncidentDialog({ open, onOpenChange, onCreate }: { open: boolean; onOpenChange: (o: boolean) => void; onCreate: (i: Incident) => Promise<void> }) {
  const s=useVardren();
  const [title, setTitle] = React.useState("");
  const [cat, setCat] = React.useState<Incident["category"]>("Security");
  const [prio, setPrio] = React.useState<Incident["priority"]>("urgent");
  const [siteId, setSiteId] = React.useState(s.siteId);
  const site = D.sites.find((x) => x.id === siteId) ?? D.sites.find((x)=>x.id===s.siteId) ?? D.sites[0] ?? D.emptySite;
  const zones=site?.zones.length?site.zones:["General"];
  const [selectedZone, setZone] = React.useState("");
  const zone=zones.includes(selectedZone)?selectedZone:zones[0];
  const [saving,setSaving]=React.useState(false);
  const [disc, setDisc] = React.useState<Incident["discipline"]>("Security");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>New incident</DialogTitle><DialogDescription>Create from a call, radio message or CCTV. Officers can add detail on their device.</DialogDescription></DialogHeader>
        <Field label="What is happening?" required><Textarea rows={2} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category"><select className="h-10 w-full rounded-md border border-border bg-surface px-2 text-sm" value={cat} onChange={(e) => setCat(e.target.value as never)}>{Object.keys(D.incidentCategories).map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Discipline"><select className="h-10 w-full rounded-md border border-border bg-surface px-2 text-sm" value={disc} onChange={(e) => setDisc(e.target.value as never)}>{["Security", ...(dataSource!=="api"||s.preferences?.showSpecialistApps?["Medical","Event"]:[]), "Facilities", "Patrol"].map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Site"><select className="h-10 w-full rounded-md border border-border bg-surface px-2 text-sm" value={site?.id ?? ""} disabled={!site} onChange={(e) => { setSiteId(e.target.value); setZone(""); }}>{D.sites.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
          <Field label="Location"><select className="h-10 w-full rounded-md border border-border bg-surface px-2 text-sm" value={zone} onChange={(e) => setZone(e.target.value)}>{zones.map((z) => <option key={z}>{z}</option>)}</select></Field>
        </div>
        <Field label="Priority"><div className="flex gap-1.5">{(["routine", "urgent", "critical"] as const).map((p) => <button key={p} onClick={() => setPrio(p)} className={cn("h-9 flex-1 rounded-md border text-sm capitalize", prio === p ? (p === "critical" ? "border-critical bg-critical-subtle font-semibold" : "border-primary bg-primary-subtle font-semibold") : "border-border")}>{p}</button>)}</div></Field>
        <DialogFooter><Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={!title.trim() || !site} loading={saving} onClick={async () => {
          if(!site)return;
          setSaving(true);
          try {
          const ref = dataSource === "api" ? await services.references.allocate("INC", site.id) : nextRef(`INC-${site.code}-${new Date().getFullYear()}`);
          await onCreate({ id: ref, ref, category: cat, sub: D.incidentCategories[cat][0], title, priority: prio, siteId:site.id, zone, status: "open", state: "submitted", reportedAt: nowIso(), reportedBy: D.me.name, summary: title, assigned: [], linked: [], timeline: [{ at: nowIso(), text: "Created in Command", by: D.me.name }], discipline: disc });
          onOpenChange(false); setTitle(""); toast({ tone: "success", title: "Incident created", description: ref });
          } catch(error) {toast({tone:"critical",title:"Incident not created",description:error instanceof Error?error.message:"Please retry."});}
          finally {setSaving(false);}
        }}><Siren /> Create</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function HandoverDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const s = useVardren();
  const openInc = s.incidents.filter((i) => i.status !== "closed");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Control room handover</DialogTitle><DialogDescription>Outgoing controller P. Sandhu · generated from live state</DialogDescription></DialogHeader>
        <div className="grid gap-2 text-sm">
          <p className="font-semibold">{openInc.length} open incidents</p>
          <ul className="max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-fg-secondary">{openInc.map((i) => <li key={i.id}><Ref>{i.ref}</Ref> {i.title} ({i.priority}, {i.assigned.length} assigned)</li>)}</ul>
          <p className="font-semibold">Resources</p>
          <p className="text-fg-secondary">{s.staff.filter((x) => x.status === "available").length} available, {s.staff.filter((x) => ["assigned", "en-route", "on-scene"].includes(x.status)).length} committed, {s.staff.filter((x) => x.status === "needs-assistance").length} need assistance.</p>
          <Field label="Notes for incoming controller"><Textarea rows={3} defaultValue="Riverside Arena egress from 22:45. Police attending INC-RVA-2026-00412." /></Field>
        </div>
        <DialogFooter><Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={() => { s.log("Control handover", "CTRL-HND"); toast({ tone: "success", title: "Handover sent", description: "Incoming controller must accept before you sign off." }); onOpenChange(false); }}><ArrowRightLeft /> Send handover</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
