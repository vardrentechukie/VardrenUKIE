"use client";
import * as React from "react";
import { AlertTriangle, ArrowLeft, CalendarClock, Check, CheckCircle2, Eye, EyeOff, Info, Lock, MapPin, Route, ShieldCheck, Timer, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { Wordmark, PoweredByVardren } from "@/components/brand/wordmark";
import { Input } from "@/components/ui/input";

/*
 * Visual building blocks for the sign-in and signup screens.
 * Layout: a dark "control room" brand panel beside the form on wide screens; a compact brand band above a raised form sheet on phones.
 * Everything here is presentation only. The auth flow and its calls live in ./auth.tsx.
 */

export const TAGLINE = ["Your workforce.", "Your operations.", "One platform."] as const;

type Brand = { headline?: string | null; message?: string | null } | undefined;

export function AuthShell({ brand, mode, onMode, children, footer }: { brand: Brand; mode?: "signin" | "signup"; onMode?: (mode: "signin" | "signup") => void; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="grid h-full overflow-y-auto bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <BrandPanel brand={brand} />
      <main className="relative flex min-h-full min-w-0 flex-col">
        <MobileHero brand={brand} />
        <div className="relative z-10 -mt-6 flex flex-1 flex-col rounded-t-[28px] bg-background px-5 pb-8 pt-6 shadow-[0_-12px_32px_-12px_rgb(0_0_0/0.35)] sm:px-8 lg:mt-0 lg:rounded-none lg:px-12 lg:pt-10 lg:shadow-none">
          <div className="hidden items-center justify-end lg:flex">{mode && onMode && <ModeSwitch mode={mode} onMode={onMode} />}</div>
          {mode && onMode && <div className="mb-6 lg:hidden"><ModeSwitch mode={mode} onMode={onMode} block /></div>}
          <div className="mx-auto flex w-full max-w-[26rem] flex-1 flex-col justify-center gap-6 lg:py-8">{children}</div>
          <footer className="mx-auto mt-8 grid w-full max-w-[26rem] gap-2 text-center text-xs text-fg-muted">
            {footer}
            <p className="flex items-center justify-center gap-1.5"><Lock className="size-3" aria-hidden /> Secure access for authorised personnel. Every sign-in is recorded.</p>
          </footer>
        </div>
      </main>
    </div>
  );
}

function ModeSwitch({ mode, onMode, block }: { mode: "signin" | "signup"; onMode: (mode: "signin" | "signup") => void; block?: boolean }) {
  return (
    <div role="group" aria-label="Choose" className={cn("inline-grid grid-cols-2 rounded-full border border-border bg-surface-sunken p-1 text-sm", block && "grid w-full")}>
      {(["signin", "signup"] as const).map((item) => (
        <button key={item} type="button" aria-pressed={mode === item} onClick={() => onMode(item)}
          className={cn("min-h-9 rounded-full px-4 font-medium transition-colors duration-150", mode === item ? "bg-background text-fg shadow-sm ring-1 ring-border" : "text-fg-muted hover:text-fg")}>
          {item === "signin" ? "Sign in" : "Create organisation"}
        </button>
      ))}
    </div>
  );
}

/** Wide screens: the brand story and a live-operations preview built from the product's own concepts. */
function BrandPanel({ brand }: { brand: Brand }) {
  return (
    <aside className="relative hidden min-h-full flex-col overflow-hidden bg-[#0F0F12] p-10 text-white lg:flex xl:p-14" aria-label="About Vardren">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(48rem_32rem_at_85%_-10%,rgb(99_91_223/0.45),transparent_70%),radial-gradient(36rem_28rem_at_-10%_110%,rgb(127_120_232/0.22),transparent_70%)]" />
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(to_right,#fff_1px,transparent_1px),linear-gradient(to_bottom,#fff_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_70%_60%_at_60%_40%,#000,transparent_80%)]" />
      <div className="relative z-10"><Wordmark tenant tone="reverse" height={30} /></div>
      <div className="relative z-10 mt-auto grid gap-10 pt-16">
        <div className="grid gap-5">
          <h2 className="text-[2.6rem] font-semibold leading-[1.05] tracking-[-0.035em] xl:text-5xl">
            {brand?.headline ? brand.headline : TAGLINE.map((line, index) => <span key={line} className={cn("block", index === 2 && "bg-gradient-to-r from-[#A5A0F0] to-[#7F78E8] bg-clip-text text-transparent")}>{line}</span>)}
          </h2>
          <p className="max-w-md text-[15px] leading-relaxed text-white/65">{brand?.message || "Rostering, HR, compliance, frontline operations and command and control for security teams across the UK and Ireland."}</p>
        </div>
        <OpsPreview />
        <ul className="grid gap-2.5 text-sm text-white/60">
          <li className="flex items-center gap-2.5"><ShieldCheck className="size-4 text-[#A5A0F0]" aria-hidden /> Two-factor sign-in and step-up checks for sensitive records</li>
          <li className="flex items-center gap-2.5"><MapPin className="size-4 text-[#A5A0F0]" aria-hidden /> Data held in London</li>
          <li className="flex items-center gap-2.5"><Lock className="size-4 text-[#A5A0F0]" aria-hidden /> Every sign-in and record view is audited</li>
        </ul>
      </div>
      <div className="relative z-10 mt-10"><PoweredByVardren className="text-white/40" /></div>
    </aside>
  );
}

/** Decorative: three product moments, staggered in. Hidden from assistive technology because it is illustration, not data. */
function OpsPreview() {
  const cards = [
    { Icon: CalendarClock, title: "Tonight's roster", meta: "14 officers on duty · 0 gaps", tone: "text-[#A5A0F0]" },
    { Icon: Route, title: "Patrol · Loading bay route", meta: "6 of 8 checkpoints scanned", tone: "text-[#7F78E8]", progress: 75 },
    { Icon: Timer, title: "Lone worker check-in", meta: "Checked in safe · 02:14", tone: "text-emerald-300", done: true },
  ];
  return (
    <div aria-hidden className="grid max-w-md gap-2.5">
      {cards.map(({ Icon, title, meta, tone, progress, done }, index) => (
        <div key={title} style={{ animationDelay: `${120 + index * 110}ms` }} className={cn("auth-rise flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 backdrop-blur-sm", index === 1 && "ml-6", index === 2 && "ml-12")}>
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/[0.06]"><Icon className={cn("size-5", tone)} /></span>
          <span className="grid min-w-0 flex-1 gap-1">
            <span className="truncate text-sm font-medium text-white/90">{title}</span>
            <span className="truncate text-xs text-white/50">{meta}</span>
            {progress !== undefined && <span className="h-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-gradient-to-r from-[#635BDF] to-[#A5A0F0]" style={{ width: `${progress}%` }} /></span>}
          </span>
          {done ? <CheckCircle2 className="size-5 text-emerald-300" /> : index === 0 ? <Users className="size-4 text-white/40" /> : null}
        </div>
      ))}
    </div>
  );
}

/** Phones and tablets: a short brand band. The form sheet overlaps its lower edge. */
function MobileHero({ brand }: { brand: Brand }) {
  return (
    <div className="relative overflow-hidden bg-[#0F0F12] px-5 pb-12 pt-6 text-white sm:px-8 lg:hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(28rem_16rem_at_100%_0%,rgb(99_91_223/0.5),transparent_70%)]" />
      <div className="relative z-10 grid gap-5">
        <Wordmark tenant tone="reverse" height={24} />
        <p className="text-[1.35rem] font-semibold leading-tight tracking-[-0.02em]">
          {brand?.headline ? brand.headline : <>{TAGLINE[0]} {TAGLINE[1]} <span className="text-[#A5A0F0]">{TAGLINE[2]}</span></>}
        </p>
      </div>
    </div>
  );
}

/** Numbered step rail. Completed steps show a tick; the current one is announced. */
export function StepRail({ labels, current }: { labels: string[]; current: number }) {
  return (
    <nav aria-label="Progress" className="grid gap-3">
      <ol className="flex items-center gap-1.5">
        {labels.map((label, index) => {
          const state = index < current ? "done" : index === current ? "current" : "todo";
          return (
            <li key={label} aria-current={state === "current" ? "step" : undefined} className="flex flex-1 items-center gap-1.5 last:flex-none">
              <span title={label} className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold transition-colors duration-200",
                state === "done" && "bg-primary text-primary-foreground", state === "current" && "bg-primary-subtle text-primary-subtle-foreground ring-2 ring-primary", state === "todo" && "bg-surface-sunken text-fg-muted ring-1 ring-border")}>
                {state === "done" ? <Check className="size-3.5" aria-hidden /> : index + 1}
                <span className="sr-only">{label}{state === "done" ? " (complete)" : ""}</span>
              </span>
              {index < labels.length - 1 && <span aria-hidden className={cn("h-0.5 flex-1 rounded-full transition-colors duration-300", index < current ? "bg-primary" : "bg-border")} />}
            </li>
          );
        })}
      </ol>
      <p className="text-xs font-medium uppercase tracking-[0.08em] text-fg-muted" aria-live="polite">Step {current + 1} of {labels.length} <span aria-hidden>·</span> <span className="text-primary">{labels[current]}</span></p>
    </nav>
  );
}

