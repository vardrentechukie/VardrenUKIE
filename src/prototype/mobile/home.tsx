"use client";
import * as React from "react";
import { AlertTriangle, MessagesSquare, NotebookPen, Radar, ChevronRight, Pencil, Clock3, LayoutGrid, Check, Search as SearchIcon, History, X, FileLock2, Building2, ShieldCheck, Smartphone, LogOut, Lock, Moon, Sun, Wifi, WifiOff, RefreshCw, AlertCircle, UserRound, GitMerge, FolderOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Ref, Timestamp } from "@/components/ui/ref";
import { PriorityBadge, InfoStatusBadge, SyncBadge, StatusDot, RestrictionBadge } from "@/components/ui/status";
import { SearchField } from "@/components/ui/search-field";
import { EmergencyAssist } from "@/components/patterns/emergency-button";
import { EmptyState } from "@/components/patterns/states";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useTheme } from "@/components/providers/theme-provider";
import { catalogue, groupNames, type AppGroup } from "@/config/catalogue";
import { roles } from "@/config/roles";
import { environments } from "@/config/environments";
import { services, dataSource } from "@/services";
import { toast } from "@/components/ui/toast";
import { AccountSecurity } from "../account-security";
import { useChatUnread } from "../chat/use-unread";
import { useVardren, D } from "../store";
import { EndShiftDialog } from "./shift";
import { Body, SectionTitle, Group, ListRow, ScreenHeader, Chips, KV } from "./kit";
import { ClockCard } from "./field";

