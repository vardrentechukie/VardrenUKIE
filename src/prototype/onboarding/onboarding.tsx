"use client";
import * as React from "react";
import { ArrowLeft, ArrowRight, Building2, Check, CheckCircle2, ClipboardCheck, Clock3, LayoutGrid, Loader2, Mail, MapPin, Plus, Rocket, ShieldCheck, Sparkles, Trash2, UserRound, Users } from "lucide-react";
import {
  acsLabel, companyTypes, days, headcountBands, inviteRoles, licenceOptions, onboardingStepInfo, onboardingSteps, orgTypes, progressOf, regionLabels, regulatorFor, reminderOptions,
  serviceOptions, shiftHours, siteJurisdictions, trainingOptions, validateOnboardingStep, vettingStandards,
  type Jurisdiction, type OnboardingProfile, type OnboardingStep, type StepErrors,
} from "@/domain/onboarding";
import { cn } from "@/lib/utils";
import { Wordmark } from "@/components/brand/wordmark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/checkbox";
import { Notice } from "../auth-shell";

export type OnboardingApp = { id: string; name: string; group: "security" | "people" | "business"; description: string; locked: boolean };
export type OnboardingSnapshot = {
  profile: OnboardingProfile; step: OnboardingStep; completedSteps: string[]; completedAt: string | null; revision: number;
  organization: { name: string; slug: string }; user: { name: string; email: string; twoFactorEnabled: boolean }; apps: OnboardingApp[]; recommended: string[];
};
export type OnboardingApi = {
  get(): Promise<OnboardingSnapshot>;
  save(input: { revision: number; step: OnboardingStep; profile: OnboardingProfile }): Promise<OnboardingSnapshot>;
  complete(input: { revision: number }): Promise<{ revision: number; completedAt: string; invites: { email: string; roleId: string; siteIds: string[] }[] }>;
  invite(input: { email: string; roleId: string; siteIds: string[] }): Promise<{ emailed: boolean }>;
};

const groupLabels = { security: "Security operations", people: "People and workforce", business: "Business management" } as const;
const stepIcons: Record<OnboardingStep, React.ComponentType<{ className?: string }>> = { company: Building2, services: Sparkles, compliance: ShieldCheck, contacts: UserRound, sites: MapPin, operations: Clock3, modules: LayoutGrid, team: Users, review: ClipboardCheck };
const idOf = (key: string) => "ob-" + key.replace(/\./g, "-");
const field = "h-12 text-base sm:text-sm";
const draftKey = (slug: string) => `vardren.onboarding-draft.${slug}`;

type Patch = (change: (draft: OnboardingProfile) => void) => void;

