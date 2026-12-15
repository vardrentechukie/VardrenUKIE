"use client";
import * as React from "react";
import {
  AlertTriangle, Users, Clock, HeartPulse, Download, FileBarChart, Paperclip, Lock, Check, Plus, ArrowUpRight,
  FileLock2, ShieldCheck, X, Eye, BookOpenText, ListChecks,
} from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line, Legend } from "recharts";
import { cn } from "@/lib/utils";
import {toCsv} from "@/lib/csv";
import { ResponseReport } from "../communications/response-report";
import { portalNav, type PortalSection } from "@/components/shell/top-nav";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Ref, Timestamp } from "@/components/ui/ref";
import { PriorityBadge, InfoStatusBadge, RecordStateBadge, RestrictionBadge, StatusDot } from "@/components/ui/status";
import { DataTable, type Column } from "@/components/ui/data-table";
import { RecordHeader } from "@/components/patterns/record-header";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SearchField } from "@/components/ui/search-field";
import { EvidencePreview } from "@/components/patterns/evidence-preview";
import { Timeline } from "@/components/patterns/timeline";
import { RestrictedState, EmptyState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import { services, dataSource } from "@/services";
import { useVardren, D, R } from "../store";
import { FlagChips } from "../records/rms";
import { Occurrence } from "../mobile/ops";
import { Messaging, requestIncidentChat, takeIncidentChat } from "../chat/messaging";
import { IntelDialog, isExpired, useIntelDecision } from "../intel/intel-form";
import { CommandApp } from "../command/command";
import { AdminApp } from "./admin";
import { CodesApp } from "./codes";
import { InsightsApp } from "./insights";
import { RegistersApp, requestRegisterTab } from "../registers/registers-app";
import { SuiteWorkspace } from "../suite/workspace";
import type { Incident, Intel } from "@/services/mock/data/ops";

export function PortalApp() {
  const s = useVardren();
  const visible=portalNav.filter((section)=>{
    if(dataSource!=="api"||section==="Overview")return true;
    if(section==="Incidents")return s.can("ops.core")&&!s.disabledApps.has("incidents");
    if(section==="Daily occurrence")return s.can("ops.core")&&!s.disabledApps.has("occurrence-book");
    if(section==="Intelligence")return s.can("intel.read")&&!s.disabledApps.has("intel");
    if(section==="Communications")return s.can("ops.core")&&!s.disabledApps.has("comms");
    if(section==="Codes")return s.can("ops.core");
    if(section==="Insights")return s.can("ops.supervise")||s.can("command");
    if(section==="Control"||section==="Records")return s.can("ops.core")||s.can("command");
    return s.can("admin");
  });
  const navKey=visible.join("|");
  React.useEffect(()=>{if(!visible.includes(s.portalSection))s.setPortalSection("Overview");},[navKey,s.portalSection,s.setPortalSection]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex h-full flex-col">
      <SuiteWorkspace chrome={{ siteSlot: D.sites.length > 1 ? <select aria-label="Site" value={s.siteId} onChange={(event) => s.setSiteId(event.target.value)} className="hidden h-8 max-w-48 rounded-md border border-border bg-surface px-2 text-xs md:block">{D.sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select> : null, unread: s.notifications.filter((item)=>!item.read).length, onNotifications: ()=>{s.setSurface("mobile");s.nav.reset("activity");}, onProfile: ()=>{s.setSurface("mobile");s.nav.reset("profile");}, onSignOut: async()=>{try{await s.flushWrites();await services.session.signOut();window.location.reload();}catch(error){toast({tone:"critical",title:"Sign-out failed",description:error instanceof Error?error.message:"Retry sync first."});}} }} openMobile={(screen) => { s.setSurface("mobile"); s.nav.reset(screen as never); }} renderLegacy={(section, tab) => <LegacySection section={section as PortalSection} tab={tab} />} />
    </div>
  );
}

/** An existing module shown inside one of the suite applications. */
function LegacySection({ section, tab }: { section: PortalSection; tab?: string }) {
  const s = useVardren();
  const setSection = s.setPortalSection;
  React.useEffect(() => { if (tab && (section === "Control" || section === "Records")) requestRegisterTab(tab); setSection(section); }, [section, tab, setSection]);
  return (
    <div className="min-w-0">
      {section === "Overview" && <Overview />}
      {section === "Incidents" && <Incidents />}
      {section === "Daily occurrence" && <div className="mx-auto max-w-5xl"><Occurrence portal/></div>}
      {section === "Intelligence" && <Intelligence />}
      {section === "Communications" && <Connect />}
      {section === "Control" && <RegistersApp group="control" />}
      {section === "Records" && <RegistersApp group="records" />}
      {section === "Insights" && <InsightsApp />}
      {section === "Codes" && <CodesApp />}
      {section === "Administration" && <AdminApp />}
    </div>
  );
}

function Page({ title, sub, actions, children }: { title: string; sub?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-[1600px] gap-4 p-3 sm:p-5 lg:px-8 lg:py-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4"><div><h1 className="text-xl font-semibold tracking-tight">{title}</h1>{sub && <p className="text-sm text-fg-secondary">{sub}</p>}</div>{actions && <div className="flex gap-2">{actions}</div>}</div>
      {children}
    </div>
  );
}
function Panel({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <section className={cn("grid content-start gap-3 rounded-xl border border-border bg-surface p-4 shadow-xs sm:p-5", className)}><div className="flex items-center justify-between"><h2 className="text-base font-semibold">{title}</h2>{action}</div>{children}</section>;
}
const tip = { contentStyle: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }, cursor: { fill: "var(--surface-hover)" } };
const axis = { tick: { fontSize: 11, fill: "var(--text-muted)" }, stroke: "var(--border)" };

/* ---------- Overview ---------- */

function SecurityOverview(){
  const s=useVardren();
  const open=s.incidents.filter((item)=>item.status!=="closed");
  const critical=open.filter((item)=>item.priority==="critical"||item.priority==="urgent");
  const pending=s.tasks.filter((item)=>!item.done);
  const today=new Date().toLocaleDateString("en-GB");
  const daily=s.occurrences.filter((item)=>new Date(item.at).toLocaleDateString("en-GB")===today);
  const review=s.incidents.filter((item)=>item.status==="awaiting-review"||item.state==="in-review");
  const siteOf=(id:string)=>D.sites.find((site)=>site.id===id)?.name??"";
  const stats=[
    {label:"Open incidents",value:open.length,detail:`${critical.length} urgent or critical`,Icon:AlertTriangle,go:"Incidents" as PortalSection,tone:critical.length?"text-critical":"text-fg"},
    {label:"Awaiting review",value:review.length,detail:"Reports needing a decision",Icon:Eye,go:"Incidents" as PortalSection,tone:"text-fg"},
    {label:"Outstanding tasks",value:pending.length,detail:"Across your sites",Icon:ListChecks,go:"Control" as PortalSection,tone:"text-fg"},
    {label:"Occurrences today",value:daily.length,detail:"In the daily occurrence book",Icon:BookOpenText,go:"Daily occurrence" as PortalSection,tone:"text-fg"},
  ];
  const attention=[...critical,...review.filter((item)=>!critical.includes(item))].slice(0,6);
  return <Page title="Home" sub={`${D.ORG.name} · ${new Date().toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}`} actions={<><Button variant="secondary" onClick={()=>s.setPortalSection("Daily occurrence")}><BookOpenText/>Occurrence book</Button><Button onClick={()=>s.setPortalSection("Incidents")}><AlertTriangle/>Incidents</Button></>}>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{stats.map(({label,value,detail,Icon,go,tone})=><button key={label} type="button" onClick={()=>s.setPortalSection(go)} className="grid gap-1 rounded-lg border border-border bg-surface p-4 text-left hover:border-primary"><span className="flex items-center justify-between text-xs font-medium text-fg-secondary">{label}<Icon className="size-4 text-fg-muted"/></span><span className={cn("text-3xl font-semibold tabular",tone)}>{value}</span><span className="text-xs text-fg-muted">{detail}</span></button>)}</div>
    <div className="grid gap-4 xl:grid-cols-3">
      <Panel title="Needs your attention" className="xl:col-span-2" action={<Button size="sm" variant="ghost" onClick={()=>s.setPortalSection("Incidents")}>View all</Button>}>
        {attention.length?<ul className="divide-y divide-border">{attention.map((item)=><li key={item.id}><button type="button" onClick={()=>s.setPortalSection("Incidents")} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-surface-hover"><PriorityBadge priority={item.priority}/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{item.title}</span><span className="block truncate text-xs text-fg-muted">{siteOf(item.siteId)} · {item.zone}</span></span><Ref>{item.ref}</Ref><Timestamp iso={item.reportedAt}/></button></li>)}</ul>:<EmptyState title="Nothing needs attention" body="Urgent incidents and reports awaiting review will appear here."/>}
      </Panel>
      <Panel title="Open tasks" action={<Button size="sm" variant="ghost" onClick={()=>s.setPortalSection("Control")}>Control</Button>}>
        {pending.length?<ul className="grid gap-2">{pending.slice(0,6).map((item)=><li key={item.id} className="flex items-start gap-2 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-fg-muted"/><span className="min-w-0"><span className="block">{item.title}</span><span className="text-xs text-fg-muted">Due <Timestamp iso={item.due}/></span></span></li>)}</ul>:<p className="text-sm text-fg-muted">All tasks complete.</p>}
      </Panel>
    </div>
    <Panel title="Latest in the occurrence book" action={<Button size="sm" variant="ghost" onClick={()=>s.setPortalSection("Daily occurrence")}>Open book</Button>}>
      {s.occurrences.length?<ul className="divide-y divide-border">{[...s.occurrences].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,6).map((item)=><li key={item.id} className="flex items-start gap-3 py-2 text-sm"><Timestamp iso={item.at} withDate/><span className="min-w-0 flex-1 line-clamp-2">{item.text}</span><span className="text-xs text-fg-muted">{item.by}</span></li>)}</ul>:<EmptyState title="No entries yet" body="Entries made in the occurrence book appear here."/>}
    </Panel>
  </Page>;
}

function Overview() { return <SecurityOverview />; }

/* ---------- Incidents ---------- */
function downloadCsv(name: string, rows: unknown[][]) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} aria-pressed={active} className={cn("rounded-full border px-3 py-1 text-sm font-medium", active ? "border-primary bg-primary-subtle text-primary-subtle-foreground" : "border-border text-fg-secondary hover:bg-surface-hover")}>{children}</button>;
}
function Incidents() {
  const s = useVardren();
  const [q, setQ] = React.useState("");
  const [view, setView] = React.useState<"all" | "open" | "review" | "closed">("open");
  const [urgentOnly, setUrgentOnly] = React.useState(false);
  const [sel, setSel] = React.useState<Incident | null>(null);
  React.useEffect(() => {
    const open = (event: Event) => { const ref = String((event as CustomEvent).detail ?? ""); const found = s.incidents.find((i) => i.ref === ref); if (found) setSel(found); };
    window.addEventListener("vardren:open-incident", open);
    return () => window.removeEventListener("vardren:open-incident", open);
  }, [s.incidents]);
  const [siteF, setSiteF] = React.useState("");
  const [catF, setCatF] = React.useState("");
  const [hidden, setHidden] = React.useState<string[]>([]);
  const [saved, setSaved] = React.useState<{ name: string; q: string; view: "all" | "open" | "review" | "closed"; urgentOnly: boolean; siteF: string; catF: string; hidden: string[] }[]>([]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reads saved views from localStorage after hydration so server and client render the same
  React.useEffect(() => { try { const raw = JSON.parse(window.localStorage.getItem("vardren.incident-views") ?? "[]"); if (Array.isArray(raw)) setSaved(raw); } catch { /* views are a convenience */ } }, []);
  const persistViews = (next: typeof saved) => { setSaved(next); try { window.localStorage.setItem("vardren.incident-views", JSON.stringify(next.slice(0, 12))); } catch { /* storage unavailable */ } };
  const categories = [...new Set(s.incidents.map((i) => i.category))].sort();
  const counts = { all: s.incidents.length, open: s.incidents.filter((i) => i.status !== "closed").length, review: s.incidents.filter((i) => i.status === "awaiting-review" || i.state === "in-review").length, closed: s.incidents.filter((i) => i.status === "closed").length };
  const rows = s.incidents.filter((i) => {
    if (view === "open" && i.status === "closed") return false;
    if (view === "closed" && i.status !== "closed") return false;
    if (view === "review" && !(i.status === "awaiting-review" || i.state === "in-review")) return false;
    if (urgentOnly && i.priority === "routine") return false;
    if (siteF && i.siteId !== siteF) return false;
    if (catF && i.category !== catF) return false;
    return `${i.title} ${i.ref} ${i.category} ${i.sub} ${i.reportedBy} ${i.summary}`.toLowerCase().includes(q.trim().toLowerCase());
  });
  const siteName = (id: string) => D.sites.find((x) => x.id === id);
  const cols: Column<Incident>[] = [
    { key: "ref", header: "Reference", cell: (r) => <Ref>{r.ref}</Ref>, sortValue: (r) => r.ref },
    { key: "title", header: "Incident", cell: (r) => <span className="font-medium">{r.title}</span>, sortValue: (r) => r.title },
    { key: "cat", header: "Category", cell: (r) => `${r.category} · ${r.sub}`, sortValue: (r) => r.category },
    { key: "site", header: "Site", cell: (r) => siteName(r.siteId)?.code, sortValue: (r) => r.siteId },
    { key: "p", header: "Priority", cell: (r) => <PriorityBadge priority={r.priority} />, sortValue: (r) => ({ critical: 0, urgent: 1, routine: 2 })[r.priority] },
    { key: "state", header: "Report", cell: (r) => <RecordStateBadge state={r.state === "returned" ? "in-review" : r.state === "closed" ? "approved" : r.state} />, sortValue: (r) => r.state },
    { key: "at", header: "Reported", cell: (r) => <Timestamp iso={r.reportedAt} withDate />, sortValue: (r) => r.reportedAt },
  ];
  const shownCols = cols.filter((column) => !hidden.includes(column.key));
  const exportRows = () => {
    if (!rows.length) { toast({ tone: "warning", title: "Nothing to export", description: "Change the filters to include at least one incident." }); return; }
    downloadCsv(`incidents-${new Date().toISOString().slice(0, 10)}.csv`, [["Reference", "Title", "Category", "Sub-category", "Site", "Zone", "Priority", "Status", "Report state", "Reported at", "Reported by", "Assigned", "Police reference", "Summary"],
      ...rows.map((i) => [i.ref, i.title, i.category, i.sub, siteName(i.siteId)?.name ?? "", i.zone, i.priority, i.status, i.state, i.reportedAt, i.reportedBy, i.assigned.join("; "), i.police ?? "", i.summary])]);
    s.log("Incident register exported", `${rows.length} incidents`);
    toast({ tone: "success", title: "Export ready", description: `${rows.length} incident${rows.length === 1 ? "" : "s"} saved as CSV. The export is recorded in the audit log.` });
  };
  const channel = sel ? D.channels.find((c) => c.incident === sel.ref) : undefined;
  const [wide, setWide] = React.useState(false);
  React.useEffect(() => { const query = window.matchMedia("(min-width: 1280px)"); const update = () => setWide(query.matches); update(); query.addEventListener("change", update); return () => query.removeEventListener("change", update); }, []);
  const detail = sel ? (
    <div className="grid gap-4 p-4">
            <div className="flex flex-wrap gap-1.5"><PriorityBadge priority={sel.priority} /><Badge tone="outline">{sel.category} · {sel.sub}</Badge><Badge tone="outline">{sel.status.replace("-", " ")}</Badge></div>
            <p className="whitespace-pre-wrap text-sm">{sel.summary}</p>
            <dl className="grid grid-cols-[120px_1fr] gap-y-2 text-sm"><dt className="text-fg-muted">Site</dt><dd>{siteName(sel.siteId)?.name} · {sel.zone}</dd><dt className="text-fg-muted">Reported by</dt><dd>{sel.reportedBy}</dd><dt className="text-fg-muted">Assigned</dt><dd>{sel.assigned.join(", ") || "Nobody yet"}</dd>{sel.police && <><dt className="text-fg-muted">Police ref</dt><dd className="font-mono text-[13px]">{sel.police}</dd></>}</dl>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => { s.setSurface("mobile"); s.nav.reset("home"); s.nav.push("incident", { id: sel.id }); }}><ArrowUpRight /> Open full record</Button>
              {(channel || dataSource === "api") && <Button size="sm" variant="secondary" onClick={() => { if (dataSource === "api") requestIncidentChat(sel.ref); setSel(null); s.setPortalSection("Communications"); }}>Open incident channel</Button>}
            </div>
            {sel.linked.length > 0 && <div><p className="mb-2 text-sm font-semibold">Linked records</p>
              <ul className="divide-y divide-border rounded-lg border border-border text-sm">{sel.linked.map((l) => {
                const blocked = l.requires && !s.can(l.requires);
                return <li key={l.id} className="flex items-center gap-2 px-3 py-2">{blocked ? <Lock className="size-4 text-fg-muted" /> : <Check className="size-4 text-success" />}<span className="min-w-0 flex-1 truncate">{blocked && l.access === "medical" ? "Restricted record" : l.title}</span><Ref>{l.ref}</Ref></li>;
              })}</ul>
              <p className="mt-1.5 text-xs text-fg-muted">Each linked record keeps its own permissions.</p>
            </div>}
            <div><p className="mb-2 text-sm font-semibold">Timeline</p><Timeline items={sel.timeline.map((t, i) => ({ id: String(i), at: t.at, title: t.text, body: t.by }))} /></div>
          </div>
  ) : null;
  return (
    <Page title="Incidents" sub="Every incident reported across your sites" actions={<Button variant="secondary" onClick={exportRows}><Download /> Export CSV</Button>}>
      <div className="grid gap-3 sm:grid-cols-3">
        {[["Open", counts.open, AlertTriangle], ["Awaiting review", counts.review, Eye], ["Closed", counts.closed, Check]].map(([label, value, Icon]) => { const I = Icon as React.ElementType; return <div key={label as string} className="flex items-center justify-between rounded-lg border border-border bg-surface p-4"><span className="text-sm text-fg-secondary">{label as string}</span><span className="flex items-center gap-2 text-2xl font-semibold tabular"><I className="size-5 text-fg-muted" />{value as number}</span></div>; })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full max-w-sm"><SearchField value={q} onValueChange={setQ} placeholder="Search reference, title, category or officer" /></div>
        {(["open", "review", "closed", "all"] as const).map((key) => <Chip key={key} active={view === key} onClick={() => setView(key)}>{{ open: "Open", review: "Awaiting review", closed: "Closed", all: "All" }[key]} <span className="text-fg-muted">{counts[key]}</span></Chip>)}
        <Chip active={urgentOnly} onClick={() => setUrgentOnly((v) => !v)}>Urgent and critical only</Chip>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select aria-label="Filter by site" value={siteF} onChange={(event) => setSiteF(event.target.value)} className="h-9 rounded-md border border-border bg-surface px-2"><option value="">All sites</option>{D.sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select>
        <select aria-label="Filter by category" value={catF} onChange={(event) => setCatF(event.target.value)} className="h-9 rounded-md border border-border bg-surface px-2"><option value="">All categories</option>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select>
        <details className="relative"><summary className="flex h-9 cursor-pointer list-none items-center rounded-md border border-border bg-surface px-3">Columns</summary>
          <div className="absolute z-10 mt-1 grid min-w-44 gap-1 rounded-md border border-border bg-surface p-2 shadow-md">{cols.map((column) => <label key={column.key} className="flex items-center gap-2"><input type="checkbox" checked={!hidden.includes(column.key)} disabled={column.key === "ref"} onChange={() => setHidden((current) => current.includes(column.key) ? current.filter((key) => key !== column.key) : [...current, column.key])} />{column.header}</label>)}</div></details>
        <select aria-label="Saved views" value="" onChange={(event) => { const chosen = saved.find((item) => item.name === event.target.value); if (chosen) { setQ(chosen.q); setView(chosen.view); setUrgentOnly(chosen.urgentOnly); setSiteF(chosen.siteF); setCatF(chosen.catF); setHidden(chosen.hidden); } }} className="h-9 rounded-md border border-border bg-surface px-2"><option value="">Saved views{saved.length ? ` (${saved.length})` : ""}</option>{saved.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</select>
        <Button size="sm" variant="secondary" onClick={() => { const name = window.prompt("Name this view"); if (name?.trim()) persistViews([{ name: name.trim().slice(0, 40), q, view, urgentOnly, siteF, catF, hidden }, ...saved.filter((item) => item.name !== name.trim())]); }}>Save view</Button>
        {saved.length > 0 && <Button size="sm" variant="ghost" onClick={() => { const name = window.prompt("Delete which saved view?"); if (name) persistViews(saved.filter((item) => item.name !== name.trim())); }}>Delete view</Button>}
      </div>
      {rows.length === 0 ? <EmptyState title={s.incidents.length ? "No incidents match" : "No incidents yet"} body={s.incidents.length ? "Try a different search or filter." : "Incidents reported from Vardren Mobile appear here as soon as they are saved."} /> : <div className={cn("grid items-start gap-4", wide && sel && "grid-cols-[minmax(0,1fr)_420px]")}><DataTable columns={shownCols} rows={rows} pageSize={10} onRowClick={setSel} activeId={sel?.id} />{wide && sel && <aside aria-label="Incident detail" className="sticky top-4 max-h-[calc(100dvh-8rem)] overflow-y-auto rounded-lg border border-border bg-surface"><RecordHeader kind="Incident" reference={sel.ref} title={sel.title} onClose={() => setSel(null)} actions={[{ label: "Open full record", run: () => { s.setSurface("mobile"); s.nav.reset("home"); s.nav.push("incident", { id: sel.id }); } }]} />{detail}</aside>}</div>}
      {!wide && <Drawer open={!!sel} onOpenChange={(o) => !o && setSel(null)}>
        <DrawerContent side="right" title={sel?.title ?? ""} description={sel?.ref}>
          {sel && detail}
        </DrawerContent>
      </Drawer>}
    </Page>
  );
}

/* ---------- Intelligence ---------- */
function Intelligence() {
  const s = useVardren();
  const decide = useIntelDecision();
  const [q, setQ] = React.useState("");
  const [view, setView] = React.useState<"feed" | "alerts" | "pending" | "all">("feed");
  const [selId, setSelId] = React.useState<string | null>(null);
  const [newOpen, setNewOpen] = React.useState(false);
  const approver = s.can("intel.approve");
  const visible = s.intel.filter((item) => !item.restricted || s.can("ops.supervise"));
  const pending = visible.filter((item) => item.status === "pending");
  const rows = visible.filter((item) => {
    if (view === "feed" && !(item.status === "approved" && !isExpired(item))) return false;
    if (view === "alerts" && !(item.kind === "Operational alert" && item.status === "approved" && !isExpired(item))) return false;
    if (view === "pending" && item.status !== "pending") return false;
    if (view === "all" && item.status === "rejected" && !approver) return false;
    return `${item.title} ${item.ref} ${item.body} ${item.source} ${item.kind}`.toLowerCase().includes(q.trim().toLowerCase());
  }).sort((a, b) => b.at.localeCompare(a.at));
  const sel = s.intel.find((item) => item.id === selId) ?? null;
  const cols: Column<Intel>[] = [
    { key: "ref", header: "Reference", cell: (r) => <Ref>{r.ref}</Ref>, sortValue: (r) => r.ref },
    { key: "title", header: "Title", cell: (r) => <span className="flex items-center gap-1.5 font-medium">{r.restricted && <FileLock2 className="size-3.5 text-fg-muted" />}{r.title}</span>, sortValue: (r) => r.title },
    { key: "kind", header: "Type", cell: (r) => r.kind, sortValue: (r) => r.kind },
    { key: "grade", header: "Grade", cell: (r) => <span className="font-mono">{r.grade}</span> },
    { key: "info", header: "Basis", cell: (r) => <InfoStatusBadge status={r.info} /> },
    { key: "status", header: "Status", cell: (r) => <Badge tone={r.status === "approved" ? (isExpired(r) ? "neutral" : "success") : r.status === "pending" ? "warning" : "neutral"}>{r.status === "approved" && isExpired(r) ? "expired" : r.status}</Badge>, sortValue: (r) => r.status },
    { key: "exp", header: "Review / expiry", cell: (r) => <span className="font-mono text-[13px]">{r.expires}</span>, sortValue: (r) => r.expires },
  ];
  const [wide, setWide] = React.useState(false);
  React.useEffect(() => { const query = window.matchMedia("(min-width: 1280px)"); const update = () => setWide(query.matches); update(); query.addEventListener("change", update); return () => query.removeEventListener("change", update); }, []);
  const detail = sel ? (
    <div className="grid gap-4 p-4 text-sm">
            <div className="flex flex-wrap gap-1.5"><InfoStatusBadge status={sel.info} /><Badge tone="outline">Grade {sel.grade}</Badge>{sel.restricted && <RestrictionBadge level="restricted" />}{isExpired(sel) && <Badge tone="neutral">Past review date</Badge>}</div>
            <p className="whitespace-pre-wrap">{sel.body}</p>
            <dl className="grid grid-cols-[110px_1fr] gap-y-2"><dt className="text-fg-muted">Source</dt><dd>{sel.source}</dd><dt className="text-fg-muted">Distribution</dt><dd>{sel.distribution}</dd><dt className="text-fg-muted">Recorded</dt><dd><Timestamp iso={sel.at} withDate /></dd><dt className="text-fg-muted">Review by</dt><dd>{sel.expires}</dd></dl>
            {sel.status === "pending" && (approver ? <div className="flex gap-2"><Button onClick={() => decide(sel, "approved")}><Check /> Approve</Button><Button variant="secondary" onClick={() => decide(sel, "rejected")}>Reject</Button></div> : <p className="rounded-lg bg-surface-sunken p-3 text-fg-secondary">Waiting for an approver to review this report.</p>)}
          </div>
  ) : null;
  return (
    <Page title="Intelligence" sub="Reports, alerts and briefings. Grading follows your organisation's handling code." actions={s.can("intel.write") ? <Button onClick={() => setNewOpen(true)}><Plus /> New intelligence</Button> : undefined}>
      <IntelDialog open={newOpen} onOpenChange={setNewOpen} onCreated={(item) => { setView(item.status === "pending" ? "pending" : "feed"); setSelId(item.id); }} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full max-w-sm"><SearchField value={q} onValueChange={setQ} placeholder="Search title, reference, source or text" /></div>
        <Chip active={view === "feed"} onClick={() => setView("feed")}>Current feed</Chip>
        <Chip active={view === "alerts"} onClick={() => setView("alerts")}>Alerts</Chip>
        {(approver || pending.length > 0) && <Chip active={view === "pending"} onClick={() => setView("pending")}>Pending approval <span className="text-fg-muted">{pending.length}</span></Chip>}
        <Chip active={view === "all"} onClick={() => setView("all")}>Everything</Chip>
      </div>
      {rows.length === 0 ? <EmptyState title="No intelligence here" body={s.intel.length ? "Nothing matches this view. Try another tab or search." : s.can("intel.write") ? "Create the first report with New intelligence." : "Approved intelligence for your sites will appear here."} /> : <div className={cn("grid items-start gap-4", wide && sel && "grid-cols-[minmax(0,1fr)_420px]")}><DataTable columns={cols} rows={rows} pageSize={10} onRowClick={(row) => setSelId(row.id)} activeId={sel?.id} />{wide && sel && <aside aria-label="Intelligence detail" className="sticky top-4 max-h-[calc(100dvh-8rem)] overflow-y-auto rounded-lg border border-border bg-surface"><RecordHeader kind={sel.kind} reference={sel.ref} title={sel.title} onClose={() => setSelId(null)} />{detail}</aside>}</div>}
      {!wide && <Drawer open={!!sel} onOpenChange={(o) => !o && setSelId(null)}>
        <DrawerContent side="right" title={sel?.title ?? ""} description={sel ? `${sel.kind} · ${sel.ref}` : ""}>
          {sel && detail}
        </DrawerContent>
      </Drawer>}
    </Page>
  );
}

/* ---------- Connect ---------- */
function Connect() {
  const s = useVardren();
  const [tab, setTab] = React.useState<"chat" | "response">("chat");
  const [incident] = React.useState(takeIncidentChat);
  if (dataSource === "api" || !(s.can("ops.supervise") || s.can("command"))) return <Messaging className="h-full" initialIncident={incident} />;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div role="tablist" className="flex gap-1 border-b border-border bg-surface px-3 pt-2">
        {([["chat", "Chat"], ["response", "Response times"]] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`border-b-2 px-3 py-2 text-sm font-medium ${tab === id ? "border-primary text-primary" : "border-transparent text-fg-muted hover:text-fg"}`}>{label}</button>)}
      </div>
      <div className={tab === "chat" ? "min-h-0 flex-1" : "min-h-0 flex-1 overflow-y-auto"}>{tab === "chat" ? <Messaging className="h-full" /> : <ResponseReport />}</div>
    </div>
  );
}

export type { PortalSection };