/* ================= HOME ================= */
export function Home() {
  const liveUnread = useChatUnread();
  const s = useVardren();
  const mySiteIncidents = s.incidents.filter((i) => i.siteId === s.siteId && i.status !== "closed");
  const alerts = s.intel.filter((x) => x.status === "approved" && x.kind !== "Site information");
  const [endOpen, setEndOpen] = React.useState(false);
  const [activeShift,setActiveShift]=React.useState<import("@/domain/types").Shift | null>(null);
  const [shiftStatus,setShiftStatus]=React.useState("Loading…");
  React.useEffect(()=>{if(dataSource!=="api")return;let active=true;void services.session.currentShift().then((value)=>{if(active){setActiveShift(value);setShiftStatus("");}}).catch((error)=>{if(active){setActiveShift(null);setShiftStatus(error instanceof Error&&error.message==="No active or scheduled shift was found."?"Not scheduled":"Unavailable");}});return()=>{active=false;};},[s.backendIdentity]);
  return (
    <Body className="gap-5">
      <EndShiftDialog open={endOpen} onOpenChange={setEndOpen} />
      {/* Officer and shift */}
      <section className="rounded-lg border border-border bg-surface">
        <div className="flex items-center gap-3 p-3.5">
          <Avatar name={D.me.name} size={44} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{D.me.name}</p>
            <p className="text-xs text-fg-muted"><Ref>{D.me.collar}</Ref> · {s.role.name}</p>
          </div>
          <DutyToggle />
        </div>
        <div className="grid grid-cols-3 divide-x divide-border border-t border-border text-center">
          <div className="p-2.5"><p className="text-2xs uppercase tracking-wide text-fg-muted">{s.terms.shift}</p><p className="font-mono text-sm">{dataSource==="api"?(activeShift?`${new Date(activeShift.start).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}–${new Date(activeShift.end).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}`:shiftStatus):"07:00–19:00"}</p></div>
          <div className="p-2.5"><p className="text-2xs uppercase tracking-wide text-fg-muted">{s.terms.site}</p><p className="truncate text-sm font-medium">{s.site.code}</p></div>
          <div className="p-2.5"><p className="text-2xs uppercase tracking-wide text-fg-muted">Callsign</p><p className="font-mono text-sm">{dataSource==="api"?(D.me.collar||"Not assigned"):"Q1"}</p></div>
        </div>
        <div className="grid grid-cols-2 divide-x divide-border border-t border-border text-sm">
          <button onClick={() => s.nav.push("shift")} className="flex items-center justify-center gap-1.5 p-2.5 font-medium text-link hover:bg-surface-hover"><FolderOpen className="size-4" /> Shift folder</button>
          <button onClick={() => setEndOpen(true)} disabled={s.duty === "off-duty"} className="flex items-center justify-center gap-1.5 p-2.5 font-medium text-fg-secondary hover:bg-surface-hover disabled:opacity-50"><LogOut className="size-4" /> {s.duty === "off-duty" ? `${s.terms.shift} ended` : `End ${s.terms.shift.toLowerCase()}`}</button>
        </div>
      </section>

      <button onClick={() => s.nav.push("incident-new")} className="flex min-h-14 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-base font-semibold text-primary-foreground active:bg-primary-hover"><AlertTriangle className="size-4" /> Report {s.terms.incident.toLowerCase()}</button>

      {/* Counters */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "Shift folder", n: s.unfinished.length, Icon: FolderOpen, go: () => s.nav.push("shift"), sub: "to finish", warn: s.unfinished.length > 0 },
          { label: "Unread chat", n: dataSource === "api" ? liveUnread : D.channels.filter((c) => !c.restricted || s.can("ops.supervise") || s.can("command")).reduce((sum, c) => sum + c.unread, 0), Icon: MessagesSquare, go: () => s.nav.push("comms"), warn: false },
          { label: `Active ${s.terms.incidents.toLowerCase()}`, n: mySiteIncidents.length, Icon: AlertTriangle, go: () => s.nav.push("incidents") },
        ].map(({ label, n, Icon, go, sub, warn }: { label: string; n: number; Icon: React.ElementType; go: () => void; sub?: string; warn?: boolean }) => (
          <button key={label} onClick={go} className={cn("rounded-lg border bg-surface p-3 text-left hover:border-border-strong", warn ? "border-warning" : "border-border")}>
            <Icon className={cn("size-4", warn ? "text-warning-text" : "text-fg-muted")} />
            <p className="mt-1.5 text-xl font-semibold tabular">{n}</p>
            <p className="truncate text-xs text-fg-secondary">{label}{sub ? ` ${sub}` : ""}</p>
          </button>
        ))}
      </div>

      {/* Intelligence alerts */}
      {s.can("intel.read") && alerts.length > 0 && (
        <button onClick={() => s.nav.push("intel-detail", { id: alerts[0].id })} className="flex items-start gap-3 rounded-lg border border-primary/30 bg-primary-subtle p-3 text-left">
          <Radar className="mt-0.5 size-5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="text-2xs font-semibold uppercase tracking-wide text-primary-subtle-foreground">{alerts[0].kind} · {alerts.length} active</span>
            <span className="block font-medium text-fg">{alerts[0].title}</span>
            <span className="block text-xs text-fg-secondary">Expires {alerts[0].expires} · {alerts[0].distribution}</span>
          </span>
          <ChevronRight className="mt-1 size-4 text-fg-muted" />
        </button>
      )}

      {/* App grid */}
      <section className="grid gap-2">
        <SectionTitle action={<button onClick={() => s.nav.push("launcher")} className="inline-flex min-h-8 items-center gap-1 text-sm font-medium text-link"><LayoutGrid className="size-4" /> All apps</button>}>Applications</SectionTitle>
        <AppTiles ids={s.favs} />
        {s.hiddenCount > 0 && <p className="text-xs text-fg-muted">{s.hiddenCount} applications are hidden by your role or organisation settings.</p>}
      </section>

      {/* Active incidents */}
      <section className="grid gap-2">
        <SectionTitle action={<button onClick={() => s.nav.push("incidents")} className="text-sm font-medium text-link">View all</button>}>Active {s.terms.incidents.toLowerCase()} · {s.site.code}</SectionTitle>
        {mySiteIncidents.length ? (
          <Group>
            {mySiteIncidents.slice(0, 3).map((i) => (
              <ListRow key={i.id} icon={AlertTriangle} tone={i.priority === "critical" ? "critical" : i.priority === "urgent" ? "warning" : undefined}
                title={i.title} meta={<><Ref>{i.ref}</Ref> · <Timestamp iso={i.reportedAt} /></>} right={<PriorityBadge priority={i.priority} />} onClick={() => s.nav.push("incident", { id: i.id })} />
            ))}
          </Group>
        ) : <EmptyState title={`No active ${s.terms.incidents.toLowerCase()}`} body={`Nothing open at ${s.site.name}.`} />}
      </section>

      {/* Recent notebook */}
      <section className="grid gap-2">
        <SectionTitle action={<button onClick={() => s.nav.push("notebook")} className="text-sm font-medium text-link">Open notebook</button>}>Recent notebook entries</SectionTitle>
        <Group>
          {s.notebook.slice(-3).reverse().map((n) => (
            <ListRow key={n.id} icon={NotebookPen} title={n.text} meta={<><Ref>{n.ref}</Ref> · <Timestamp iso={n.at} /> · {n.category}</>}
              right={n.state === "draft" ? <Badge tone="outline">Draft</Badge> : n.sync !== "synced" ? <SyncBadge state={n.sync === "queued" ? "queued" : "local"} /> : null}
              onClick={() => s.nav.push("notebook-entry", { id: n.id })} />
          ))}
        </Group>
      </section>

      {dataSource === "api" && <section className="grid gap-2"><SectionTitle>Time and attendance</SectionTitle><ClockCard /></section>}

      <section className="grid gap-2">
        <SectionTitle>Officer safety</SectionTitle>
        <EmergencyAssist send={async () => { if (!s.online) throw new Error("offline"); return services.emergency.raiseAlert({ officerId: D.me.id, siteId: s.siteId }); }} />
      </section>
    </Body>
  );
}

