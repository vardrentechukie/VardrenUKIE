"use client";
import * as React from "react";
import { Building2, Activity, ScrollText, Plus, ShieldAlert, Search, Pause, Play, CheckCircle2, KeyRound, LifeBuoy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Wordmark } from "@/components/brand/wordmark";
import { cn } from "@/lib/utils";
import { plans } from "@/domain/plans";
import { isCompanyAddress } from "@/domain/tenant-address";
import { accessCall } from "@/services/api";
import { useNow } from "@/lib/use-now";

type Company = { id: string; name: string; slug: string; created_at: string; suspended_at: string | null; suspended_reason: string | null; plan: string; members: number; active_members: number; sites: number; incidents: number; messages: number; last_activity: string | null };
type AuditRow = { id: string; at: string; actor_email: string; action: string; organization_name: string | null; detail: Record<string, unknown> };
type SupportRow = { id: string; organization_id: string; created_at: string; redeem_before: string; session_minutes: number; note: string | null; redeemed_at: string | null; session_until: string | null; revoked_at: string | null };
type Overview = { admin: { email: string }; companies: Company[]; audit: AuditRow[]; support: SupportRow[]; health: { databaseMs: number; chatSignalConfigured: boolean; platformAdmins: number; serverTime: string }; theo: { dataMode: string; serverReady: boolean; serverReason: string | null; provider: string | null; migrationApplied: boolean; enabledCompanyIds: string[] } };
class ApiError extends Error { constructor(message: string, public status: number, public code?: string) { super(message); } }

async function call<T>(action: string, input: unknown = null): Promise<T> {
  const response = await fetch("/api/platform", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, input }) });
  const body = (await response.json().catch(() => ({}))) as { result?: T; error?: string; details?: { code?: string } };
  if (!response.ok) throw new ApiError(body.error ?? "Request failed.", response.status, body.details?.code);
  return body.result as T;
}
const ago = (iso: string | null) => { if (!iso) return "No activity"; const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000); return s < 90 ? "Just now" : s < 5400 ? `${Math.round(s / 60)}m ago` : s < 129600 ? `${Math.round(s / 3600)}h ago` : `${Math.round(s / 86400)}d ago`; };
const planTone = { standard: "neutral", professional: "info", enterprise: "success" } as const;

