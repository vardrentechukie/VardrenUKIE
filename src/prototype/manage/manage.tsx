"use client";
import * as React from "react";
import {
  Activity, AlertTriangle, Bell, CheckCircle2, ChevronLeft, ClipboardCheck, Gavel, LayoutDashboard, Laptop, LogOut, Mail, MonitorSmartphone, Radar,
  ScrollText, Settings2, ShieldCheck, Smartphone, Users, Building2, UserCog, Wifi,
} from "lucide-react";
import { Wordmark } from "@/components/brand/wordmark";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Ref, Timestamp } from "@/components/ui/ref";
import { PriorityBadge } from "@/components/ui/status";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { EmptyState, ErrorState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { roles } from "@/config/roles";
import { services } from "@/services";
import { accessCall } from "@/services/api";
import { useInstall } from "@/components/providers/pwa";
import { useVardren, D } from "../store";
import { useAdminResource } from "../portal/admin-live/provider";
import { Body, Group, KV, ListRow, SectionTitle } from "../mobile/kit";

type Tab = "overview" | "people" | "approvals" | "manage";
type Member = { user_id: string; name: string; email: string; role: string; role_id: string | null; disabled: boolean; site_ids: string[]; qualifications: string[]; mfaEnabled: boolean; collarNumber: string };
type Device = { id: string; name: string; label: string; seen_at: number; revoked_at: number | null; expiresAt: number | null; current: boolean };
type Invite = { id: string; email: string; role_id: string; expires_at: string; accepted_at: string | null; revoked_at: string | null };
type AuditRow = { id?: string; action: string; record_type?: string; record_id?: string; occurred_at: string; reason?: string | null };

const tabs: { id: Tab; label: string; Icon: React.ElementType }[] = [
  { id: "overview", label: "Overview", Icon: LayoutDashboard },
  { id: "people", label: "People", Icon: Users },
  { id: "approvals", label: "Approvals", Icon: ClipboardCheck },
  { id: "manage", label: "Manage", Icon: Settings2 },
];

/** Who may open Vardren Admin. The server still decides every action; this only keeps the app out of reach of frontline roles. */
export const canUseManage = (can: (capability: string) => boolean) => can("admin") || can("ops.supervise") || can("command");

/**
 * Vardren Admin: a dedicated phone app for managers and administrators. It is not the desktop administration portal made smaller:
 * it covers what a manager does away from a desk (see who is working, approve work, deal with a lost device, check service health).
 * Sensitive actions ask for a PIN on the server before they run.
 */
export function ManageApp() {
  const s = useVardren();
  const [tab, setTab] = React.useState<Tab>("overview");
  const isAdmin = s.can("admin");
  const pending = pendingApprovals(s);
  if (!canUseManage(s.can as (capability: string) => boolean)) {
    return <div className="grid h-full place-items-center p-6"><EmptyState title="Vardren Admin is for managers" body="Your role does not include management access. Use Vardren Mobile for frontline work." action={<Button onClick={() => s.setSurface("mobile")}>Open Vardren Mobile</Button>} /></div>;
  }
  return (
    <div className="mx-auto flex h-full w-full max-w-[480px] flex-col bg-background">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-3">
        <Wordmark tenant tone="auto" height={16} /><span className="rounded-sm bg-neutral-subtle px-1.5 py-0.5 text-2xs font-medium uppercase tracking-wider text-fg-secondary">Admin</span>
        <span className="ml-auto truncate text-xs text-fg-muted">{s.site.name}</span>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {tab === "overview" && <Overview go={setTab} pending={pending.total} />}
        {tab === "people" && <People isAdmin={isAdmin} />}
        {tab === "approvals" && <Approvals pending={pending} />}
        {tab === "manage" && <Manage isAdmin={isAdmin} />}
      </div>
      <nav aria-label="Vardren Admin" className="shrink-0 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]">
        <ul className="grid grid-cols-4">
          {tabs.map(({ id, label, Icon }) => {
            const on = tab === id;
            return (
              <li key={id}><button type="button" onClick={() => setTab(id)} aria-current={on ? "page" : undefined} className={cn("relative flex h-16 min-h-12 w-full flex-col items-center justify-center gap-1 text-2xs font-medium", on ? "text-primary" : "text-fg-muted hover:text-fg")}>
                {on && <span className="absolute inset-x-5 top-0 h-0.5 rounded-b-full bg-primary" aria-hidden />}
                <span className="relative"><Icon className="size-[22px]" strokeWidth={on ? 2.25 : 1.75} />{id === "approvals" && pending.total > 0 && <span className="absolute -right-2 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">{pending.total}</span>}</span>{label}
              </button></li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

function pendingApprovals(s: ReturnType<typeof useVardren>) {
  const incidents = s.incidents.filter((i) => i.status === "awaiting-review" || i.state === "in-review");
  const intel = s.intel.filter((i) => i.status === "pending");
  return { incidents, intel, total: incidents.length + intel.length };
}

function Header({ title, subtitle, onBack }: { title: string; subtitle?: string; onBack?: () => void }) {
  return (
    <div className="sticky top-0 z-10 flex min-h-14 items-center gap-1 border-b border-border bg-surface/95 px-2 backdrop-blur">
      {onBack && <button type="button" onClick={onBack} className="grid size-11 place-items-center rounded-md hover:bg-surface-hover" aria-label="Back"><ChevronLeft className="size-6" /></button>}
      <div className={cn("min-w-0 flex-1", !onBack && "pl-2")}><h1 className="truncate text-md font-semibold leading-tight">{title}</h1>{subtitle && <p className="truncate text-xs text-fg-muted">{subtitle}</p>}</div>
    </div>
  );
}

function Stat({ label, value, tone, onClick }: { label: string; value: React.ReactNode; tone?: "warning" | "critical"; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn("rounded-lg border bg-surface p-3 text-left hover:border-border-strong", tone === "critical" ? "border-critical" : tone === "warning" ? "border-warning" : "border-border")}>
      <p className="text-2xl font-semibold tabular-nums">{value}</p><p className="text-xs text-fg-secondary">{label}</p>
    </button>
  );
}

/* ---------- Overview ---------- */
function Overview({ go, pending }: { go: (tab: Tab) => void; pending: number }) {
  const s = useVardren();
  const open = s.incidents.filter((i) => i.status !== "closed");
  const urgent = open.filter((i) => i.priority !== "routine");
  const queued = s.sync.length;
  return (
    <>
      <Header title="Overview" subtitle={`${s.role.name} · ${s.site.name}`} />
      <Body>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Open incidents" value={open.length} tone={urgent.length ? "warning" : undefined} onClick={() => { s.setSurface("mobile"); s.nav.reset("incidents"); }} />
          <Stat label="Awaiting your approval" value={pending} tone={pending ? "warning" : undefined} onClick={() => go("approvals")} />
          <Stat label="Urgent or critical" value={urgent.length} tone={urgent.some((i) => i.priority === "critical") ? "critical" : undefined} onClick={() => { s.setSurface("mobile"); s.nav.reset("incidents"); }} />
          <Stat label="People" value={s.staff.length} onClick={() => go("people")} />
        </div>
        {urgent.length > 0 && (
          <section className="grid gap-2">
            <SectionTitle>Needs attention</SectionTitle>
            <Group>{urgent.slice(0, 4).map((i) => <ListRow key={i.id} icon={AlertTriangle} tone={i.priority === "critical" ? "critical" : "warning"} title={i.title} meta={<><Ref>{i.ref}</Ref> · <Timestamp iso={i.reportedAt} /></>} right={<PriorityBadge priority={i.priority} />} onClick={() => { s.setSurface("mobile"); s.nav.reset("incident", { id: i.id }); }} />)}</Group>
          </section>
        )}
        <section className="grid gap-2">
          <SectionTitle>Service health</SectionTitle>
          <Health queued={queued} />
        </section>
      </Body>
    </>
  );
}

function Health({ queued }: { queued: number }) {
  const s = useVardren();
  const pwa = useInstall();
  const [api, setApi] = React.useState<{ ok: boolean; ms: number } | null>(null);
  const check = React.useCallback(async () => {
    const started = performance.now();
    try { await accessCall("access.status"); setApi({ ok: true, ms: Math.round(performance.now() - started) }); } catch { setApi({ ok: false, ms: Math.round(performance.now() - started) }); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads server data when the screen opens; the loading flag is set before the request
  React.useEffect(() => { void check(); }, [check]);
  const row = (label: string, ok: boolean | null, value: string) => (
    <div className="flex min-h-12 items-center gap-3 px-3.5 py-2 text-sm"><span className={cn("size-2 shrink-0 rounded-full", ok === null ? "bg-border-strong" : ok ? "bg-success" : "bg-critical")} aria-hidden /><span className="flex-1">{label}</span><span className="text-fg-muted">{value}</span></div>
  );
  return (
    <>
      <Group>
        {row("Vardren service", api ? api.ok : null, api ? (api.ok ? `Reachable · ${api.ms} ms` : "Not reachable") : "Checking…")}
        {row("This device", s.online, s.online ? "Online" : "Offline")}
        {row("Waiting to sync", queued === 0, queued === 0 ? "All synced" : `${queued} queued`)}
        {row("Alerts on this device", pwa.push === "on" ? true : pwa.push === "unsupported" ? null : false, pwa.push === "on" ? "On" : pwa.push === "unsupported" ? "Not supported here" : pwa.push === "blocked" ? "Blocked in browser" : "Off")}
      </Group>
      <Button variant="secondary" size="sm" onClick={() => void check()}><Activity /> Re-check</Button>
    </>
  );
}

/* ---------- People ---------- */
function People({ isAdmin }: { isAdmin: boolean }) { return isAdmin ? <AdminPeople /> : <TeamList />; }

function TeamList() {
  const s = useVardren();
  const [q, setQ] = React.useState("");
  const needle = q.trim().toLowerCase();
  return (
    <>
      <Header title="People" subtitle={`${s.staff.length} people at your sites`} />
      <Body>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or ID" aria-label="Search people" className="h-12 rounded-lg border border-border bg-surface px-3 text-sm" />
        <Group>{s.staff.filter((m) => `${m.name} ${m.collar}`.toLowerCase().includes(needle)).map((m) => <ListRow key={m.id} icon={Users} title={m.name} meta={`${roles.find((r) => r.id === m.role)?.name ?? m.role} · ${m.collar}`} />)}</Group>
        <p className="text-xs text-fg-muted">Account changes need an administrator.</p>
      </Body>
    </>
  );
}

function AdminPeople() {
  const members = useAdminResource<Member>("admin.members");
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState<Member | null>(null);
  const needle = q.trim().toLowerCase();
  const list = members.items.filter((m) => `${m.name} ${m.email} ${m.collarNumber}`.toLowerCase().includes(needle));
  return (
    <>
      <Header title="People" subtitle={`${members.items.length} accounts`} />
      <Body>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or ID" aria-label="Search people" className="h-12 rounded-lg border border-border bg-surface px-3 text-sm" />
        {members.error && <ErrorState title="People could not load" body={members.error} onRetry={members.reload} />}
        {members.loading && <EmptyState title="Loading people…" />}
        {!members.loading && !members.error && <Group>{list.map((m) => (
          <ListRow key={m.user_id} icon={UserCog} title={m.name} meta={`${roles.find((r) => r.id === m.role_id)?.name ?? m.role}${m.collarNumber ? ` · ${m.collarNumber}` : ""}`}
            right={m.disabled ? <Badge tone="warning">Disabled</Badge> : !m.mfaEnabled ? <Badge tone="outline">No MFA</Badge> : undefined} onClick={() => setOpen(m)} />
        ))}</Group>}
      </Body>
      <Drawer open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        {open && <PersonSheet member={open} onChanged={() => { members.reload(); setOpen(null); }} />}
      </Drawer>
    </>
  );
}

function PersonSheet({ member, onChanged }: { member: Member; onChanged: () => void }) {
  const s = useVardren();
  const [busy, setBusy] = React.useState(false);
  const isSelf = Boolean(s.backendUser) && (s.backendUser === member.email || s.backendUser === member.name);
  const save = async (disabled: boolean) => {
    if (!member.role_id) { toast({ tone: "warning", title: "Role not set", description: "Assign a role on desktop first." }); return; }
    setBusy(true);
    try {
      await services.admin.action("admin.saveMember", { userId: member.user_id, roleId: member.role_id, disabled, siteIds: member.site_ids, qualifications: member.qualifications });
      toast({ tone: "success", title: disabled ? `${member.name} disabled` : `${member.name} enabled` }); onChanged();
    } catch (reason) { toast({ tone: "warning", title: "Not changed", description: reason instanceof Error ? reason.message : "Try again." }); }
    finally { setBusy(false); }
  };
  return (
    <DrawerContent side="bottom" title={member.name} description={member.email}>
      <div className="grid gap-3 p-4">
        <div className="flex items-center gap-3"><Avatar name={member.name} size={40} /><div><p className="text-sm font-medium">{roles.find((r) => r.id === member.role_id)?.name ?? member.role}</p><p className="text-xs text-fg-muted">{member.collarNumber || "No employee ID"}</p></div></div>
        <Group><KV k="Status" v={member.disabled ? "Disabled" : "Active"} /><KV k="MFA" v={member.mfaEnabled ? "On" : "Not set up"} /><KV k="Sites" v={member.site_ids.length ? `${member.site_ids.length} assigned` : "All sites"} /></Group>
        {isSelf ? <p className="text-xs text-fg-muted">You cannot disable your own account.</p> : member.disabled
          ? <Button size="lg" disabled={busy} onClick={() => void save(false)}><CheckCircle2 /> Enable account</Button>
          : <Button size="lg" variant="critical" disabled={busy} onClick={() => void save(true)}>Disable account</Button>}
        <p className="text-xs text-fg-muted">Changing an account asks for your PIN and is recorded in the audit log.</p>
      </div>
    </DrawerContent>
  );
}

/* ---------- Approvals ---------- */
type Decision = { kind: "incident"; id: string } | { kind: "intel"; id: string };

function Approvals({ pending }: { pending: ReturnType<typeof pendingApprovals> }) {
  const s = useVardren();
  const [decision, setDecision] = React.useState<Decision | null>(null);
  const exclusions = D.exclusions.filter((x) => x.status === "pending");
  const nothing = pending.total === 0 && exclusions.length === 0;
  return (
    <>
      <Header title="Approvals" subtitle={nothing ? "Nothing waiting" : `${pending.total + exclusions.length} waiting`} />
      <Body>
        {nothing && <EmptyState title="All clear" body="No incidents, intelligence or exclusions are waiting for review." />}
        {pending.incidents.length > 0 && <section className="grid gap-2"><SectionTitle>Incident reports</SectionTitle><Group>{pending.incidents.map((i) => (
          <ListRow key={i.id} icon={AlertTriangle} title={i.title} meta={<><Ref>{i.ref}</Ref> · {i.reportedBy}</>} right={<PriorityBadge priority={i.priority} />} onClick={() => setDecision({ kind: "incident", id: i.id })} />
        ))}</Group></section>}
        {pending.intel.length > 0 && <section className="grid gap-2"><SectionTitle>Intelligence</SectionTitle><Group>{pending.intel.map((i) => (
          <ListRow key={i.id} icon={Radar} title={i.title} meta={<><Ref>{i.ref}</Ref> · grade {i.grade}</>} onClick={() => setDecision({ kind: "intel", id: i.id })} />
        ))}</Group></section>}
        {exclusions.length > 0 && <section className="grid gap-2"><SectionTitle>Exclusions</SectionTitle><Group>{exclusions.map((x) => (
          <ListRow key={x.id} icon={Gavel} title={x.subject} meta={<Ref>{x.ref}</Ref>} onClick={() => { s.setSurface("mobile"); s.nav.reset("exclusion", { id: x.id }); }} />
        ))}</Group><p className="text-xs text-fg-muted">Exclusions open in Vardren Mobile, where the full notice and its scope are shown before you decide.</p></section>}
      </Body>
      <Drawer open={decision !== null} onOpenChange={(o) => !o && setDecision(null)}>
        {decision && <DecisionSheet decision={decision} onDone={() => setDecision(null)} />}
      </Drawer>
    </>
  );
}

/** Approve or send back one item without leaving Vardren Admin. The same rules apply as everywhere: the server decides who may approve. */
function DecisionSheet({ decision, onDone }: { decision: Decision; onDone: () => void }) {
  const s = useVardren();
  const [note, setNote] = React.useState("");
  const incident = decision.kind === "incident" ? s.incidents.find((i) => i.id === decision.id) : undefined;
  const intel = decision.kind === "intel" ? s.intel.find((i) => i.id === decision.id) : undefined;
  const item = incident ?? intel;
  if (!item) return <DrawerContent side="bottom" title="Already decided"><p className="p-4 text-sm text-fg-secondary">This item is no longer waiting.</p></DrawerContent>;
  const allowed = incident ? s.can("ops.supervise") : s.can("intel.approve");
  const approve = () => {
    if (incident) {
      s.setIncidents((xs) => xs.map((x) => (x.id === incident.id ? { ...x, state: "approved", timeline: [...x.timeline, { at: new Date().toISOString(), text: "Approved by manager (Vardren Admin)", by: D.me.name }] } : x)));
      s.log("Approved", incident.ref, note); toast({ tone: "success", title: "Incident approved", description: incident.ref });
    } else if (intel) {
      s.setIntel((all) => all.map((x) => (x.id === intel.id ? { ...x, status: "approved" } : x)));
      s.log("Intelligence approved", intel.ref); toast({ tone: "success", title: "Approved for distribution", description: intel.ref });
    }
    onDone();
  };
  const sendBack = () => {
    if (incident) {
      s.setIncidents((xs) => xs.map((x) => (x.id === incident.id ? { ...x, state: "returned", timeline: [...x.timeline, { at: new Date().toISOString(), text: `Returned: ${note}`, by: D.me.name }] } : x)));
      s.log("Returned", incident.ref, note); toast({ tone: "success", title: "Returned to officer", description: incident.ref });
    } else if (intel) {
      s.setIntel((all) => all.map((x) => (x.id === intel.id ? { ...x, status: "rejected" } : x)));
      s.log("Intelligence rejected", intel.ref); toast({ title: "Rejected", description: intel.ref });
    }
    onDone();
  };
  return (
    <DrawerContent side="bottom" title={item.title} description={item.ref}>
      <div className="grid gap-3 overflow-y-auto p-4">
        <p className="whitespace-pre-wrap text-sm text-fg-secondary">{incident ? incident.summary : intel?.body}</p>
        <Group>
          {incident ? <><KV k="Reported by" v={incident.reportedBy} /><KV k="Priority" v={incident.priority} /><KV k="Category" v={`${incident.category} · ${incident.sub}`} /></> : intel ? <><KV k="Grade" v={intel.grade} /><KV k="Source" v={intel.source} /><KV k="Distribution" v={intel.distribution} /></> : null}
        </Group>
        {!allowed ? <p className="rounded-lg bg-surface-sunken p-3 text-sm text-fg-secondary">Your role cannot decide this item. Open it in Vardren Mobile to read it, then ask an approver.</p> : <>
          {incident && <textarea value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note to the reporting officer" placeholder="Note (required to send back)" className="min-h-20 rounded-lg border border-border bg-surface p-3 text-sm" />}
          <div className="grid grid-cols-2 gap-2">
            <Button size="lg" variant="secondary" disabled={Boolean(incident) && !note.trim()} onClick={sendBack}>{incident ? "Return" : "Reject"}</Button>
            <Button size="lg" onClick={approve}><CheckCircle2 /> Approve</Button>
          </div>
        </>}
        <Button variant="ghost" onClick={() => { onDone(); s.setSurface("mobile"); if (incident) s.nav.reset("incident", { id: incident.id }); else if (intel) s.nav.reset("intel-detail", { id: intel.id }); }}>Open full record in Vardren Mobile</Button>
      </div>
    </DrawerContent>
  );
}

/* ---------- Manage ---------- */
type Sub = null | "devices" | "invites" | "audit" | "notifications" | "permissions";
function Manage({ isAdmin }: { isAdmin: boolean }) {
  const s = useVardren();
  const [sub, setSub] = React.useState<Sub>(null);
  if (sub) return <SubPage sub={sub} onBack={() => setSub(null)} />;
  return (
    <>
      <Header title="Manage" subtitle={s.role.name} />
      <Body>
        <section className="grid gap-2"><SectionTitle>Organisation</SectionTitle><Group>
          <ListRow icon={Building2} title="Sites" meta={`${D.sites.length} ${D.sites.length === 1 ? "site" : "sites"}`} />
          {isAdmin && <ListRow icon={MonitorSmartphone} title="Devices and sessions" meta="Revoke a lost or stolen device" onClick={() => setSub("devices")} />}
          {isAdmin && <ListRow icon={Mail} title="Invitations" meta="Pending and expired" onClick={() => setSub("invites")} />}
          <ListRow icon={ShieldCheck} title="Roles and permissions" meta="What each role can do" onClick={() => setSub("permissions")} />
        </Group></section>
        <section className="grid gap-2"><SectionTitle>Oversight</SectionTitle><Group>
          {isAdmin && <ListRow icon={ScrollText} title="Audit log" meta="Latest administrative activity" onClick={() => setSub("audit")} />}
          <ListRow icon={Bell} title="Admin notifications" meta={`${s.notifications.filter((n) => !n.read).length} unread`} onClick={() => setSub("notifications")} />
        </Group></section>
        <section className="grid gap-2"><SectionTitle>Switch</SectionTitle><Group>
          <ListRow icon={Smartphone} title="Vardren Mobile" meta="Frontline work" onClick={() => { s.nav.reset("home"); s.setSurface("mobile"); }} />
          <ListRow icon={Laptop} title="Vardren Desktop" meta="Operations workspace" onClick={() => s.setSurface("portal")} />
          <ListRow icon={Wifi} title="Lock now" meta="PIN required to continue" onClick={() => window.dispatchEvent(new Event("vardren:lock"))} />
          <ListRow icon={LogOut} title="Sign out" onClick={() => { void services.session.signOut().catch(() => undefined).finally(() => window.location.reload()); }} />
        </Group></section>
      </Body>
    </>
  );
}

function SubPage({ sub, onBack }: { sub: Exclude<Sub, null>; onBack: () => void }) {
  if (sub === "devices") return <Devices onBack={onBack} />;
  if (sub === "invites") return <Invites onBack={onBack} />;
  if (sub === "audit") return <AuditLog onBack={onBack} />;
  if (sub === "notifications") return <Notifications onBack={onBack} />;
  return <Permissions onBack={onBack} />;
}

function Devices({ onBack }: { onBack: () => void }) {
  const resource = useAdminResource<Device>("admin.devices");
  const [target, setTarget] = React.useState<Device | null>(null);
  const [busy, setBusy] = React.useState(false);
  const revoke = async () => {
    if (!target) return;
    setBusy(true);
    try { await services.admin.action("admin.revokeDevice", target.id); toast({ tone: "success", title: "Session revoked", description: `${target.name} must sign in again.` }); setTarget(null); resource.reload(); }
    catch (reason) { toast({ tone: "warning", title: "Not revoked", description: reason instanceof Error ? reason.message : "Try again." }); }
    finally { setBusy(false); }
  };
  return (
    <>
      <Header title="Devices and sessions" subtitle="Signed-in browsers and phones" onBack={onBack} />
      <Body>
        {resource.error && <ErrorState title="Sessions could not load" body={resource.error} onRetry={resource.reload} />}
        {resource.loading ? <EmptyState title="Loading…" /> : <Group>{resource.items.filter((d) => !d.revoked_at).map((d) => (
          <ListRow key={d.id} icon={MonitorSmartphone} title={d.name} meta={<>{d.label.slice(0, 60)} · <Timestamp iso={new Date(d.seen_at).toISOString()} withDate /></>} right={d.current ? <Badge tone="outline">This device</Badge> : undefined} onClick={d.current ? undefined : () => setTarget(d)} />
        ))}</Group>}
        <p className="text-xs text-fg-muted">Revoking ends server access for that session. Data already on a phone is not erased; use your device management tool for that.</p>
      </Body>
      <Drawer open={target !== null} onOpenChange={(o) => !o && setTarget(null)}>
        {target && <DrawerContent side="bottom" title={`Revoke ${target.name}'s session?`} description="They are signed out immediately and must sign in again.">
          <div className="grid gap-2 p-4"><Button size="lg" variant="critical" disabled={busy} onClick={() => void revoke()}>Revoke session</Button><Button size="lg" variant="secondary" onClick={() => setTarget(null)}>Cancel</Button></div>
        </DrawerContent>}
      </Drawer>
    </>
  );
}

function Invites({ onBack }: { onBack: () => void }) {
  const resource = useAdminResource<Invite>("admin.invites");
  const [now] = React.useState(() => Date.now());
  const revoke = async (id: string) => {
    try { await services.admin.action("admin.revokeInvite", id); toast({ tone: "success", title: "Invitation revoked" }); resource.reload(); }
    catch (reason) { toast({ tone: "warning", title: "Not revoked", description: reason instanceof Error ? reason.message : "Try again." }); }
  };
  const live = resource.items.filter((i) => !i.accepted_at && !i.revoked_at);
  return (
    <>
      <Header title="Invitations" subtitle={`${live.length} pending`} onBack={onBack} />
      <Body>
        {resource.error && <ErrorState title="Invitations could not load" body={resource.error} onRetry={resource.reload} />}
        {resource.loading ? <EmptyState title="Loading…" /> : live.length === 0 ? <EmptyState title="No pending invitations" body="Create new invitations from Vardren Desktop." /> : <Group>{live.map((i) => (
          <ListRow key={i.id} icon={Mail} title={i.email} meta={`${roles.find((r) => r.id === i.role_id)?.name ?? i.role_id} · ${Date.parse(i.expires_at) < now ? "Expired" : "Expires " + new Date(i.expires_at).toLocaleDateString("en-GB")}`} right={<Button size="sm" variant="ghost" onClick={() => void revoke(i.id)}>Revoke</Button>} />
        ))}</Group>}
      </Body>
    </>
  );
}

function AuditLog({ onBack }: { onBack: () => void }) {
  const [rows, setRows] = React.useState<AuditRow[] | null>(null);
  const [error, setError] = React.useState("");
  React.useEffect(() => { let live = true; services.admin.action<AuditRow[]>("admin.audit", { query: "", limit: 40 }).then((v) => live && setRows(v)).catch((e) => live && setError(e instanceof Error ? e.message : "Could not load.")); return () => { live = false; }; }, []);
  return (
    <>
      <Header title="Audit log" subtitle="Latest 40 events" onBack={onBack} />
      <Body>
        {error && <ErrorState title="Audit log could not load" body={error} />}
        {!rows && !error && <EmptyState title="Loading…" />}
        {rows && <Group>{rows.map((r, i) => <ListRow key={r.id ?? i} title={r.action} meta={<>{r.record_type} {r.record_id} · <Timestamp iso={r.occurred_at} withDate /></>} />)}</Group>}
      </Body>
    </>
  );
}

function Notifications({ onBack }: { onBack: () => void }) {
  const s = useVardren();
  return (
    <>
      <Header title="Admin notifications" subtitle="Alerts and approvals" onBack={onBack} />
      <Body>
        {s.notifications.length === 0 ? <EmptyState title="Nothing yet" body="Critical incidents and approvals appear here." /> : <Group>{s.notifications.slice(0, 40).map((n) => <ListRow key={n.id} icon={Bell} title={n.title} meta={<>{n.body} · <Timestamp iso={n.at} /></>} right={!n.read ? <span className="size-2 rounded-full bg-primary" aria-label="Unread" /> : undefined} />)}</Group>}
      </Body>
    </>
  );
}

function Permissions({ onBack }: { onBack: () => void }) {
  return (
    <>
      <Header title="Roles and permissions" subtitle="Read only. Edit on desktop." onBack={onBack} />
      <Body><Group>{roles.map((r) => <ListRow key={r.id} icon={ShieldCheck} title={r.name} meta={`${r.caps.length} capabilities`} />)}</Group></Body>
    </>
  );
}