/** One screen of the flow. Re-keyed per step so it animates in, and moves focus to its heading for screen readers. */
export function StepPanel({ children, onSubmit, className }: { children: React.ReactNode; onSubmit?: (event: React.FormEvent) => void; className?: string }) {
  const Tag = onSubmit ? "form" : "div";
  return <Tag onSubmit={onSubmit} noValidate={onSubmit ? true : undefined} className={cn("auth-step grid min-w-0 gap-5", className)}>{children}</Tag>;
}

export function Head({ Icon, title, body, eyebrow }: { Icon: React.ElementType; title: string; body?: React.ReactNode; eyebrow?: string }) {
  const ref = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    // Move focus to the new heading after a step change, unless the step already focused one of its fields.
    const active = document.activeElement;
    if (!active || active === document.body || !ref.current?.closest(".auth-step")?.contains(active)) ref.current?.focus({ preventScroll: true });
  }, [title]);
  return (
    <div className="grid gap-3">
      <span className="grid size-12 place-items-center rounded-2xl bg-primary-subtle text-primary ring-1 ring-primary/15"><Icon className="size-6" aria-hidden /></span>
      <div className="grid gap-1.5">
        {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">{eyebrow}</p>}
        <h1 ref={ref} tabIndex={-1} className="text-[1.75rem] font-semibold leading-tight tracking-[-0.025em] outline-none sm:text-3xl">{title}</h1>
        {body && <p className="text-[15px] leading-relaxed text-fg-secondary">{body}</p>}
      </div>
    </div>
  );
}