export function PlatformConsole() {
  const now = useNow();
  const [data, setData] = React.useState<Overview | null>(null);
  const [state, setState] = React.useState<"loading" | "ready" | "signin" | "denied" | "mfa" | "error">("loading");
  const [view, setView] = React.useState<"companies" | "support" | "health" | "audit">("companies");
  const [supporting, setSupporting] = React.useState<Company | null>(null);
  const [issued, setIssued] = React.useState<{ code: string; company: string; sessionMinutes: number } | null>(null);
  const [query, setQuery] = React.useState("");
  const [notice, setNotice] = React.useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [suspending, setSuspending] = React.useState<Company | null>(null);
  const [pinFor, setPinFor] = React.useState<null | (() => Promise<void>)>(null);

  const load = React.useCallback(async () => {
    try { setData(await call<Overview>("platform.overview")); setState("ready"); }
    catch (error) {
      if (error instanceof ApiError) setState(error.status === 401 ? "signin" : error.code === "MFA_ENROLLMENT_REQUIRED" ? "mfa" : error.status === 404 ? "denied" : "error"); else setState("error");
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads server data when the screen opens; the loading flag is set before the request
  React.useEffect(() => { void load(); }, [load]);

  /** Run a change. If a fresh PIN is needed, ask for it once and run the same change again. */
  const change = React.useCallback(async (run: () => Promise<unknown>, done: string) => {
    const attempt = async (): Promise<void> => {
      try { const result = await run(); setNotice({ tone: "ok", text: typeof result === "string" ? result : done }); await load(); }
      catch (error) {
        if (error instanceof ApiError && error.code === "STEP_UP_REQUIRED") { setPinFor(() => attempt); return; }
        if (error instanceof ApiError && error.code === "STEP_UP_NO_PIN") { setNotice({ tone: "bad", text: "Set a PIN from the account menu in the main app, then try again." }); return; }
        setNotice({ tone: "bad", text: error instanceof Error ? error.message : "That did not work." });
      }
    };
    await attempt();
  }, [load]);

  if (state === "loading") return <Shell><p className="m-auto text-sm text-fg-muted">Loading…</p></Shell>;
  if (state === "signin") return <Shell><Gate title="Sign in first" body="Sign in to Vardren with your platform administrator account, then open this page again." href="/prototype" action="Go to sign-in" /></Shell>;
  if (state === "mfa") return <Shell><Gate title="Two-step sign-in required" body="Turn on two-step sign-in for your account before using the Platform Console." href="/prototype" action="Open Vardren" /></Shell>;
  if (state === "denied") return <Shell><Gate title="Not found" body="This page does not exist." href="/prototype" action="Go to Vardren" /></Shell>;
  if (state === "error" || !data) return <Shell><Gate title="Could not load" body="The console could not load. Retry in a moment." onAction={() => { setState("loading"); void load(); }} action="Retry" /></Shell>;

  const list = data.companies.filter((item) => !query || `${item.name} ${item.slug}`.toLowerCase().includes(query.toLowerCase()));
  const suspendedCount = data.companies.filter((item) => item.suspended_at).length;
  const nav = [{ id: "companies", label: "Companies", icon: Building2, count: data.companies.length }, { id: "support", label: "Support access", icon: LifeBuoy, count: data.support.filter((row) => !row.revoked_at && (row.session_until ? Date.parse(row.session_until) > now : Date.parse(row.redeem_before) > now)).length },
    { id: "health", label: "Platform health", icon: Activity }, { id: "audit", label: "Audit trail", icon: ScrollText, count: data.audit.length }] as const;

  return (
    <Shell admin={data.admin.email}
      nav={<nav aria-label="Platform" className="grid gap-0.5">{nav.map((item) => (
        <button key={item.id} onClick={() => setView(item.id)} aria-current={view === item.id ? "page" : undefined}
          className={cn("flex h-10 items-center gap-2.5 rounded-full px-3 text-sm transition-colors", view === item.id ? "soft-pill font-medium text-fg ring-1 ring-primary/20" : "text-fg-muted hover:bg-nav-hover hover:text-fg")}>
          <item.icon className="size-4" aria-hidden /><span>{item.label}</span>{"count" in item && <span className="ml-auto text-2xs text-fg-muted tabular">{item.count}</span>}
        </button>))}</nav>}>
      <div className="mx-auto grid w-full max-w-6xl content-start gap-6 p-6 lg:px-10 lg:py-8">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-2xl font-semibold tracking-[-0.02em]">{view === "companies" ? "Companies" : view === "support" ? "Support access" : view === "health" ? "Platform health" : "Audit trail"}</h1>
            <p className="mt-1 text-sm text-fg-muted">{view === "companies" ? "Create, plan and suspend companies. Usage shows counts only; you cannot see a company's records, messages or people from here." : view === "support" ? "One-time codes that let one person into one company for a limited time, with full admin rights. Every action is labelled as Vardren support in that company's audit log." : view === "health" ? "Facts about the platform itself. No company data." : "Every change made in this console. It cannot be edited or deleted."}</p></div>
          {view === "companies" && <Button onClick={() => setCreating(true)}><Plus /> New company</Button>}
        </header>
        {notice && <div role="status" className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm", notice.tone === "ok" ? "border-success/30 bg-success-subtle text-success-subtle-foreground" : "border-critical/30 bg-critical-subtle text-critical-subtle-foreground")}>{notice.tone === "ok" ? <CheckCircle2 className="size-4" /> : <ShieldAlert className="size-4" />}{notice.text}<button className="ml-auto text-xs underline" onClick={() => setNotice(null)}>Dismiss</button></div>}

        {view === "companies" && <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="Companies" value={data.companies.length} /><Stat label="Active people" value={data.companies.reduce((n, c) => n + c.active_members, 0)} />
            <Stat label="Sites" value={data.companies.reduce((n, c) => n + c.sites, 0)} /><Stat label="Suspended" value={suspendedCount} tone={suspendedCount ? "warning" : undefined} />
          </div>
          <TheoNotice theo={data.theo} />
          <div className="relative max-w-sm"><Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-fg-muted" /><Input aria-label="Search companies" placeholder="Search companies" value={query} onChange={(event) => setQuery(event.target.value)} className="pl-8" /></div>
          <div className="overflow-hidden rounded-xl border border-border bg-surface">
            <div className="hidden grid-cols-[minmax(0,2fr)_7rem_repeat(4,5rem)_6.5rem_5rem_5.5rem] gap-3 border-b border-border bg-surface-sunken px-4 py-2 text-2xs font-medium uppercase tracking-wider text-fg-muted lg:grid">
              <span>Company</span><span>Plan</span><span className="text-right">People</span><span className="text-right">Sites</span><span className="text-right">Incidents</span><span className="text-right">Messages</span><span>Activity</span><span>Theo</span><span />
            </div>
            <ul className="divide-y divide-border">
              {list.map((item) => (
                <li key={item.id} className="grid gap-2 px-4 py-3 lg:grid-cols-[minmax(0,2fr)_7rem_repeat(4,5rem)_6.5rem_5rem_5.5rem] lg:items-center lg:gap-3">
                  <div className="min-w-0"><p className="flex items-center gap-2 truncate text-sm font-medium">{item.name}{item.suspended_at && <Badge tone="warning">Suspended</Badge>}</p>
                    <p className="truncate font-mono text-xs text-fg-muted">/{item.slug}{item.suspended_reason ? ` · ${item.suspended_reason}` : ""}</p></div>
                  <label className="text-sm"><span className="sr-only">Plan for {item.name}</span>
                    <select value={item.plan} onChange={(event) => void change(() => call("platform.setPlan", { id: item.id, plan: event.target.value }), `${item.name} is now on ${event.target.value}.`)} className="h-8 w-full rounded-md border border-border bg-surface-raised px-2 text-sm capitalize">
                      {plans.map((plan) => <option key={plan} value={plan}>{plan}</option>)}</select></label>
                  <Num label="People" value={item.active_members} /><Num label="Sites" value={item.sites} /><Num label="Incidents" value={item.incidents} /><Num label="Messages" value={item.messages} />
                  <span className="text-xs text-fg-muted">{ago(item.last_activity)}</span>
                  <label className="flex items-center justify-between gap-2 text-xs text-fg-muted lg:justify-start"><span className="lg:sr-only">Theo for {item.name}</span>
                    <input type="checkbox" role="switch" className="size-4 accent-primary" disabled={!data.theo.migrationApplied} checked={data.theo.enabledCompanyIds.includes(item.id)} aria-label={`Theo for ${item.name}`}
                      onChange={(event) => void change(() => call("platform.setTheo", { id: item.id, enabled: event.target.checked }), `Theo was switched ${event.target.checked ? "on" : "off"} for ${item.name}.`)} />
                    <span className="hidden lg:inline">{data.theo.enabledCompanyIds.includes(item.id) ? "On" : "Off"}</span></label>
                  <div className="flex justify-end gap-1.5">{!item.suspended_at && <Button size="sm" variant="ghost" aria-label={`Give support access to ${item.name}`} onClick={() => setSupporting(item)}><LifeBuoy /></Button>}{item.suspended_at
                    ? <Button size="sm" variant="secondary" onClick={() => void change(() => call("platform.restore", { id: item.id }), `${item.name} was restored.`)}><Play /> Restore</Button>
                    : <Button size="sm" variant="critical-outline" onClick={() => setSuspending(item)}><Pause /> Suspend</Button>}</div>
                </li>))}
              {!list.length && <li className="px-4 py-10 text-center text-sm text-fg-muted">No companies match.</li>}
            </ul>
          </div>
        </>}

        {view === "support" && <div className="overflow-hidden rounded-xl border border-border bg-surface"><ul className="divide-y divide-border">
          {data.support.map((row) => { const company = data.companies.find((item) => item.id === row.organization_id); const live = row.session_until ? Date.parse(row.session_until) > now : Date.parse(row.redeem_before) > now; const status = row.revoked_at ? "Revoked" : row.redeemed_at ? (live ? "In session" : "Ended") : (live ? "Waiting to be used" : "Expired");
            return <li key={row.id} className="flex flex-wrap items-center gap-3 px-4 py-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{company?.name ?? "Company"} <span className="font-normal text-fg-muted">· {row.session_minutes} min session{row.note ? ` · ${row.note}` : ""}</span></p>
              <p className="text-xs text-fg-muted">Created {ago(row.created_at)}{row.session_until && row.redeemed_at ? ` · ends ${new Date(row.session_until).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : ""}</p></div>
              <Badge tone={status === "In session" ? "warning" : status === "Waiting to be used" ? "info" : "neutral"}>{status}</Badge>
              {!row.revoked_at && live && <Button size="sm" variant="critical-outline" onClick={() => void change(() => call("platform.revokeSupport", { id: row.id }), "Support access was revoked.")}>Revoke</Button>}</li>; })}
          {!data.support.length && <li className="px-4 py-10 text-center text-sm text-fg-muted">No support codes yet. Use the lifebuoy button on a company to create one.</li>}
        </ul></div>}

        {view === "health" && <div className="grid gap-3 sm:grid-cols-2">
          <Health label="Database" ok={data.health.databaseMs < 1500} detail={`Responded in ${data.health.databaseMs} ms`} />
          <Health label="Live chat signals" ok={data.health.chatSignalConfigured} detail={data.health.chatSignalConfigured ? "Configured" : "CHAT_SIGNAL_SECRET is missing or too short. Live chat updates fall back to refresh."} />
          <Health label="Platform administrators" ok={data.health.platformAdmins > 0} detail={`${data.health.platformAdmins} configured. Each needs two-step sign-in and a PIN.`} />
          <Health label="Suspended companies" ok={suspendedCount === 0} neutral detail={suspendedCount ? `${suspendedCount} suspended` : "None"} />
          <p className="text-xs text-fg-muted sm:col-span-2">View deployment status and build logs in Railway. Server time {new Date(data.health.serverTime).toLocaleString("en-GB")}.</p>
        </div>}

        {view === "audit" && <div className="overflow-hidden rounded-xl border border-border bg-surface"><ul className="divide-y divide-border">
          {data.audit.map((row) => <li key={row.id} className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)] sm:gap-4">
            <span className="text-xs text-fg-muted tabular">{new Date(row.at).toLocaleString("en-GB")}</span>
            <span className="text-sm"><span className="font-medium">{row.action}</span>{row.organization_name && <span className="text-fg-muted"> · {row.organization_name}</span>}{Object.keys(row.detail).length > 0 && <span className="block truncate font-mono text-xs text-fg-muted">{Object.entries(row.detail).map(([k, v]) => `${k}: ${String(v)}`).join(" · ")}</span>}</span>
            <span className="truncate text-xs text-fg-muted sm:text-right">{row.actor_email}</span></li>)}
          {!data.audit.length && <li className="px-4 py-10 text-center text-sm text-fg-muted">Nothing recorded yet.</li>}
        </ul></div>}
      </div>

      <CreateDialog open={creating} onOpenChange={setCreating} onCreate={(input) => change(async () => { const result = await call<{ invite: { path: string } | null }>("platform.createCompany", input); setCreating(false); return result.invite ? `Company created. First administrator link (shown once, valid 7 days): ${location.origin}${result.invite.path}` : "Company created."; }, "Company created.")} />
      <SupportDialog company={supporting} onClose={() => setSupporting(null)} onCreate={(minutes, note) => { const target = supporting!; setSupporting(null); void change(async () => { const result = await call<{ code: string; sessionMinutes: number }>("platform.createSupportCode", { id: target.id, minutes, note: note || undefined }); setIssued({ code: result.code, company: target.name, sessionMinutes: result.sessionMinutes }); return "Support code created. It is shown once."; }, "Support code created."); }} />
      <Dialog open={!!issued} onOpenChange={(open) => { if (!open) setIssued(null); }}><DialogContent><DialogHeader><DialogTitle>Support code for {issued?.company}</DialogTitle><DialogDescription>Shown once. Give it to one person. It must be used within 1 hour, works once, then opens a {issued?.sessionMinutes}-minute full-admin session. They enter it at /support while signed in with their own account.</DialogDescription></DialogHeader>
        <p className="select-all rounded-lg border border-border bg-surface-sunken p-3 text-center font-mono text-lg tracking-widest">{issued?.code}</p><DialogFooter><Button onClick={() => setIssued(null)}>Done</Button></DialogFooter></DialogContent></Dialog>
      <SuspendDialog company={suspending} onClose={() => setSuspending(null)} onConfirm={(reason) => { const target = suspending!; setSuspending(null); void change(() => call("platform.suspend", { id: target.id, reason }), `${target.name} was suspended. Nobody there can sign in or use the workspace.`); }} />
      <PinDialog open={pinFor !== null} onCancel={() => setPinFor(null)} onConfirmed={() => { const retry = pinFor; setPinFor(null); void retry?.(); }} />
    </Shell>
  );
}

function TheoNotice({ theo }: { theo: Overview["theo"] }) {
  const text = !theo.migrationApplied ? "Theo cannot be switched on yet: its database migration has not been applied to this environment."
    : !theo.serverReady ? `Theo is set per company below, but it will stay unavailable until the server is configured. ${theo.serverReason ?? ""}`.trim()
    : `Theo is available on this server (${theo.dataMode === "live" ? "live data" : "test data only"}). Switch it on for each company below; only administrators in that company can use it.`;
  return <p className={cn("rounded-lg border px-3 py-2 text-sm", theo.migrationApplied && theo.serverReady ? "border-border bg-surface text-fg-muted" : "border-warning/30 bg-warning-subtle text-warning-subtle-foreground")}>{text}</p>;
}

function Shell({ children, nav, admin }: { children: React.ReactNode; nav?: React.ReactNode; admin?: string }) {
  return (
    <div className="flex h-dvh gap-3 p-0 text-fg md:p-3">
      <aside className="soft-panel hidden w-60 shrink-0 flex-col md:flex">
        <div className="flex h-14 items-center gap-2 px-4"><Wordmark tone="auto" height={18} /><Badge tone="info">Platform</Badge></div>
        <div className="flex-1 p-2">{nav}</div>
        <div className="grid gap-1 p-4 text-xs text-fg-muted">{admin && <span className="truncate">{admin}</span>}</div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex min-h-14 items-center gap-2 rounded-b-[28px] bg-deep-navy px-3 pt-[env(safe-area-inset-top)] text-white md:hidden"><Wordmark tone="reverse" height={18} /><Badge tone="info">Platform</Badge></div>
        {nav && <div className="overflow-x-auto px-2 md:hidden [&>nav]:grid-flow-col [&>nav]:auto-cols-fr">{nav}</div>}
        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto md:soft-panel">{children}</main>
      </div>
    </div>
  );
}
function Gate({ title, body, href, action, onAction }: { title: string; body: string; href?: string; action: string; onAction?: () => void }) {
  return <div className="m-auto grid max-w-sm gap-3 p-6 text-center"><h1 className="text-xl font-semibold tracking-tight">{title}</h1><p className="text-sm text-fg-muted">{body}</p>
    {href ? <Button asChild className="mx-auto"><a href={href}>{action}</a></Button> : <Button className="mx-auto" onClick={onAction}>{action}</Button>}</div>;
}
function Stat({ label, value, tone }: { label: string; value: number; tone?: "warning" }) {
  return <div className="soft-card p-4"><p className="text-xs text-fg-muted">{label}</p><p className={cn("mt-1 text-2xl font-semibold tabular tracking-tight", tone === "warning" && "text-warning-text")}>{value.toLocaleString("en-GB")}</p></div>;
}
function Num({ label, value }: { label: string; value: number }) {
  return <span className="flex items-center justify-between text-sm tabular lg:justify-end"><span className="text-xs text-fg-muted lg:hidden">{label}</span>{Number(value).toLocaleString("en-GB")}</span>;
}
function Health({ label, ok, detail, neutral }: { label: string; ok: boolean; detail: string; neutral?: boolean }) {
  return <div className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4"><span className={cn("mt-1.5 size-2 shrink-0 rounded-full", ok ? "bg-success" : neutral ? "bg-warning" : "bg-critical")} aria-hidden /><div><p className="text-sm font-medium">{label} <span className="sr-only">{ok ? "OK" : "Needs attention"}</span></p><p className="text-sm text-fg-muted">{detail}</p></div></div>;
}

function CreateDialog({ open, onOpenChange, onCreate }: { open: boolean; onOpenChange: (open: boolean) => void; onCreate: (input: { name: string; slug: string; plan: string; adminEmail?: string }) => Promise<void> }) {
  const [name, setName] = React.useState(""); const [slug, setSlug] = React.useState(""); const [touched, setTouched] = React.useState(false);
  const [plan, setPlan] = React.useState("standard"); const [email, setEmail] = React.useState(""); const [busy, setBusy] = React.useState(false);
  const auto = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 63);
  const valid = name.trim().length >= 2 && isCompanyAddress(slug) && (!email || /^\S+@\S+\.\S+$/.test(email));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}><DialogContent>
      <DialogHeader><DialogTitle>New company</DialogTitle><DialogDescription>Creates an isolated workspace. Add a first administrator to get a one-time invitation link.</DialogDescription></DialogHeader>
      <div className="grid gap-3">
        <label className="grid gap-1 text-sm font-medium">Company name<Input value={name} onChange={(event) => { setName(event.target.value); if (!touched) setSlug(auto(event.target.value)); }} placeholder="Northgate Security" /></label>
        <label className="grid gap-1 text-sm font-medium">Address<div className="flex items-center rounded-md border border-border bg-surface-sunken pl-2 font-mono text-sm text-fg-muted">/<Input value={slug} onChange={(event) => { setTouched(true); setSlug(auto(event.target.value)); }} className="border-0 bg-transparent font-mono" placeholder="northgate" /></div>
          {slug && !isCompanyAddress(slug) && <span className="text-xs font-normal text-critical-text">That address is reserved or too short.</span>}</label>
        <label className="grid gap-1 text-sm font-medium">Plan<select value={plan} onChange={(event) => setPlan(event.target.value)} className="h-10 rounded-md border border-border bg-surface-raised px-2 text-sm capitalize sm:h-8">{plans.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-medium">First administrator e-mail <span className="font-normal text-fg-muted">(optional)</span><Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="manager@company.co.uk" /></label>
      </div>
      <DialogFooter><Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button disabled={!valid} loading={busy} onClick={() => { setBusy(true); void onCreate({ name: name.trim(), slug, plan, adminEmail: email || undefined }).finally(() => setBusy(false)); }}>Create company</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}
function SupportDialog({ company, onClose, onCreate }: { company: Company | null; onClose: () => void; onCreate: (minutes: number, note: string) => void }) {
  const [minutes, setMinutes] = React.useState(60); const [note, setNote] = React.useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the dialog's fields when it closes
  React.useEffect(() => { if (!company) { setMinutes(60); setNote(""); } }, [company]);
  return (
    <Dialog open={!!company} onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent>
      <DialogHeader><DialogTitle>Support access to {company?.name}</DialogTitle><DialogDescription>Creates a one-time code. Whoever redeems it gets full administrator rights in this company until the time runs out. The company&apos;s own administrators can see them and everything they do.</DialogDescription></DialogHeader>
      <label className="grid gap-1 text-sm font-medium">Session length<select value={minutes} onChange={(event) => setMinutes(Number(event.target.value))} className="h-10 rounded-md border border-border bg-surface-raised px-2 text-sm sm:h-8">{[15, 30, 60, 120, 240].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
      <label className="grid gap-1 text-sm font-medium">What is it for? <span className="font-normal text-fg-muted">(optional, recorded)</span><Input value={note} onChange={(event) => setNote(event.target.value)} maxLength={200} placeholder="Ticket 1432, fixing site access" /></label>
      <DialogFooter><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => onCreate(minutes, note.trim())}>Create code</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}
function SuspendDialog({ company, onClose, onConfirm }: { company: Company | null; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = React.useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the dialog's fields when it closes
  React.useEffect(() => { if (!company) setReason(""); }, [company]);
  return (
    <Dialog open={!!company} onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent>
      <DialogHeader><DialogTitle>Suspend {company?.name}?</DialogTitle><DialogDescription>Nobody in this company can sign in or use the workspace, and client chat links stop working, until you restore it. Nothing is deleted.</DialogDescription></DialogHeader>
      <label className="grid gap-1 text-sm font-medium">Reason (recorded in the audit trail)<Input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} placeholder="Unpaid invoice, security review, requested by the company…" /></label>
      <DialogFooter><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="critical" disabled={reason.trim().length < 5} onClick={() => onConfirm(reason.trim())}>Suspend company</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}
function PinDialog({ open, onCancel, onConfirmed }: { open: boolean; onCancel: () => void; onConfirmed: () => void }) {
  const [pin, setPin] = React.useState(""); const [error, setError] = React.useState(""); const [busy, setBusy] = React.useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the dialog's fields when it closes
  React.useEffect(() => { if (!open) { setPin(""); setError(""); } }, [open]);
  const submit = async () => { setBusy(true); setError(""); try { await accessCall("access.stepUp", { pin }); onConfirmed(); } catch (e) { setError(e instanceof Error ? e.message : "That PIN was not accepted."); } finally { setBusy(false); } };
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onCancel(); }}><DialogContent>
      <DialogHeader><DialogTitle className="flex items-center gap-2"><KeyRound className="size-4" /> Confirm with your PIN</DialogTitle><DialogDescription>Changes to companies need a fresh PIN confirmation.</DialogDescription></DialogHeader>
      <Input type="password" inputMode="numeric" autoComplete="off" autoFocus aria-label="PIN" value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))} onKeyDown={(event) => { if (event.key === "Enter" && pin.length >= 4) void submit(); }} />
      {error && <p role="alert" className="text-sm text-critical-text">{error}</p>}
      <DialogFooter><Button variant="secondary" onClick={onCancel}>Cancel</Button><Button loading={busy} disabled={pin.length < 4} onClick={() => void submit()}>Confirm</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}