export function Onboarding({ api, onDone, onLater }: { api: OnboardingApi; onDone: () => void; onLater: () => void }) {
  const [snap, setSnap] = React.useState<OnboardingSnapshot | null>(null);
  const [profile, setProfile] = React.useState<OnboardingProfile | null>(null);
  const [step, setStep] = React.useState<OnboardingStep>("company");
  const [errors, setErrors] = React.useState<StepErrors>({});
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [restored, setRestored] = React.useState(false);
  const [launch, setLaunch] = React.useState<null | { phase: "sending" | "done"; sent: number; total: number; failed: string[]; emailed: number }>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);

  const load = React.useCallback(() => {
    api.get().then((next) => {
      setSnap(next);
      let value = next.profile;
      try {
        const raw = localStorage.getItem(draftKey(next.organization.slug));
        const local = raw ? JSON.parse(raw) as { revision: number; profile: OnboardingProfile } : null;
        if (local && local.revision === next.revision && JSON.stringify(local.profile) !== JSON.stringify(next.profile)) { value = { ...next.profile, ...local.profile }; setRestored(true); }
      } catch { /* a damaged draft is ignored */ }
      setProfile(value);
      setStep(next.completedAt ? "review" : next.step);
    }).catch((error: unknown) => setLoadError(error instanceof Error ? error.message : "Setup could not be loaded."));
  }, [api]);
  React.useEffect(() => { load(); }, [load]);

  // Keep unsaved edits on this device so a closed tab or a lost connection does not lose them.
  React.useEffect(() => {
    if (!snap || !profile) return;
    try { localStorage.setItem(draftKey(snap.organization.slug), JSON.stringify({ revision: snap.revision, profile })); } catch { /* storage full or blocked */ }
  }, [snap, profile]);

  const first = React.useRef(true);
  React.useEffect(() => { if (first.current) { first.current = false; return; } heading.current?.focus(); window.scrollTo?.({ top: 0 }); document.getElementById("ob-main")?.scrollTo?.({ top: 0 }); }, [step, launch?.phase]);

  if (loadError) return <Centered><Notice title="Setup could not load">{loadError}</Notice><Button onClick={() => { setLoadError(null); load(); }}>Try again</Button><Button variant="ghost" onClick={onLater}>Go to workspace</Button></Centered>;
  if (!snap || !profile) return <Centered><span role="status" className="flex items-center gap-2 text-sm text-fg-muted"><Loader2 className="size-4 animate-spin" aria-hidden /> Loading your company setup…</span></Centered>;

  const options = { appIds: snap.apps.map((app) => app.id), ownEmail: snap.user.email, twoFactorEnabled: snap.user.twoFactorEnabled };
  const patch: Patch = (change) => setProfile((current) => { if (!current) return current; const next = structuredClone(current); change(next); return next; });
  const clear = (key: string) => setErrors((current) => { if (!(key in current)) return current; const next = { ...current }; delete next[key]; return next; });
  const index = onboardingSteps.indexOf(step);
  const completed = new Set(snap.completedSteps);
  const progress = progressOf(snap.completedSteps);

  const goTo = (target: OnboardingStep) => { setErrors({}); setSaveError(null); setStep(target); };
  const saveStep = async (thenGo?: OnboardingStep | "later") => {
    const found = validateOnboardingStep(step, profile, options);
    if (Object.keys(found).length) {
      setErrors(found);
      requestAnimationFrame(() => document.getElementById(idOf(Object.keys(found)[0]))?.focus());
      return false;
    }
    setSaving(true); setSaveError(null);
    try {
      const next = await api.save({ revision: snap.revision, step, profile });
      setSnap(next); setProfile(next.profile); setErrors({}); setRestored(false);
      if (thenGo === "later") onLater();
      else if (thenGo) setStep(thenGo);
      return true;
    } catch (error) {
      const details = (error as { details?: { errors?: StepErrors } }).details;
      if (details?.errors) setErrors(details.errors);
      setSaveError(error instanceof Error ? error.message : "Setup could not be saved.");
      return false;
    } finally { setSaving(false); }
  };

  const launchNow = async () => {
    setSaving(true); setSaveError(null);
    try {
      const done = await api.complete({ revision: snap.revision });
      setSnap({ ...snap, revision: done.revision, completedAt: done.completedAt });
      try { localStorage.removeItem(draftKey(snap.organization.slug)); } catch { /* ignore */ }
      const state = { phase: "sending" as const, sent: 0, total: done.invites.length, failed: [] as string[], emailed: 0 };
      setLaunch({ ...state });
      for (const invite of done.invites) {
        try { const result = await api.invite(invite); state.sent++; if (result.emailed) state.emailed++; }
        catch { state.failed.push(invite.email); }
        setLaunch({ ...state });
      }
      setLaunch({ ...state, phase: "done" });
    } catch (error) {
      const details = (error as { details?: { step?: OnboardingStep; errors?: StepErrors } }).details;
      if (details?.step) { setStep(details.step); setErrors(details.errors ?? {}); }
      setSaveError(error instanceof Error ? error.message : "Setup could not be completed.");
    } finally { setSaving(false); }
  };

  const info = onboardingStepInfo[step];
  const Icon = stepIcons[step];
  const e = (key: string) => errors[key];

  if (launch) return <Launched heading={heading} launch={launch} organization={snap.organization.name} onDone={onDone} />;

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-fg">
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-surface px-4 sm:px-6">
        <Wordmark height={22} tone="auto" />
        <span className="hidden h-5 w-px bg-border sm:block" aria-hidden />
        <span className="hidden min-w-0 truncate text-sm font-medium text-fg-secondary sm:block">{snap.organization.name} setup</span>
        <span className="ml-auto hidden text-xs text-fg-muted md:block">{progress}% complete · saved after each step</span>
        <Button variant="ghost" size="sm" className="ml-auto md:ml-2" onClick={() => { if (step === "review") onLater(); else void saveStep("later").then((ok) => { if (!ok) onLater(); }); }}>Finish later</Button>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav aria-label="Setup steps" className="hidden w-72 shrink-0 flex-col gap-1 overflow-y-auto border-r border-border bg-surface-sunken/60 p-4 lg:flex">
          <div className="mb-3 grid gap-2 px-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-fg-muted">Company setup</p>
            <div className="h-1.5 overflow-hidden rounded-full bg-border" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Setup progress"><div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${progress}%` }} /></div>
          </div>
          <ol className="grid gap-0.5">
            {onboardingSteps.map((item, position) => {
              const StepIcon = stepIcons[item];
              const done = completed.has(item);
              const reachable = done || position <= index || onboardingSteps.slice(0, position).every((before) => completed.has(before));
              return (
                <li key={item}>
                  <button type="button" disabled={!reachable} aria-current={item === step ? "step" : undefined} onClick={() => goTo(item)}
                    className={cn("flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                      item === step ? "bg-surface font-semibold text-fg shadow-xs ring-1 ring-border" : "text-fg-secondary hover:bg-surface-hover")}>
                    <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", done ? "bg-primary text-primary-foreground" : item === step ? "bg-primary-subtle text-primary-subtle-foreground ring-2 ring-primary" : "bg-surface ring-1 ring-border")}>
                      {done ? <Check className="size-4" aria-hidden /> : <StepIcon className="size-4" aria-hidden />}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{onboardingStepInfo[item].label}</span>
                    {done && <span className="sr-only">(done)</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <main id="ob-main" className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto grid w-full max-w-2xl gap-6 px-4 pb-32 pt-6 sm:px-6 sm:pt-10">
            <div className="grid gap-2 lg:hidden">
              <p className="text-xs font-semibold uppercase tracking-wider text-fg-muted" aria-live="polite">Step {index + 1} of {onboardingSteps.length} · {info.label}</p>
              <div className="h-1.5 overflow-hidden rounded-full bg-border" aria-hidden><div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${((index + 1) / onboardingSteps.length) * 100}%` }} /></div>
            </div>
            <div className="auth-step grid gap-3" key={step}>
              <span className="grid size-12 place-items-center rounded-2xl bg-primary-subtle text-primary-subtle-foreground"><Icon className="size-6" aria-hidden /></span>
              <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none sm:text-3xl">{info.title}</h1>
              <p className="text-fg-secondary">{info.body}</p>
            </div>
            {restored && <Notice tone="info" title="Unsaved changes restored">We kept the changes you made on this device before you left.</Notice>}
            {saveError && <Notice title="Not saved">{saveError}</Notice>}

            <form id="ob-form" noValidate className="auth-step grid gap-6" key={"form-" + step} onSubmit={(event) => { event.preventDefault(); if (step === "review") void launchNow(); else void saveStep(onboardingSteps[index + 1]); }}>
              {step === "company" && <CompanyStep profile={profile} patch={patch} e={e} clear={clear} />}
              {step === "services" && <ServicesStep profile={profile} patch={patch} e={e} clear={clear} />}
              {step === "compliance" && <ComplianceStep profile={profile} patch={patch} e={e} clear={clear} />}
              {step === "contacts" && <ContactsStep profile={profile} patch={patch} e={e} clear={clear} />}
              {step === "sites" && <SitesStep profile={profile} patch={patch} e={e} clear={clear} />}
              {step === "operations" && <OperationsStep profile={profile} patch={patch} e={e} clear={clear} />}
              {step === "modules" && <ModulesStep profile={profile} patch={patch} e={e} clear={clear} apps={snap.apps} recommended={snap.recommended} />}
              {step === "team" && <TeamStep profile={profile} patch={patch} e={e} clear={clear} twoFactor={snap.user.twoFactorEnabled} />}
              {step === "review" && <ReviewStep profile={profile} snap={snap} options={options} goTo={goTo} />}
            </form>
          </div>
        </main>
      </div>

      <footer className="shrink-0 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto flex w-full max-w-2xl items-center gap-3 lg:max-w-none lg:pl-72">
          <Button type="button" variant="secondary" size="lg" disabled={index === 0 || saving} onClick={() => goTo(onboardingSteps[index - 1])}><ArrowLeft aria-hidden /> <span className="hidden sm:inline">Back</span></Button>
          <span className="flex-1" />
          <Button type="submit" form="ob-form" size="lg" loading={saving} className="min-w-40">
            {step === "review" ? <>{saving ? "Launching…" : snap.completedAt ? "Save and apply again" : "Launch workspace"} <Rocket aria-hidden /></> : <>{saving ? "Saving…" : "Save and continue"} <ArrowRight aria-hidden /></>}
          </Button>
        </div>
      </footer>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="grid h-full place-items-center bg-background p-6"><div className="grid w-full max-w-md gap-3">{children}</div></div>;
}

type StepProps = { profile: OnboardingProfile; patch: Patch; e: (key: string) => string | undefined; clear: (key: string) => void };

function Section({ title, body, children }: { title: string; body?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="grid gap-1"><h2 className="text-base font-semibold">{title}</h2>{body && <p className="text-sm text-fg-muted">{body}</p>}</div>
      {children}
    </section>
  );
}

function Text({ k, label, value, onChange, e, required, hint, type = "text", ...rest }: { k: string; label: string; value: string; onChange: (value: string) => void; e: StepProps["e"]; required?: boolean; hint?: string; type?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  return <Field label={label} htmlFor={idOf(k)} required={required} hint={hint} error={e(k)}><Input id={idOf(k)} type={type} className={field} value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={!!e(k)} {...rest} /></Field>;
}
function NumberField({ k, label, value, onChange, e, hint, min, max, step = 1, suffix }: { k: string; label: string; value: number; onChange: (value: number) => void; e: StepProps["e"]; hint?: string; min: number; max: number; step?: number; suffix: string }) {
  return (
    <Field label={label} htmlFor={idOf(k)} required hint={hint} error={e(k)}>
      <div className="flex h-12 items-center overflow-hidden rounded-md border border-border-strong bg-surface focus-within:ring-2 focus-within:ring-border-focus">
        <input id={idOf(k)} type="number" inputMode="decimal" min={min} max={max} step={step} value={Number.isFinite(value) ? value : ""} onChange={(event) => onChange(event.target.value === "" ? NaN : Number(event.target.value))} aria-invalid={!!e(k)} className="h-full min-w-0 flex-1 bg-transparent px-3 text-base outline-none sm:text-sm" />
        <span className="flex h-full items-center border-l border-border bg-surface-sunken px-3 text-sm text-fg-muted">{suffix}</span>
      </div>
    </Field>
  );
}
function Select({ k, label, value, onChange, e, options, required, placeholder, hint }: { k: string; label: string; value: string; onChange: (value: string) => void; e: StepProps["e"]; options: { value: string; label: string }[]; required?: boolean; placeholder?: string; hint?: string }) {
  return (
    <Field label={label} htmlFor={idOf(k)} required={required} hint={hint} error={e(k)}>
      <select id={idOf(k)} value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={!!e(k)} className="h-12 w-full rounded-md border border-border-strong bg-surface px-3 text-base text-fg aria-[invalid=true]:border-critical focus-visible:outline-2 focus-visible:outline-focus/30 sm:text-sm">
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </Field>
  );
}
/** Multi-select as large toggle chips: easier on phones than checkboxes in a list. */
function Chips({ k, label, values, options, onChange, e, hint, required }: { k: string; label: string; values: string[]; options: { value: string; label: string }[]; onChange: (values: string[]) => void; e: StepProps["e"]; hint?: string; required?: boolean }) {
  return (
    <fieldset className="grid gap-2" aria-describedby={e(k) ? idOf(k) + "-error" : undefined}>
      <legend className="mb-1 text-sm font-medium">{label}{required ? <span className="ml-0.5 text-critical-text" aria-hidden>*</span> : <span className="ml-1.5 text-xs font-normal text-fg-muted">Optional</span>}</legend>
      <div id={idOf(k)} tabIndex={-1} className="flex flex-wrap gap-2 outline-none">
        {options.map((option) => {
          const on = values.includes(option.value);
          return <button key={option.value} type="button" aria-pressed={on} onClick={() => onChange(on ? values.filter((item) => item !== option.value) : [...values, option.value])}
            className={cn("inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors", on ? "border-primary bg-primary-subtle font-medium text-primary-subtle-foreground" : "border-border bg-surface hover:border-border-strong")}>
            {on && <Check className="size-3.5" aria-hidden />}{option.label}
          </button>;
        })}
      </div>
      {e(k) ? <p id={idOf(k) + "-error"} role="alert" className="text-xs text-critical-text">{e(k)}</p> : hint ? <p className="text-xs text-fg-muted">{hint}</p> : null}
    </fieldset>
  );
}
/** Single choice as cards with a title and a line of explanation. */
function Cards({ k, label, value, options, onChange, e, columns = 2 }: { k: string; label: string; value: string; options: { value: string; label: string; body?: string }[]; onChange: (value: string) => void; e: StepProps["e"]; columns?: 1 | 2 | 3 }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">{label}<span className="ml-0.5 text-critical-text" aria-hidden>*</span></legend>
      <div id={idOf(k)} role="radiogroup" aria-label={label} tabIndex={-1} className={cn("grid gap-2 outline-none", columns === 2 && "sm:grid-cols-2", columns === 3 && "grid-cols-3")}>
        {options.map((option) => (
          <button key={option.value} type="button" role="radio" aria-checked={value === option.value} onClick={() => onChange(option.value)}
            className={cn("flex min-h-12 items-start gap-3 rounded-xl border p-3 text-left transition-colors", value === option.value ? "border-primary bg-primary-subtle/60 ring-1 ring-primary" : "border-border bg-surface hover:border-border-strong")}>
            <span className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border", value === option.value ? "border-primary bg-primary" : "border-border-strong")}>{value === option.value && <span className="size-1.5 rounded-full bg-white" />}</span>
            <span className="min-w-0"><span className="block text-sm font-semibold">{option.label}</span>{option.body && <span className="block text-xs text-fg-muted">{option.body}</span>}</span>
          </button>
        ))}
      </div>
      {e(k) && <p role="alert" className="text-xs text-critical-text">{e(k)}</p>}
    </fieldset>
  );
}
function Toggle({ id, label, body, checked, onChange, disabled }: { id: string; label: string; body?: string; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  return (
    <label htmlFor={id} className={cn("flex items-start gap-3 rounded-xl border border-border p-3", disabled && "opacity-60")}>
      <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{label}</span>{body && <span className="block text-xs text-fg-muted">{body}</span>}</span>
      <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </label>
  );
}
function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <Button type="button" variant="ghost" size="icon-sm" onClick={onClick} aria-label={label}><Trash2 aria-hidden /></Button>;
}

function CompanyStep({ profile, patch, e, clear }: StepProps) {
  const c = profile.company;
  const ie = c.country === "IE";
  const needsNumber = companyTypes.find((type) => type.id === c.companyType)?.needsNumber;
  const set = (key: string, change: (draft: OnboardingProfile) => void) => { patch(change); clear(key); };
  return <>
    <Section title="Registration">
      <Cards k="company.country" label="Registered in" value={c.country} columns={2} e={e} options={[{ value: "GB", label: "United Kingdom", body: "Companies House · SIA" }, { value: "IE", label: "Ireland", body: "CRO · PSA" }]}
        onChange={(value) => set("company.country", (draft) => { draft.company.country = value as "GB" | "IE"; draft.operations.timezone = value === "IE" ? "Europe/Dublin" : "Europe/London"; draft.compliance.licenceTypes = []; })} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Text k="company.legalName" label="Registered legal name" required value={c.legalName} e={e} autoComplete="organization" hint="Exactly as registered, for example Northgate Security Ltd." onChange={(value) => set("company.legalName", (draft) => { draft.company.legalName = value; })} />
        <Text k="company.tradingName" label="Trading name" required value={c.tradingName} e={e} hint="Shown to your staff and clients." onChange={(value) => set("company.tradingName", (draft) => { draft.company.tradingName = value; })} />
      </div>
      <Select k="company.companyType" label="Type of organisation" required value={c.companyType} e={e} placeholder="Choose…" options={companyTypes.map((type) => ({ value: type.id, label: type.label }))} onChange={(value) => set("company.companyType", (draft) => { draft.company.companyType = value as OnboardingProfile["company"]["companyType"]; })} />
      <div className="grid gap-4 sm:grid-cols-2">
        {needsNumber && <Text k="company.companyNumber" label={ie ? "CRO number" : "Companies House number"} required value={c.companyNumber} e={e} className={cn(field, "font-mono uppercase")} autoCapitalize="characters" hint={ie ? "Up to 6 digits." : "8 digits, or 2 letters and 6 digits (SC123456)."} onChange={(value) => set("company.companyNumber", (draft) => { draft.company.companyNumber = value.toUpperCase(); })} />}
        <Text k="company.vatNumber" label="VAT number" value={c.vatNumber} e={e} className={cn(field, "font-mono uppercase")} hint={ie ? "For example IE1234567T." : "For example GB123456789."} onChange={(value) => set("company.vatNumber", (draft) => { draft.company.vatNumber = value.toUpperCase(); })} />
      </div>
    </Section>
    <Section title="Registered address">
      <Text k="company.address.line1" label="Address line 1" required value={c.address.line1} e={e} autoComplete="address-line1" onChange={(value) => set("company.address.line1", (draft) => { draft.company.address.line1 = value; })} />
      <Text k="company.address.line2" label="Address line 2" value={c.address.line2} e={e} autoComplete="address-line2" onChange={(value) => set("company.address.line2", (draft) => { draft.company.address.line2 = value; })} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Text k="company.address.town" label="Town or city" required value={c.address.town} e={e} autoComplete="address-level2" onChange={(value) => set("company.address.town", (draft) => { draft.company.address.town = value; })} />
        <Text k="company.address.county" label={ie ? "County" : "County or region"} value={c.address.county} e={e} autoComplete="address-level1" onChange={(value) => set("company.address.county", (draft) => { draft.company.address.county = value; })} />
        <Text k="company.address.postcode" label={ie ? "Eircode" : "Postcode"} required value={c.address.postcode} e={e} className={cn(field, "uppercase")} autoComplete="postal-code" onChange={(value) => set("company.address.postcode", (draft) => { draft.company.address.postcode = value.toUpperCase(); })} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Text k="company.phone" label="Main phone number" required type="tel" inputMode="tel" value={c.phone} e={e} autoComplete="tel" onChange={(value) => set("company.phone", (draft) => { draft.company.phone = value; })} />
        <Text k="company.website" label="Website" value={c.website} e={e} inputMode="url" placeholder="example.co.uk" onChange={(value) => set("company.website", (draft) => { draft.company.website = value; })} />
      </div>
    </Section>
  </>;
}

function ServicesStep({ profile, patch, e, clear }: StepProps) {
  const s = profile.services;
  return <>
    <Section title="Your organisation">
      <Cards k="services.orgType" label="Which best describes you?" value={s.orgType} e={e} options={orgTypes.map((type) => ({ value: type.id, label: type.label, body: type.body }))} onChange={(value) => { patch((draft) => { draft.services.orgType = value as OnboardingProfile["services"]["orgType"]; }); clear("services.orgType"); }} />
    </Section>
    <Section title="Services and scale">
      <Chips k="services.services" label="Services you provide" required values={s.services} e={e} options={serviceOptions.map((option) => ({ value: option.id, label: option.label }))} onChange={(values) => { patch((draft) => { draft.services.services = values; }); clear("services.services"); }} />
      <Cards k="services.headcount" label="People you employ" value={s.headcount} e={e} columns={3} options={headcountBands.map((band) => ({ value: band, label: band }))} onChange={(value) => { patch((draft) => { draft.services.headcount = value; }); clear("services.headcount"); }} />
      <Chips k="services.regions" label="Where you operate" required values={s.regions} e={e} options={(Object.keys(regionLabels) as Jurisdiction[]).map((region) => ({ value: region, label: regionLabels[region] }))} onChange={(values) => { patch((draft) => { draft.services.regions = values as Jurisdiction[]; }); clear("services.regions"); }} />
    </Section>
  </>;
}

function ComplianceStep({ profile, patch, e, clear }: StepProps) {
  const c = profile.compliance;
  const country = profile.company.country;
  const regulator = regulatorFor(country);
  const set = (key: string, change: (draft: OnboardingProfile) => void) => { patch(change); clear(key); };
  return <>
    <Notice tone="info" title={`Regulator: ${regulator.name} (${regulator.id})`}>Based on where your company is registered. Licence types below match the {regulator.id} scheme.</Notice>
    <Section title={country === "GB" ? "Approved Contractor Scheme" : "PSA licence"}>
      {country === "GB" ? <>
        <Cards k="compliance.acsStatus" label="Your ACS status" value={c.acsStatus} e={e} options={(["approved", "working-towards", "not-approved", "not-applicable"] as const).map((value) => ({ value, label: acsLabel[value] }))} onChange={(value) => set("compliance.acsStatus", (draft) => { draft.compliance.acsStatus = value as OnboardingProfile["compliance"]["acsStatus"]; })} />
        {c.acsStatus === "approved" && <Text k="compliance.acsReference" label="ACS reference" required value={c.acsReference} e={e} className={cn(field, "font-mono")} onChange={(value) => set("compliance.acsReference", (draft) => { draft.compliance.acsReference = value; })} />}
      </> : <Text k="compliance.psaLicence" label="PSA licence number" required={["contractor", "events", "medical"].includes(profile.services.orgType)} inputMode="numeric" value={c.psaLicence} e={e} className={cn(field, "font-mono")} onChange={(value) => set("compliance.psaLicence", (draft) => { draft.compliance.psaLicence = value.replace(/\D/g, ""); })} />}
    </Section>
    <Section title="Staff licensing and screening" body="Vardren checks these when you roster people and reminds you before anything expires.">
      <Chips k="compliance.licenceTypes" label="Licences your staff hold" required values={c.licenceTypes} e={e} options={licenceOptions[country].map((value) => ({ value, label: value }))} onChange={(values) => set("compliance.licenceTypes", (draft) => { draft.compliance.licenceTypes = values; })} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select k="compliance.vettingStandard" label="Screening standard" required value={c.vettingStandard} e={e} placeholder="Choose…" options={vettingStandards.map((value) => ({ value, label: value }))} onChange={(value) => set("compliance.vettingStandard", (draft) => { draft.compliance.vettingStandard = value; })} />
        <Cards k="compliance.licenceReminderDays" label="Remind me before expiry" value={String(c.licenceReminderDays)} e={e} columns={3} options={reminderOptions.map((days) => ({ value: String(days), label: `${days} days` }))} onChange={(value) => set("compliance.licenceReminderDays", (draft) => { draft.compliance.licenceReminderDays = Number(value); })} />
      </div>
      <Toggle id="ob-compliance-rightToWork" label="Record right to work checks" body="Required before anyone can be rostered." checked={c.rightToWork} onChange={(value) => patch((draft) => { draft.compliance.rightToWork = value; })} />
      <Chips k="compliance.trainingCourses" label="Training you track" values={c.trainingCourses} e={e} hint="Each becomes a course in Compliance, with expiry reminders." options={trainingOptions.map((value) => ({ value, label: value }))} onChange={(values) => set("compliance.trainingCourses", (draft) => { draft.compliance.trainingCourses = values; })} />
    </Section>
    <Section title="Insurance" body="Optional. We remind you before renewal.">
      <div className="grid gap-4 sm:grid-cols-3">
        <Text k="compliance.insurer" label="Insurer" value={c.insurer} e={e} onChange={(value) => set("compliance.insurer", (draft) => { draft.compliance.insurer = value; })} />
        <Text k="compliance.publicLiabilityCover" label="Public liability cover" inputMode="decimal" placeholder={country === "IE" ? "€6,500,000" : "£10,000,000"} value={c.publicLiabilityCover} e={e} onChange={(value) => set("compliance.publicLiabilityCover", (draft) => { draft.compliance.publicLiabilityCover = value; })} />
        <Text k="compliance.insuranceRenewal" label="Renewal date" type="date" value={c.insuranceRenewal} e={e} onChange={(value) => set("compliance.insuranceRenewal", (draft) => { draft.compliance.insuranceRenewal = value; })} />
      </div>
    </Section>
  </>;
}

function ContactsStep({ profile, patch, e, clear }: StepProps) {
  const c = profile.contacts;
  const set = (key: string, change: (draft: OnboardingProfile) => void) => { patch(change); clear(key); };
  return <>
    <Section title="Main contact" body="The person clients and Vardren contact about your account.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Text k="contacts.primary.name" label="Name" required value={c.primary.name} e={e} autoComplete="name" onChange={(value) => set("contacts.primary.name", (draft) => { draft.contacts.primary.name = value; })} />
        <Text k="contacts.primary.role" label="Job title" value={c.primary.role} e={e} autoComplete="organization-title" onChange={(value) => set("contacts.primary.role", (draft) => { draft.contacts.primary.role = value; })} />
        <Text k="contacts.primary.email" label="Email" required type="email" inputMode="email" value={c.primary.email} e={e} autoComplete="email" onChange={(value) => set("contacts.primary.email", (draft) => { draft.contacts.primary.email = value; })} />
        <Text k="contacts.primary.phone" label="Phone" required type="tel" inputMode="tel" value={c.primary.phone} e={e} autoComplete="tel" onChange={(value) => set("contacts.primary.phone", (draft) => { draft.contacts.primary.phone = value; })} />
      </div>
    </Section>
    <Section title="24-hour operations" body="Shown to officers in the field app and used for escalations.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Text k="contacts.operations.name" label="Control room or duty manager" value={c.operations.name} e={e} placeholder="Control room" onChange={(value) => set("contacts.operations.name", (draft) => { draft.contacts.operations.name = value; })} />
        <Text k="contacts.operations.phone" label="24-hour number" required type="tel" inputMode="tel" value={c.operations.phone} e={e} onChange={(value) => set("contacts.operations.phone", (draft) => { draft.contacts.operations.phone = value; })} />
        <Text k="contacts.operations.email" label="Operations email" type="email" inputMode="email" value={c.operations.email} e={e} onChange={(value) => set("contacts.operations.email", (draft) => { draft.contacts.operations.email = value; })} />
        <Text k="contacts.billingEmail" label="Accounts email" type="email" inputMode="email" value={c.billingEmail} e={e} onChange={(value) => set("contacts.billingEmail", (draft) => { draft.contacts.billingEmail = value; })} />
      </div>
    </Section>
    <Section title="Data protection" body="Who handles subject access requests and data protection questions.">
      <div className="grid gap-4 sm:grid-cols-3">
        <Text k="contacts.dataProtection.name" label="Data protection lead" value={c.dataProtection.name} e={e} onChange={(value) => set("contacts.dataProtection.name", (draft) => { draft.contacts.dataProtection.name = value; })} />
        <Text k="contacts.dataProtection.email" label="Email" type="email" inputMode="email" value={c.dataProtection.email} e={e} onChange={(value) => set("contacts.dataProtection.email", (draft) => { draft.contacts.dataProtection.email = value; })} />
        <Text k="contacts.icoNumber" label={profile.company.country === "IE" ? "DPC reference" : "ICO registration"} value={c.icoNumber} e={e} className={cn(field, "font-mono uppercase")} onChange={(value) => set("contacts.icoNumber", (draft) => { draft.contacts.icoNumber = value.toUpperCase(); })} />
      </div>
    </Section>
  </>;
}

function SitesStep({ profile, patch, e, clear }: StepProps) {
  const { clients, sites } = profile.sites;
  const suggest = (name: string) => name.split(/\s+/).filter(Boolean).map((word) => word[0]).join("").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  return <>
    <Section title="Clients" body={profile.services.orgType === "in-house" ? "Optional for in-house teams: add departments or business units if you report to them separately." : "The organisations you provide services to."}>
      {clients.length === 0 && <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-fg-muted">No clients yet. Add your first client below.</p>}
      {clients.map((client, index) => (
        <div key={index} className="grid gap-3 rounded-xl border border-border bg-surface-sunken/40 p-4">
          <div className="flex items-center gap-2"><Building2 className="size-4 text-fg-muted" aria-hidden /><p className="min-w-0 flex-1 truncate text-sm font-semibold">{client.name || `Client ${index + 1}`}</p><RemoveButton label={`Remove ${client.name || "client"}`} onClick={() => patch((draft) => { const removed = draft.sites.clients.splice(index, 1)[0]; draft.sites.sites.forEach((site) => { if (site.client === removed.name) site.client = ""; }); })} /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Text k={`sites.clients.${index}.name`} label="Client name" required value={client.name} e={e} onChange={(value) => { patch((draft) => { const before = draft.sites.clients[index].name; draft.sites.clients[index].name = value; draft.sites.sites.forEach((site) => { if (site.client === before) site.client = value; }); }); clear(`sites.clients.${index}.name`); }} />
            <Text k={`sites.clients.${index}.sector`} label="Sector" value={client.sector} e={e} placeholder="Retail, NHS, events…" onChange={(value) => patch((draft) => { draft.sites.clients[index].sector = value; })} />
          </div>
        </div>
      ))}
      <Button type="button" variant="secondary" onClick={() => patch((draft) => { draft.sites.clients.push({ name: "", sector: "" }); })}><Plus aria-hidden /> Add client</Button>
    </Section>
    <Section title="Sites" body="Each site gets its own records, rosters and reports. Codes appear on references, for example GC-INC-0001.">
      {e("sites.sites") && <p role="alert" id={idOf("sites.sites")} tabIndex={-1} className="text-sm text-critical-text">{e("sites.sites")}</p>}
      {sites.map((site, index) => (
        <div key={site.id ?? index} className="grid gap-4 rounded-xl border border-border bg-surface-sunken/40 p-4">
          <div className="flex items-center gap-2"><MapPin className="size-4 text-fg-muted" aria-hidden /><p className="min-w-0 flex-1 truncate text-sm font-semibold">{site.name || `Site ${index + 1}`}</p>{site.id ? <Badge tone="success">Saved</Badge> : <RemoveButton label={`Remove ${site.name || "site"}`} onClick={() => patch((draft) => { draft.sites.sites.splice(index, 1); })} />}</div>
          <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
            <Text k={`sites.sites.${index}.name`} label="Site name" required value={site.name} e={e} onChange={(value) => { patch((draft) => { const s = draft.sites.sites[index]; if (!s.id && (!s.code || s.code === suggest(s.name))) s.code = suggest(value); s.name = value; }); clear(`sites.sites.${index}.name`); clear(`sites.sites.${index}.code`); }} />
            <Text k={`sites.sites.${index}.code`} label="Code" required value={site.code} e={e} className={cn(field, "font-mono uppercase")} maxLength={12} onChange={(value) => { patch((draft) => { draft.sites.sites[index].code = value.toUpperCase().replace(/[^A-Z0-9-]/g, ""); }); clear(`sites.sites.${index}.code`); }} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select k={`sites.sites.${index}.client`} label="Client" value={site.client} e={e} placeholder={clients.length ? "No client" : "Add clients above"} options={clients.filter((client) => client.name.trim()).map((client) => ({ value: client.name, label: client.name }))} onChange={(value) => { patch((draft) => { draft.sites.sites[index].client = value; }); clear(`sites.sites.${index}.client`); }} />
            <Select k={`sites.sites.${index}.jurisdiction`} label="Legal jurisdiction" required value={site.jurisdiction} e={e} hint="Sets the law and wording used in reports." options={siteJurisdictions.map((value) => ({ value, label: regionLabels[value] }))} onChange={(value) => patch((draft) => { draft.sites.sites[index].jurisdiction = value as typeof site.jurisdiction; })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
            <Text k={`sites.sites.${index}.address`} label="Address" value={site.address} e={e} onChange={(value) => patch((draft) => { draft.sites.sites[index].address = value; })} />
            <Text k={`sites.sites.${index}.postcode`} label="Postcode" value={site.postcode} e={e} className={cn(field, "uppercase")} onChange={(value) => { patch((draft) => { draft.sites.sites[index].postcode = value.toUpperCase(); }); clear(`sites.sites.${index}.postcode`); }} />
          </div>
        </div>
      ))}
      <Button type="button" variant="secondary" onClick={() => { patch((draft) => { draft.sites.sites.push({ name: "", code: "", client: draft.sites.clients[0]?.name ?? "", address: "", postcode: "", jurisdiction: draft.services.regions.find((region) => region !== "ireland") as typeof sites[number]["jurisdiction"] ?? "scotland" }); }); clear("sites.sites"); }}><Plus aria-hidden /> Add site</Button>
    </Section>
  </>;
}

function OperationsStep({ profile, patch, e, clear }: StepProps) {
  const o = profile.operations;
  const currency = profile.company.country === "IE" ? "€" : "£";
  const num = (key: keyof OnboardingProfile["operations"]) => (value: number) => { patch((draft) => { (draft.operations as Record<string, unknown>)[key] = value; }); clear(`operations.${key}`); };
  return <>
    <Section title="Calendar">
      <div className="grid gap-4 sm:grid-cols-2">
        <Select k="operations.timezone" label="Time zone" required value={o.timezone} e={e} options={[{ value: "Europe/London", label: "UK (Europe/London)" }, { value: "Europe/Dublin", label: "Ireland (Europe/Dublin)" }]} onChange={(value) => patch((draft) => { draft.operations.timezone = value as typeof o.timezone; })} />
        <Select k="operations.weekStart" label="Rota week starts" required value={o.weekStart} e={e} options={[{ value: "Monday", label: "Monday" }, { value: "Sunday", label: "Sunday" }]} onChange={(value) => patch((draft) => { draft.operations.weekStart = value as typeof o.weekStart; })} />
      </div>
    </Section>
    <Section title="Shift patterns" body="Your usual shifts. They become templates in Workforce so rosters take seconds to build.">
      {e("operations.shiftPatterns") && <p role="alert" id={idOf("operations.shiftPatterns")} tabIndex={-1} className="text-sm text-critical-text">{e("operations.shiftPatterns")}</p>}
      {o.shiftPatterns.map((pattern, index) => (
        <div key={index} className="grid gap-4 rounded-xl border border-border bg-surface-sunken/40 p-4">
          <div className="flex items-center gap-2"><Clock3 className="size-4 text-fg-muted" aria-hidden /><p className="min-w-0 flex-1 truncate text-sm font-semibold">{pattern.name || `Pattern ${index + 1}`} <span className="font-normal text-fg-muted">· {shiftHours(pattern.start, pattern.end) || 0} hours</span></p><RemoveButton label={`Remove ${pattern.name || "shift pattern"}`} onClick={() => patch((draft) => { draft.operations.shiftPatterns.splice(index, 1); })} /></div>
          <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_8rem_7rem_7rem]">
            <div className="col-span-2 sm:col-span-1"><Text k={`operations.shiftPatterns.${index}.name`} label="Name" required value={pattern.name} e={e} onChange={(value) => { patch((draft) => { draft.operations.shiftPatterns[index].name = value; }); clear(`operations.shiftPatterns.${index}.name`); }} /></div>
            <Select k={`operations.shiftPatterns.${index}.kind`} label="Type" required value={pattern.kind} e={e} options={["Day", "Night", "Early", "Late", "Other"].map((value) => ({ value, label: value }))} onChange={(value) => patch((draft) => { draft.operations.shiftPatterns[index].kind = value as typeof pattern.kind; })} />
            <Text k={`operations.shiftPatterns.${index}.start`} label="Starts" required type="time" value={pattern.start} e={e} onChange={(value) => { patch((draft) => { draft.operations.shiftPatterns[index].start = value; }); clear(`operations.shiftPatterns.${index}.end`); }} />
            <Text k={`operations.shiftPatterns.${index}.end`} label="Ends" required type="time" value={pattern.end} e={e} onChange={(value) => { patch((draft) => { draft.operations.shiftPatterns[index].end = value; }); clear(`operations.shiftPatterns.${index}.end`); }} />
          </div>
          <Chips k={`operations.shiftPatterns.${index}.days`} label="Days" required values={pattern.days} e={e} options={days.map((day) => ({ value: day, label: day.slice(0, 3) }))} onChange={(values) => { patch((draft) => { draft.operations.shiftPatterns[index].days = days.filter((day) => values.includes(day)); }); clear(`operations.shiftPatterns.${index}.days`); }} />
        </div>
      ))}
      <Button type="button" variant="secondary" onClick={() => { patch((draft) => { draft.operations.shiftPatterns.push({ name: "", kind: "Day", start: "08:00", end: "16:00", days: days.slice(0, 5) }); }); clear("operations.shiftPatterns"); }}><Plus aria-hidden /> Add shift pattern</Button>
    </Section>
    <Section title="Pay and overtime" body="Defaults for new staff. Individual rates can be set in Payroll.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Text k="operations.hourlyRate" label={`Standard hourly rate (${currency})`} inputMode="decimal" placeholder="12.75" value={o.hourlyRate} e={e} onChange={(value) => { patch((draft) => { draft.operations.hourlyRate = value; }); clear("operations.hourlyRate"); }} />
        <Text k="operations.nightPremium" label={`Night premium (${currency} per hour)`} inputMode="decimal" placeholder="1.00" value={o.nightPremium} e={e} onChange={(value) => { patch((draft) => { draft.operations.nightPremium = value; }); clear("operations.nightPremium"); }} />
        <NumberField k="operations.overtimeAfterHours" label="Overtime after" suffix="hours / week" min={8} max={72} value={o.overtimeAfterHours} e={e} onChange={num("overtimeAfterHours")} />
        <NumberField k="operations.overtimeMultiplier" label="Overtime rate" suffix="× standard" min={1} max={3} step={0.25} value={o.overtimeMultiplier} e={e} onChange={num("overtimeMultiplier")} />
      </div>
    </Section>
    <Section title="Working time and welfare" body="Used to warn schedulers before a roster breaks your rules.">
      <div className="grid gap-4 sm:grid-cols-3">
        <NumberField k="operations.maxShiftHours" label="Longest shift" suffix="hours" min={4} max={16} value={o.maxShiftHours} e={e} onChange={num("maxShiftHours")} />
        <NumberField k="operations.minRestHours" label="Rest between shifts" suffix="hours" min={8} max={24} value={o.minRestHours} e={e} hint={o.minRestHours < 11 ? "Below the usual 11-hour daily rest." : undefined} onChange={num("minRestHours")} />
        <NumberField k="operations.weeklyHoursLimit" label="Weekly limit" suffix="hours" min={8} max={72} value={o.weeklyHoursLimit} e={e} onChange={num("weeklyHoursLimit")} />
      </div>
      <Toggle id="ob-operations-trackOptOuts" label="Track 48-hour opt-outs" body="Record who has opted out of the weekly limit, with the signed date." checked={o.trackOptOuts} onChange={(value) => patch((draft) => { draft.operations.trackOptOuts = value; })} />
      <NumberField k="operations.loneWorkerMinutes" label="Lone worker check-in every" suffix="minutes" min={15} max={240} step={5} value={o.loneWorkerMinutes} e={e} hint="Missed check-ins alert control automatically." onChange={num("loneWorkerMinutes")} />
    </Section>
  </>;
}

function ModulesStep({ profile, patch, e, clear, apps, recommended }: StepProps & { apps: OnboardingApp[]; recommended: string[] }) {
  const on = new Set(profile.modules.apps);
  const toggle = (id: string, value: boolean) => { patch((draft) => { const set = new Set(draft.modules.apps); if (value) set.add(id); else set.delete(id); set.add("admin"); draft.modules.apps = apps.map((app) => app.id).filter((item) => set.has(item)); }); clear("modules.apps"); };
  return <>
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/30 bg-primary-subtle/40 p-4">
      <Sparkles className="size-5 text-primary" aria-hidden />
      <p className="min-w-0 flex-1 text-sm">We recommend <strong>{recommended.length} applications</strong> for {orgTypes.find((type) => type.id === profile.services.orgType)?.label.toLowerCase() ?? "your organisation"}.</p>
      <Button type="button" size="sm" variant="secondary" onClick={() => { patch((draft) => { draft.modules.apps = [...recommended]; }); clear("modules.apps"); }}>Use recommended</Button>
    </div>
    {e("modules.apps") && <p role="alert" id={idOf("modules.apps")} tabIndex={-1} className="text-sm text-critical-text">{e("modules.apps")}</p>}
    {(Object.keys(groupLabels) as (keyof typeof groupLabels)[]).map((group) => (
      <Section key={group} title={groupLabels[group]}>
        <div className="grid gap-2">
          {apps.filter((app) => app.group === group).map((app) => (
            <label key={app.id} htmlFor={"ob-app-" + app.id} className={cn("flex items-start gap-3 rounded-xl border p-3 transition-colors", on.has(app.id) ? "border-primary/50 bg-primary-subtle/30" : "border-border")}>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">{app.name}{recommended.includes(app.id) && <Badge tone="info">Recommended</Badge>}{app.locked && <Badge>Always on</Badge>}</span>
                <span className="block text-xs text-fg-muted">{app.description}</span>
              </span>
              <Switch id={"ob-app-" + app.id} checked={on.has(app.id) || app.locked} disabled={app.locked} onCheckedChange={(value) => toggle(app.id, value)} />
            </label>
          ))}
        </div>
      </Section>
    ))}
  </>;
}

function TeamStep({ profile, patch, e, clear, twoFactor }: StepProps & { twoFactor: boolean }) {
  const t = profile.team;
  const sites = profile.sites.sites;
  return <>
    <Section title="Invite people" body="They get a private link to set their own password. Invitations are sent when you launch, after you confirm your PIN.">
      {t.invites.length === 0 && <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-fg-muted">Nobody added yet. Start with your managers and supervisors; you can invite officers at any time.</p>}
      {t.invites.map((invite, index) => (
        <div key={index} className="grid gap-4 rounded-xl border border-border bg-surface-sunken/40 p-4">
          <div className="flex items-center gap-2"><UserRound className="size-4 text-fg-muted" aria-hidden /><p className="min-w-0 flex-1 truncate text-sm font-semibold">{invite.email || `Person ${index + 1}`}</p><RemoveButton label={`Remove ${invite.email || "invitation"}`} onClick={() => patch((draft) => { draft.team.invites.splice(index, 1); })} /></div>
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_14rem]">
            <Text k={`team.invites.${index}.email`} label="Email" required type="email" inputMode="email" value={invite.email} e={e} onChange={(value) => { patch((draft) => { draft.team.invites[index].email = value; }); clear(`team.invites.${index}.email`); }} />
            <Select k={`team.invites.${index}.roleId`} label="Role" required value={invite.roleId} e={e} options={inviteRoles.map((role) => ({ value: role.id, label: role.label }))} onChange={(value) => patch((draft) => { draft.team.invites[index].roleId = value; })} />
          </div>
          <p className="-mt-2 text-xs text-fg-muted">{inviteRoles.find((role) => role.id === invite.roleId)?.body}</p>
          {sites.length > 1 && <Chips k={`team.invites.${index}.siteCodes`} label="Sites" hint="Leave empty for every site." values={invite.siteCodes} e={e} options={sites.map((site) => ({ value: site.code, label: site.name || site.code }))} onChange={(values) => patch((draft) => { draft.team.invites[index].siteCodes = values; })} />}
        </div>
      ))}
      <Button type="button" variant="secondary" onClick={() => patch((draft) => { draft.team.invites.push({ email: "", roleId: draft.team.invites.length ? "security-officer" : "ops-manager", siteCodes: [] }); })}><Mail aria-hidden /> Add person</Button>
    </Section>
    <Section title="Sign-in security">
      {!twoFactor && <Notice tone="warning" title="Your account has no authenticator yet">Turn on two-factor in Account security first, then you can require it for everyone.</Notice>}
      <Toggle id={idOf("team.requireMfa")} label="Require two-factor for everyone" body="Strongly recommended. People set up an authenticator app at their first sign-in." checked={t.requireMfa} disabled={!twoFactor} onChange={(value) => { patch((draft) => { draft.team.requireMfa = value; }); clear("team.requireMfa"); }} />
      {e("team.requireMfa") && <p role="alert" className="text-xs text-critical-text">{e("team.requireMfa")}</p>}
      <Select k="team.sessionHours" label="Sign people out after" required value={String(t.sessionHours)} e={e} options={[1, 2, 4, 8].map((hours) => ({ value: String(hours), label: `${hours} hour${hours > 1 ? "s" : ""}` }))} onChange={(value) => patch((draft) => { draft.team.sessionHours = Number(value); })} />
    </Section>
  </>;
}

function ReviewStep({ profile, snap, options, goTo }: { profile: OnboardingProfile; snap: OnboardingSnapshot; options: Parameters<typeof validateOnboardingStep>[2]; goTo: (step: OnboardingStep) => void }) {
  const p = profile;
  const roleName = (id: string) => inviteRoles.find((role) => role.id === id)?.label ?? id;
  const appName = (id: string) => snap.apps.find((app) => app.id === id)?.name ?? id;
  const rows: { step: OnboardingStep; items: [string, string][] }[] = [
    { step: "company", items: [["Legal name", p.company.legalName], ["Trading as", p.company.tradingName], ["Registration", `${companyTypes.find((type) => type.id === p.company.companyType)?.label ?? "—"}${p.company.companyNumber ? " · " + p.company.companyNumber : ""}`], ["Address", [p.company.address.line1, p.company.address.town, p.company.address.postcode].filter(Boolean).join(", ")]] },
    { step: "services", items: [["Organisation", orgTypes.find((type) => type.id === p.services.orgType)?.label ?? "—"], ["Services", p.services.services.map((id) => serviceOptions.find((option) => option.id === id)?.label ?? id).join(", ")], ["Size", p.services.headcount ? `${p.services.headcount} people` : "—"], ["Regions", p.services.regions.map((region) => regionLabels[region]).join(", ")]] },
    { step: "compliance", items: [["Regulator", regulatorFor(p.company.country).name], [p.company.country === "GB" ? "ACS" : "PSA licence", p.company.country === "GB" ? (p.compliance.acsStatus ? acsLabel[p.compliance.acsStatus] : "—") + (p.compliance.acsReference ? ` · ${p.compliance.acsReference}` : "") : p.compliance.psaLicence || "—"], ["Licences", p.compliance.licenceTypes.join(", ")], ["Screening", p.compliance.vettingStandard], ["Training", `${p.compliance.trainingCourses.length} courses`]] },
    { step: "contacts", items: [["Main contact", `${p.contacts.primary.name} · ${p.contacts.primary.email}`], ["24-hour line", p.contacts.operations.phone]] },
    { step: "sites", items: [["Clients", p.sites.clients.map((client) => client.name).join(", ") || "None"], ["Sites", p.sites.sites.map((site) => `${site.name} (${site.code})`).join(", ")]] },
    { step: "operations", items: [["Shift patterns", p.operations.shiftPatterns.map((pattern) => `${pattern.name} ${pattern.start}–${pattern.end}`).join(", ")], ["Working time", `${p.operations.maxShiftHours}h max shift · ${p.operations.minRestHours}h rest · ${p.operations.weeklyHoursLimit}h week`], ["Lone worker", `Check in every ${p.operations.loneWorkerMinutes} minutes`]] },
    { step: "modules", items: [["Applications", p.modules.apps.map(appName).join(", ")]] },
    { step: "team", items: [["Invitations", p.team.invites.length ? p.team.invites.map((invite) => `${invite.email} (${roleName(invite.roleId)})`).join(", ") : "None yet"], ["Two-factor", p.team.requireMfa ? "Required for everyone" : "Optional"], ["Sessions", `${p.team.sessionHours} hours`]] },
  ];
  const problems = onboardingSteps.filter((step) => step !== "review" && Object.keys(validateOnboardingStep(step, p, options)).length);
  return <>
    {problems.length > 0 ? <Notice tone="warning" title="A few sections need attention">{problems.map((step) => onboardingStepInfo[step].label).join(", ")}. Use Edit to finish them.</Notice>
      : snap.completedAt ? <Notice tone="success" title="Your workspace is live">Changes here update your settings. Records created during setup are not duplicated.</Notice>
      : <Notice tone="info" title="What launching does">Applies your applications, terminology and security settings, creates your clients, shift templates, training courses and pay rate, then sends your invitations.</Notice>}
    {rows.map((row) => (
      <section key={row.step} className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          {problems.includes(row.step) ? <span className="size-2 rounded-full bg-warning" aria-hidden /> : <CheckCircle2 className="size-4 text-success" aria-hidden />}
          <h2 className="min-w-0 flex-1 text-sm font-semibold">{onboardingStepInfo[row.step].title}{problems.includes(row.step) && <span className="sr-only"> (needs attention)</span>}</h2>
          <button type="button" className="rounded-full px-2 py-1 text-sm font-medium text-link hover:bg-surface-hover" onClick={() => goTo(row.step)}>Edit<span className="sr-only"> {onboardingStepInfo[row.step].label}</span></button>
        </div>
        <dl className="grid divide-y divide-border text-sm">
          {row.items.map(([label, value]) => <div key={label} className="grid gap-0.5 px-4 py-2.5 sm:grid-cols-[10rem_1fr] sm:gap-3"><dt className="text-fg-muted">{label}</dt><dd className="min-w-0 break-words font-medium">{value || "—"}</dd></div>)}
        </dl>
      </section>
    ))}
  </>;
}

function Launched({ heading, launch, organization, onDone }: { heading: React.RefObject<HTMLHeadingElement | null>; launch: { phase: "sending" | "done"; sent: number; total: number; failed: string[]; emailed: number }; organization: string; onDone: () => void }) {
  const sending = launch.phase === "sending";
  return (
    <div className="grid h-full place-items-center overflow-y-auto bg-background p-6">
      <div className="auth-step grid w-full max-w-lg gap-5 text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-primary-subtle text-primary-subtle-foreground">{sending ? <Loader2 className="size-7 animate-spin" aria-hidden /> : <Rocket className="size-7" aria-hidden />}</span>
        <h1 ref={heading} tabIndex={-1} className="text-3xl font-semibold tracking-tight outline-none">{sending ? "Launching your workspace…" : `${organization} is ready`}</h1>
        <p className="text-fg-secondary" role="status">{sending ? `Sending invitations: ${launch.sent} of ${launch.total}` : launch.total ? `${launch.sent} of ${launch.total} invitations created${launch.emailed ? `, ${launch.emailed} emailed` : ""}.` : "Your settings, applications and starting records are in place."}</p>
        {!sending && launch.failed.length > 0 && <Notice tone="warning" title="Some invitations were not sent">{launch.failed.join(", ")}. Send them from Administration, then Users. If you were asked for a PIN, set one from the account menu first.</Notice>}
        {!sending && launch.total > launch.emailed && launch.sent > 0 && <Notice tone="info" title="Share the remaining links">Email sending is not connected yet, so copy those invitation links from Administration, then Users.</Notice>}
        {!sending && <Button size="lg" onClick={onDone} className="mx-auto">Open your workspace <ArrowRight aria-hidden /></Button>}
      </div>
    </div>
  );
}