export function Back({ onClick, label = "Back" }: { onClick: () => void; label?: string }) {
  return <button type="button" onClick={onClick} className="-ml-2 inline-flex min-h-9 w-fit items-center gap-1.5 rounded-full px-2 text-sm font-medium text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"><ArrowLeft className="size-4" aria-hidden /> {label}</button>;
}

/** Inline banner for errors, information and success. Errors are announced immediately. */
export function Notice({ tone = "critical", title, children }: { tone?: "critical" | "info" | "success" | "warning"; title?: string; children: React.ReactNode }) {
  const Icon = tone === "success" ? CheckCircle2 : tone === "info" ? Info : AlertTriangle;
  return (
    <div role={tone === "critical" ? "alert" : "status"} className={cn("flex gap-3 rounded-xl border p-3.5 text-sm",
      tone === "critical" && "border-critical/30 bg-critical-subtle text-critical-text", tone === "success" && "border-success/30 bg-success-subtle text-success-text",
      tone === "info" && "border-border bg-surface-sunken text-fg-secondary", tone === "warning" && "border-warning/30 bg-warning-subtle text-warning-text")}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="grid gap-0.5">{title && <p className="font-semibold">{title}</p>}<div>{children}</div></div>
    </div>
  );
}

export function PasswordInput({ id, value, onChange, autoComplete, shown, onToggle, invalid, autoFocus }: { id: string; value: string; onChange: (value: string) => void; autoComplete: string; shown: boolean; onToggle: () => void; invalid?: boolean; autoFocus?: boolean }) {
  return (
    <div className="relative">
      <Input id={id} type={shown ? "text" : "password"} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} autoFocus={autoFocus} autoCapitalize="none" spellCheck={false} className="h-12 pr-12 text-base" aria-invalid={invalid} />
      <button type="button" onClick={onToggle} className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-md text-fg-muted hover:text-fg" aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown}>{shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>
    </div>
  );
}

/** Shown while an existing session is being restored, so the form does not flash before the workspace opens. */
export function CheckingSession() {
  return (
    <div className="grid gap-5" role="status" aria-live="polite">
      <span className="sr-only">Checking for an existing session…</span>
      <div aria-hidden className="grid gap-3">
        <span className="size-12 animate-pulse rounded-2xl bg-surface-sunken" />
        <span className="h-8 w-2/3 animate-pulse rounded-lg bg-surface-sunken" />
        <span className="h-4 w-full animate-pulse rounded bg-surface-sunken" />
      </div>
      <span aria-hidden className="h-12 w-full animate-pulse rounded-lg bg-surface-sunken" />
      <span aria-hidden className="h-12 w-full animate-pulse rounded-lg bg-surface-sunken" />
    </div>
  );
}