function DutyToggle() {
  const s = useVardren();
  const map = { "on-duty": ["On duty", "success"], "on-break": ["On break", "warning"], assisting: ["Assisting", "info"], "off-duty": ["Off duty", "neutral"] } as const;
  return (
    <Select value={s.duty} onValueChange={(v) => s.setDuty(v as never)}>
      <SelectTrigger className="h-9 w-auto gap-1 border-border px-2.5 text-sm sm:h-9" aria-label="Duty status"><StatusDot tone={map[s.duty][1]} label={map[s.duty][0]} /></SelectTrigger>
      <SelectContent align="end">{Object.entries(map).map(([k, [l]]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
    </Select>
  );
}

export function AppTiles({ ids, editing, onToggle }: { ids: string[]; editing?: boolean; onToggle?: (id: string) => void }) {
  const s = useVardren();
  const counts: Record<string, number> = { tasks: s.tasks.filter((t) => !t.done).length, briefings: s.briefings.filter((b) => !b.read).length, intel: 1, comms: 3, medical: s.medical.filter((m) => m.status === "awaiting").length };
  return (
    <ul className="grid grid-cols-4 gap-px overflow-hidden rounded-lg border border-border bg-border">
      {ids.map((id) => {
        const app = catalogue.find((a) => a.id === id)!;
        const n = counts[id];
        return (
          <li key={id} className="bg-surface">
            <button onClick={() => (editing ? onToggle?.(id) : s.openApp(app))} className="relative flex aspect-square w-full flex-col items-center justify-center gap-1.5 px-1 hover:bg-surface-hover active:bg-primary-subtle">
              <app.Icon className={cn("size-6", app.id === "officer-safety" ? "text-critical-text" : "text-brand dark:text-light-blue")} strokeWidth={1.75} aria-hidden />
              <span className="line-clamp-2 text-center text-2xs font-medium leading-tight">{app.short ?? app.name}</span>
              {app.confidential && <FileLock2 className="absolute left-1.5 top-1.5 size-3 text-fg-muted" aria-label="Confidential" />}
              {!editing && n ? <span className="absolute right-1.5 top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-sm bg-primary px-1 text-[10px] font-bold text-white tabular">{n}</span> : null}
              {editing && <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-critical text-white"><X className="size-3" /></span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* ================= LAUNCHER ================= */
export function Launcher() {
  const s = useVardren();
  const [q, setQ] = React.useState("");
  const [edit, setEdit] = React.useState(false);
  const groups = Object.keys(groupNames) as AppGroup[];
  const list = s.apps.filter((a) => a.name.toLowerCase().includes(q.toLowerCase()));
  const toggleFav = (id: string) => s.setFavourites(s.favs.includes(id) ? s.favs.filter((x) => x !== id) : [...s.favs, id].slice(0, 16));
  return (
    <>
      <ScreenHeader title="Applications" subtitle={`${s.apps.length} available to ${s.role.name} · ${s.env.name}`} actions={<Button size="sm" variant={edit ? "primary" : "ghost"} onClick={() => setEdit(!edit)}>{edit ? <><Check /> Done</> : <><Pencil /> Edit home</>}</Button>} />
      <Body>
        {edit && <p className="rounded-md bg-primary-subtle p-3 text-sm text-primary-subtle-foreground">Tap applications to add or remove them from your home screen (up to 16). {s.favs.length}/16 selected.</p>}
        <SearchField value={q} onValueChange={setQ} placeholder="Find an application" aria-label="Find an application" />
        {groups.map((g) => {
          const apps = list.filter((a) => a.group === g);
          if (!apps.length) return null;
          return (
            <section key={g} className="grid gap-2">
              <SectionTitle>{groupNames[g]}</SectionTitle>
              <ul className="grid grid-cols-4 gap-px overflow-hidden rounded-lg border border-border bg-border">
                {apps.map((app) => {
                  const fav = s.favs.includes(app.id);
                  return (
                    <li key={app.id} className="bg-surface">
                      <button data-app={app.id} onClick={() => (edit ? toggleFav(app.id) : s.openApp(app))} aria-pressed={edit ? fav : undefined}
                        className={cn("relative flex aspect-square w-full flex-col items-center justify-center gap-1.5 px-1 hover:bg-surface-hover", edit && fav && "bg-primary-subtle")}>
                        <app.Icon className="size-6 text-brand dark:text-light-blue" strokeWidth={1.75} aria-hidden />
                        <span className="line-clamp-2 text-center text-2xs font-medium leading-tight">{app.short ?? app.name}</span>
                        {app.confidential && <FileLock2 className="absolute left-1.5 top-1.5 size-3 text-fg-muted" />}
                        {edit && fav && <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-primary text-white"><Check className="size-3" /></span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
        {s.hiddenCount > 0 && <p className="text-center text-xs text-fg-muted">{s.hiddenCount} applications are hidden because your role or qualifications do not permit them.</p>}
      </Body>
    </>
  );
}

/* ================= SEARCH ================= */
const cats = ["All", "Persons", "Vehicles", "Records", "Incidents", "Exclusions", "Intelligence", "Notebook", "Evidence", "Documents"] as const;
type Cat = (typeof cats)[number];
export function SearchScreen() {
  const s = useVardren();
  const [q, setQ] = React.useState("");
  const [cat, setCat] = React.useState<Cat>("All");
  const [range, setRange] = React.useState("30d");
  const [siteF, setSiteF] = React.useState("all");
  const recent = ["SK19 XPL", "UM-0412", "fragrance", "INC-RVA-2026-00412"];
  type R = { type: Cat; ref: string; title: string; meta: string; source: string; info?: "verified" | "observed" | "reported" | "unverified"; restricted?: boolean; locked?: boolean; go: () => void };
  const results: R[] = [
    ...s.records.filter((r) => !r.mergedInto).map((r) => { const hide = r.access === "restricted" && !s.can("records.persons"); return { type: (r.kind === "person" ? "Persons" : r.kind === "vehicle" ? "Vehicles" : "Records") as Cat, ref: r.ref, title: hide ? `Restricted ${r.kind} record` : r.title, meta: hide ? "" : r.subtitle, source: r.source, info: r.info, restricted: r.access === "restricted", locked: hide, go: () => s.nav.push("record", { ref: r.ref }) }; }),
    ...s.incidents.map((i) => ({ type: "Incidents" as Cat, ref: i.ref, title: i.title, meta: `${i.category} · ${i.sub}`, source: D.sites.find((x) => x.id === i.siteId)!.name, go: () => s.nav.push("incident", { id: i.id }) })),
    ...D.exclusions.map((e) => ({ type: "Exclusions" as Cat, ref: e.ref, title: e.subject, meta: `${e.status} · ${e.scope[0]}`, source: s.site.client || "Exclusions register", restricted: true, locked: !s.can("security.ops"), go: () => s.nav.push("exclusion", { id: e.id }) })),
    ...s.intel.map((x) => ({ type: "Intelligence" as Cat, ref: x.ref, title: x.title, meta: `${x.kind} · grade ${x.grade}`, source: x.source, info: x.info, restricted: x.restricted, locked: !s.can("intel.read") || (x.restricted && !s.can("ops.supervise")), go: () => s.nav.push("intel-detail", { id: x.id }) })),
    ...s.notebook.map((n) => ({ type: "Notebook" as Cat, ref: n.ref, title: n.text, meta: n.category, source: "My notebook", go: () => s.nav.push("notebook-entry", { id: n.id }) })),
    ...s.evidence.map((e) => ({ type: "Evidence" as Cat, ref: e.ref, title: e.title, meta: e.copy === "original" ? "Original" : "Working copy", source: e.incident, restricted: true, locked: !s.can("evidence"), go: () => s.nav.push("evidence-item", { id: e.id }) })),
    ...s.documents.filter((d) => d.status === "published" && (!d.siteId || d.siteId === s.site.id)).map((d) => ({ type: "Documents" as Cat, ref: d.ref, title: d.title, meta: `Updated ${d.updatedAt.slice(0,10)}`, source: "Document library", go: () => s.nav.push("documents", {ref:d.ref}) })),
  ];
  const filtered = q.trim().length < 2 ? [] : results.filter((r) => (cat === "All" || r.type === cat) && `${r.ref} ${r.title} ${r.meta}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <ScreenHeader title="Operational search" subtitle="Vardren records only. No access to police databases." back={false} />
      <Body>
        <SearchField value={q} onValueChange={setQ} placeholder="Name, registration, reference, keyword" aria-label="Search operational records" autoFocus />
        <Chips value={cat} onChange={setCat} options={cats.map((c) => ({ id: c, label: c }))} />
        <div className="grid grid-cols-2 gap-2">
          <Select value={range} onValueChange={setRange}><SelectTrigger aria-label="Date range"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="24h">Last 24 hours</SelectItem><SelectItem value="7d">Last 7 days</SelectItem><SelectItem value="30d">Last 30 days</SelectItem><SelectItem value="all">Any time</SelectItem></SelectContent></Select>
          <Select value={siteF} onValueChange={setSiteF}><SelectTrigger aria-label={s.terms.site}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All {s.terms.sites.toLowerCase()}</SelectItem>{D.sites.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent></Select>
        </div>
        {q.trim().length < 2 ? (
          <section className="grid gap-2">
            <SectionTitle>Recent searches</SectionTitle>
            <Group>{recent.map((r) => <ListRow key={r} icon={History} title={r} onClick={() => setQ(r)} />)}</Group>
          </section>
        ) : filtered.length === 0 ? <EmptyState icon={SearchIcon} title="No matching records" body="Try a registration, reference or different spelling." /> : (
          <section className="grid gap-2" aria-live="polite">
            <SectionTitle>{filtered.length} results</SectionTitle>
            {filtered.map((r) => (
              <button key={r.type + r.ref} onClick={r.locked ? undefined : r.go} disabled={r.locked} className="grid gap-1 rounded-lg border border-border bg-surface p-3 text-left hover:border-border-strong disabled:cursor-not-allowed">
                <span className="flex items-center gap-2 text-2xs font-semibold uppercase tracking-wide text-fg-muted">{r.type.replace(/s$/, "")} · <Ref className="normal-case">{r.ref}</Ref></span>
                {r.locked ? <span className="flex items-center gap-2 text-sm text-fg-muted"><FileLock2 className="size-4" /> Restricted record. Your role cannot view this.</span> : <>
                  <span className="truncate font-medium">{r.title}</span>
                  <span className="truncate text-xs text-fg-muted">{r.meta}</span>
                </>}
                <span className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge tone="outline">Source: {r.source}</Badge>
                  {r.info && <InfoStatusBadge status={r.info} />}
                  {r.restricted && <RestrictionBadge level="restricted" />}
                </span>
              </button>
            ))}
          </section>
        )}
      </Body>
    </>
  );
}

/* ================= ACTIVITY ================= */
export function Activity() {
  const s = useVardren();
  const [conflict, setConflict] = React.useState<string | null>(null);
  const drafts = [...s.notebook.filter((n) => n.state === "draft").map((n) => ({ ref: n.ref, label: "Notebook entry", go: () => s.nav.push("notebook-entry", { id: n.id }) })), ...s.submissions.filter((x) => x.state === "draft").map((x) => ({ ref: x.ref, label: x.title, go: () => s.nav.push("app", {appId:x.templateId,ref:x.ref}) }))];
  return (
    <>
      <ScreenHeader title="Activity" subtitle="Sync queue, drafts and notifications" back={false} />
      <Body>
        <section className="grid gap-2">
          <SectionTitle action={<Button size="sm" variant="secondary" onClick={s.flushSync}><RefreshCw /> Sync now</Button>}>Waiting to sync ({s.sync.length})</SectionTitle>
          {s.sync.length === 0 ? <div className="flex items-center gap-2 rounded-lg border border-border bg-surface p-3 text-sm text-success-text"><Check className="size-4" /> Everything on this device has been received by Vardren.</div> : (
            <Group>
              {s.sync.map((x) => (
                <ListRow key={x.id} icon={x.state === "conflict" ? GitMerge : x.state === "failed" ? AlertCircle : Clock3} tone={x.state === "conflict" || x.state === "failed" ? "warning" : undefined}
                  title={x.label} meta={<Ref>{x.ref}</Ref>}
                  right={x.state === "conflict" ? <Badge tone="warning">Conflict</Badge> : <SyncBadge state={x.state === "syncing" ? "syncing" : x.state === "failed" ? "failed" : "queued"} />}
                  onClick={x.state === "conflict" ? () => setConflict(x.id) : undefined} />
              ))}
            </Group>
          )}
          <p className="text-xs text-fg-muted">{dataSource === "api" ? "Queued items are encrypted on this device. Failed or conflicting changes need attention before they can be received by Vardren." : "Items here are saved on this device and have not been received by Vardren yet."}</p>
        </section>
        <section className="grid gap-2">
          <SectionTitle>Drafts ({drafts.length})</SectionTitle>
          {drafts.length ? <Group>{drafts.map((d) => <ListRow key={d.ref} icon={Pencil} title={d.label} meta={<Ref>{d.ref}</Ref>} onClick={d.go} />)}</Group> : <p className="text-sm text-fg-muted">No drafts.</p>}
        </section>
        <section className="grid gap-2">
          <SectionTitle>Recent notifications</SectionTitle>
          <Group>{s.notifications.map((n) => <ListRow key={n.id} title={n.title} meta={n.body} right={<Timestamp iso={n.at} />} />)}</Group>
        </section>
      </Body>
      <ConflictDialog id={conflict} onClose={() => setConflict(null)} />
    </>
  );
}

function ConflictDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const s = useVardren();
  const [pick, setPick] = React.useState<"mine" | "server" | "both">("both");
  const [busy, setBusy] = React.useState(false);
  const pending = s.pendingWrites.find((item) => item.collection === id);
  const local = pending?.conflicts.map((item) => ({ reference: item.reference, value: item.local }));
  const remote = pending?.conflicts.map((item) => ({ reference: item.reference, value: item.remote }));
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Resolve sync conflict</DialogTitle>
          <DialogDescription>{dataSource === "api" ? `${id ?? "This record"} changed on the server while you had pending edits. Compare the retained versions and choose how to resolve them.` : "STM-QGT-0221 was edited on another device while you were offline. Choose which version to keep."}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {(dataSource === "api" ? [
            { id: "mine", t: "This device", b: JSON.stringify(local, null, 2) },
            { id: "server", t: "Vardren server", b: JSON.stringify(remote, null, 2) },
            { id: "both", t: "Keep local copy for review", b: "Retain the server version and save your local version as a separate draft where this record supports it." },
          ] : [
            { id: "mine", t: "This device · 15:41", b: "…the manager stated the male left via the east exit at approximately 14:10." },
            { id: "server", t: "Vardren (P. Sandhu) · 15:52", b: "…the manager stated the male left via the east exit at approximately 14:11, carrying a black holdall." },
            { id: "both", t: "Keep both as separate versions", b: "Your version is saved as an amendment for supervisor review." },
          ]).map((o) => (
            <button key={o.id} onClick={() => setPick(o.id as never)} aria-pressed={pick === o.id} className={cn("rounded-md border p-3 text-left text-sm", pick === o.id ? "border-primary bg-primary-subtle" : "border-border")}>
              <p className="font-medium">{o.t}</p><p className="max-h-44 overflow-auto whitespace-pre-wrap break-words text-fg-secondary">{o.b}</p>
            </button>
          ))}
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>Decide later</Button>
          <Button loading={busy} onClick={async () => {
            setBusy(true);
            try {
              if (dataSource === "api" && id) await s.resolveConflict(id, pick);
              else s.setSync((x) => x.filter((y) => y.id !== id));
              s.log("Conflict resolved", id ?? "sync", pick); onClose();
            } catch (error) { toast({ tone: "critical", title: "Conflict not resolved", description: error instanceof Error ? error.message : "Try again." }); }
            finally { setBusy(false); }
          }}>Apply</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ================= PROFILE ================= */
export function Profile() {
  const s = useVardren();
  const { theme, toggle } = useTheme();
  return (
    <>
      <ScreenHeader title="Profile" back={false} />
      <Body>
        <div className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4">
          <Avatar name={D.me.name} size={52} />
          <div><p className="text-lg font-semibold">{D.me.name}</p><p className="text-sm text-fg-muted">{s.role.name} · <Ref>{D.me.collar}</Ref></p></div>
        </div>
        <Group>
          <KV k="Organisation" v={D.ORG.name} />
          <KV k={s.terms.site} v={s.site.name} />
          <KV k="SIA licence" v={D.me.sia} mono />
          <KV k="Qualifications" v={<span className="flex flex-wrap gap-1">{s.role.qualifications.map((q) => <Badge key={q} tone="info">{q}</Badge>)}</span>} />
          <KV k="Device" v={<span className="inline-flex items-center gap-1"><Smartphone className="size-3.5" />{D.me.device}</span>} />
        </Group>

        {dataSource === "api" && <AccountSecurity />}
        
        <Group>
          {(s.can("admin")||s.can("reports"))&&<ListRow icon={Building2} title="Desktop portal" onClick={()=>{s.setPortalSection("Overview");s.setSurface("portal");}}/>}
          {s.can("admin")&&<ListRow icon={ShieldCheck} title="Administration" onClick={()=>{s.setPortalSection("Administration");s.setSurface("portal");}}/>}
          <ListRow icon={theme === "dark" ? Sun : Moon} title={theme === "dark" ? "Light mode" : "Dark mode"} onClick={toggle} />
          <ListRow icon={Building2} title={`Change ${s.terms.site.toLowerCase()}`} meta={s.site.name} onClick={() => s.setSurface("auth")} />
          <ListRow icon={ShieldCheck} title="Privacy and data use" meta="How Vardren uses your information" onClick={() => s.nav.push("documents")} />
          <ListRow icon={Lock} title="Lock session" onClick={async () => {
            if (dataSource === "mock") { s.setLocked(true); return; }
            try { await s.flushWrites(); } catch { /* unsynced changes stay queued on this device */ }
            window.dispatchEvent(new Event("vardren:lock"));
          }} />
          {dataSource === "api" && <ListRow icon={ShieldCheck} title="Set or change PIN" meta="Six digits to unlock this device" onClick={() => window.dispatchEvent(new Event("vardren:set-pin"))} />}
          <ListRow icon={LogOut} title="Sign out" meta={s.sync.length ? `${s.sync.length} items not yet synced will stay on this device` : undefined} onClick={async () => {
            if (dataSource === "mock") { s.setSurface("auth"); return; }
            try { await s.flushWrites(); await services.session.signOut(); window.location.reload(); }
            catch (error) { toast({tone:"critical",title:"Sign-out failed",description:error instanceof Error?error.message:"Retry sync first."}); }
          }} />
        </Group>
        <p className="text-center text-xs text-fg-muted">Vardren Mobile</p>
      </Body>
    </>
  );
}
export { UserRound };
