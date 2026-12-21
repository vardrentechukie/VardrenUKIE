"use client";
import * as React from "react";
import Link from "next/link";
import { CalendarClock, ClipboardList, HandHelping, HeartPulse, MessagesSquare, NotebookPen, Route as RouteIcon, ScrollText, TriangleAlert } from "lucide-react";
import { useCompany } from "@/components/company/context";
import { OfficerShortcutCard, type Shortcut } from "./shortcut-card";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/patterns/states";
import { Input, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { suite, useLoad } from "@/prototype/suite/client";
import { ShiftsToAccept } from "@/prototype/suite/schedule";
import { isoDay, type CalEvent } from "@/prototype/suite/calendar";
import { useNow } from "@/lib/use-now";
import { companyHref, useOfficerLinks } from "./context";

type Mine = { events: (CalEvent & { collection: string })[]; linked: boolean };
type Booking = { id: string; reference: string; status: string; data: { clockIn?: string; clockOut?: string; shiftRef?: string; breakMinutes?: number } };
type Attendance = { linked: boolean; active?: boolean; open: Booking | null; recent?: Booking[] };
type BookOffResult = { timesheet?: { reference: string; status: string } | null; timesheetReviewRequired?: boolean };
const time = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }) : "");

/** Today's shift, book on and off, and quick actions. Everything shown here comes from the server; nothing is assumed offline. */
export function OfficerHome() {
  const now = useNow();
  const { data } = useCompany();
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/London" }).format(now));
  const greeting = `${hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}, ${data.user.name.split(" ")[0]}`;
  const date = new Date(now).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" });
  const today = isoDay(now);
  const cal = useLoad<Mine>(() => suite("calendar.mine", { from: today, days: 14 }), today);
  const att = useLoad<Attendance>(() => suite("attendance.mine"), "attendance");
  const links = useOfficerLinks();
  const [busy, setBusy] = React.useState(false);
  const [help, setHelp] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [closing, setClosing] = React.useState(false);
  const [breakMinutes, setBreakMinutes] = React.useState("0");
  const [notes, setNotes] = React.useState("");
  const [receipt, setReceipt] = React.useState<BookOffResult | null>(null);
  const shifts = (cal.data?.events ?? []).filter((event) => event.kind === "shift" && ["assigned", "confirmed"].includes(event.status ?? "")).sort((a, b) => (a.start + a.title).localeCompare(b.start + b.title));
  const todays = shifts.find((event) => event.start === today);
  const next = todays ?? shifts[0];
  const open = att.data?.open ?? null;
  const recent = att.data?.recent?.find((entry) => entry.data.clockOut);
  const elapsed = open?.data.clockIn ? Math.max(0, Math.floor((now - Date.parse(open.data.clockIn)) / 60000)) : 0;
  const rest = Number(breakMinutes);
  const validBreak = breakMinutes.trim() !== "" && Number.isInteger(rest) && rest >= 0 && rest <= 720 && rest <= elapsed;
  const bookOff = async () => {
    setBusy(true);
    try {
      const result = await suite<BookOffResult>("attendance.clockOut", { breakMinutes: rest, notes: notes.trim() || undefined });
      setReceipt(result); setClosing(false); setBreakMinutes("0"); setNotes("");
      toast({ title: "Booked off", description: result.timesheet ? "Your timesheet is awaiting approval." : "Your attendance is saved. Payroll should review the timesheet." }); att.reload(); cal.reload();
    } catch (caught) {
      toast({ title: "Booking off could not be confirmed", description: caught instanceof Error ? caught.message : "Check your connection and refresh your attendance.", tone: "critical" }); att.reload();
    } finally { setBusy(false); }
  };
  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await action(); toast({ title: done }); att.reload(); cal.reload(); }
    catch (caught) { toast({ title: "That did not work", description: caught instanceof Error ? caught.message : "Check your connection and try again.", tone: "critical" }); }
    finally { setBusy(false); }
  };
  const options: (Omit<Shortcut, "href"> & { href: string | null })[] = [
    { label: "Incidents", description: "Report and review incidents", Icon: TriangleAlert, tint: "bg-tint-peach", href: companyHref(links, "operations", "incidents") },
    { label: "Occurrence book", description: "Record daily activity", Icon: ScrollText, tint: "bg-tint-lavender", href: companyHref(links, "operations", "occurrence") },
    { label: "Pocket notebook", description: "Your personal notes", Icon: NotebookPen, tint: "bg-tint-blush", href: companyHref(links, "operations", "notebook") },
    { label: "Patrols", description: "Start and complete patrols", Icon: RouteIcon, tint: "bg-tint-sky", href: companyHref(links, "patrols", "runs") },
    { label: "Welfare check", description: "Check in with control", Icon: HeartPulse, tint: "bg-tint-mint", href: links.has("operations/incidents") ? "/officer/operations#welfare" : null },
    { label: "Site instructions", description: "Your assignment instructions", Icon: ClipboardList, tint: "bg-tint-sky", href: companyHref(links, "documents", "instructions") },
  ];
  const quick = options.filter((item): item is Shortcut => !!item.href);
  const shortcuts = [
    { label: "Shifts", Icon: CalendarClock, href: "/officer/shifts" },
    { label: "Messages", Icon: MessagesSquare, href: links.has("communications/messages") ? "/officer/chat" : null },
    { label: "Report", Icon: TriangleAlert, href: companyHref(links, "operations", "incidents") },
    { label: "Welfare", Icon: HeartPulse, href: links.has("operations/incidents") ? "/officer/operations#welfare" : null },
  ].filter((item): item is typeof item & { href: string } => !!item.href);
  if (cal.error && att.error) return <div className="p-4"><ErrorState title="Your shifts could not be loaded" body={cal.error} onRetry={() => { cal.reload(); att.reload(); }} /></div>;
  return (
    <div className="grid gap-4 px-4 py-3 md:px-1 md:py-2">
      <section aria-label="Your day" className="grid gap-5 rounded-[28px] bg-tint-amber p-5 text-black md:p-6">
        <div className="grid gap-0.5"><h1 className="text-sm font-medium md:text-base">{greeting}</h1><p className="text-xs text-black/70">{date}</p></div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,220px)] sm:items-end">
          {att.error ? <div className="grid gap-2"><p className="text-xl font-semibold">Attendance unavailable</p><p className="text-sm">Refresh to check your current booking before booking on or off.</p><button type="button" className="justify-self-start text-sm font-medium underline" onClick={att.reload}>Refresh attendance</button></div> : !att.data ? <p className="text-sm">Checking attendance…</p> : open ? <>
            <div className="grid gap-1"><p className="text-xs font-medium uppercase tracking-wide text-black/70">On duty</p><p className="text-[1.75rem] font-semibold leading-tight tracking-[-0.03em] tabular-nums">{Math.floor(elapsed / 60)}h {elapsed % 60}m elapsed</p><p className="text-sm font-medium">Booked on at {time(open.data.clockIn)}</p><p className="text-xs text-black/70">{open.data.shiftRef ?? "Current shift"}</p></div>
            <Button className="h-12 w-full rounded-full bg-black text-white hover:bg-black/80" disabled={busy || closing} onClick={() => setClosing(true)}>Book off</Button>
          </> : cal.error ? <div className="grid gap-2"><p className="text-xl font-semibold">Shifts unavailable</p><button type="button" className="justify-self-start text-sm font-medium underline" onClick={cal.reload}>Refresh shifts</button></div> : cal.data && !cal.data.linked ? <p className="text-sm">Your account is not linked to an employee record yet. Ask your manager to link it.</p> : next ? <>
            <div className="grid gap-1"><p className="text-xs font-medium uppercase tracking-wide text-black/70">{todays ? "Today's shift" : "Next shift"}</p><p className="text-[1.75rem] font-semibold leading-tight tracking-[-0.03em]">{next.title}</p><p className="text-sm font-medium">{[next.sub, todays ? null : new Date(`${next.start}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })].filter(Boolean).join(" · ")}</p><p className="text-xs text-black/70">{next.status === "assigned" ? "Waiting for you to accept" : "Not booked on"}</p></div>
            {todays && next.status === "confirmed" ? <Button className="h-12 w-full rounded-full bg-black text-white hover:bg-black/80" loading={busy} onClick={() => run(async () => { await suite("attendance.clockIn", { shiftId: next.id }); setReceipt(null); }, "Booked on")}>Book on</Button> : <Link href="/officer/shifts" className="inline-flex h-12 w-full items-center justify-center rounded-full bg-black px-4 text-sm font-semibold text-white">{next.status === "assigned" ? "Accept or decline" : "View my shifts"}</Link>}
          </> : cal.data ? <><p className="text-xl font-semibold tracking-[-0.02em]">No shifts in the next two weeks</p><Link href="/officer/shifts" className="inline-flex h-12 items-center justify-center rounded-full bg-black px-4 text-sm font-semibold text-white">Look for open shifts</Link></> : <p className="text-sm">Loading your shifts…</p>}
        </div>
        <ul className="grid max-w-md grid-cols-4 gap-2">{shortcuts.map(({ label, Icon, href }) => <li key={label}><Link href={href} className="grid w-full justify-items-center gap-1.5 rounded-lg text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"><span className="grid size-12 place-items-center rounded-full bg-black text-white"><Icon className="size-5" aria-hidden /></span>{label}</Link></li>)}</ul>
      </section>
      {open && closing && <section className="grid gap-3 rounded-[24px] bg-surface-raised p-4 shadow-xs" aria-label="Confirm booking off">
        <h2 className="text-base font-semibold">Finish your shift</h2>
        <label className="grid gap-1 text-sm font-medium">Unpaid break (minutes)<Input type="number" inputMode="numeric" min={0} max={Math.min(720, elapsed)} step={1} value={breakMinutes} onChange={(event) => setBreakMinutes(event.target.value)} /></label>
        <div className="rounded-xl bg-background p-3"><p className="text-xs text-fg-muted">Estimated paid time</p><p className="text-xl font-semibold">{validBreak ? `${Math.floor((elapsed - rest) / 60)}h ${(elapsed - rest) % 60}m` : "Check your break"}</p></div>
        <label className="grid gap-1 text-sm font-medium">Notes (optional)<Textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={1000} rows={2} /></label>
        <p className="text-xs text-fg-muted">Your worked hours will be submitted to payroll for approval. Your manager checks any adjustments and overtime.</p>
        <div className="flex gap-2"><Button className="h-12 flex-1" disabled={!validBreak} loading={busy} onClick={bookOff}>Confirm book off</Button><Button className="h-12" variant="secondary" disabled={busy} onClick={() => setClosing(false)}>Cancel</Button></div>
      </section>}
      {!open && (receipt || recent) && <section className="grid gap-2 rounded-[24px] bg-surface-raised p-4 shadow-xs">
        <p className="text-sm font-semibold">{receipt ? "Booking complete" : "Last booking"}</p>
        {recent && <p className="text-xs text-fg-muted">{time(recent.data.clockIn)} – {time(recent.data.clockOut)} · {recent.data.breakMinutes ?? 0} min unpaid break</p>}
        {receipt && <p role="status" className="text-sm">{receipt.timesheet ? `Timesheet ${receipt.timesheet.reference} · Awaiting approval` : "Attendance saved. Your manager will review the timesheet."}</p>}
        {companyHref(links, "workplace", "timesheets") && <Link className="text-sm font-semibold underline" href={companyHref(links, "workplace", "timesheets")!}>My timesheets</Link>}
      </section>}
      <ShiftsToAccept events={(cal.data?.events ?? []) as CalEvent[]} onDone={() => { cal.reload(); att.reload(); }} />
      {quick.length > 0 && <section aria-label="Quick actions" className="grid gap-2"><h2 className="px-1 text-sm font-semibold">On shift</h2><ul className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">{quick.map((item) => <li key={item.label}><OfficerShortcutCard {...item} /></li>)}</ul></section>}
      <section aria-label="Request assistance" className="grid gap-3 rounded-[24px] bg-surface-raised p-4 shadow-xs">
        <div className="flex items-start gap-3"><HandHelping className="mt-0.5 size-6 shrink-0" aria-hidden /><div><h2 className="text-sm font-semibold">Ask a colleague for help</h2><p className="text-xs text-fg-secondary">This tells your supervisors and control that you want a colleague. It is not an emergency call and Vardren cannot confirm anyone has seen it. In danger, call 999.</p></div></div>
        {help ? (
          <div className="grid gap-2">
            <label className="grid gap-1 text-xs font-medium">What do you need?<Textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} rows={3} /></label>
            <div className="flex gap-2"><Button className="h-12 flex-1" disabled={reason.trim().length < 2} loading={busy} onClick={() => run(async () => { await suite("safety.assist", { reason: reason.trim() }); setHelp(false); setReason(""); }, "Request recorded and sent")}>Send request</Button><Button variant="secondary" className="h-12" onClick={() => setHelp(false)}>Cancel</Button></div>
          </div>
        ) : <Button variant="secondary" className="h-12" onClick={() => setHelp(true)}>Request assistance</Button>}
      </section>
    </div>
  );
}

