"use client";
import * as React from "react";
import Link from "next/link";
import { ClipboardList, HandHelping, Route as RouteIcon, ScrollText, TriangleAlert } from "lucide-react";
import { ShiftHero } from "@/components/ui/shift-hero";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/patterns/states";
import { Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { suite, useLoad } from "@/prototype/suite/client";
import { ShiftsToAccept } from "@/prototype/suite/schedule";
import { isoDay, type CalEvent } from "@/prototype/suite/calendar";
import { useNow } from "@/lib/use-now";
import { companyHref, useOfficerLinks } from "./context";

type Mine = { events: (CalEvent & { collection: string })[]; linked: boolean };
type Attendance = { linked: boolean; active?: boolean; open: { id: string; data: { clockIn?: string; shiftRef?: string } } | null };
const time = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }) : "");

/** Today's shift, book on and off, and quick actions. Everything shown here comes from the server; nothing is assumed offline. */
export function OfficerHome() {
  const today = isoDay(useNow());
  const cal = useLoad<Mine>(() => suite("calendar.mine", { from: today, days: 14 }), today);
  const att = useLoad<Attendance>(() => suite("attendance.mine"), "attendance");
  const links = useOfficerLinks();
  const [busy, setBusy] = React.useState(false);
  const [help, setHelp] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const shifts = (cal.data?.events ?? []).filter((event) => event.kind === "shift" && ["assigned", "confirmed"].includes(event.status ?? "")).sort((a, b) => (a.start + a.title).localeCompare(b.start + b.title));
  const todays = shifts.find((event) => event.start === today);
  const next = todays ?? shifts[0];
  const open = att.data?.open ?? null;
  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await action(); toast({ title: done }); att.reload(); cal.reload(); }
    catch (caught) { toast({ title: "That did not work", description: caught instanceof Error ? caught.message : "Check your connection and try again.", tone: "critical" }); }
    finally { setBusy(false); }
  };
  const quick = [
    { label: "Report an incident", Icon: TriangleAlert, href: companyHref(links, "operations", "incidents") },
    { label: "Occurrence entry", Icon: ScrollText, href: companyHref(links, "operations", "occurrence") },
    { label: "Site instructions", Icon: ClipboardList, href: companyHref(links, "documents", "instructions") },
    { label: "Patrols", Icon: RouteIcon, href: companyHref(links, "patrols", "runs") },
  ].filter((item): item is { label: string; Icon: typeof TriangleAlert; href: string } => !!item.href);
  if (cal.error && att.error) return <div className="p-4"><ErrorState title="Your shifts could not be loaded" body={cal.error} onRetry={() => { cal.reload(); att.reload(); }} /></div>;
  return (
    <div className="grid gap-4 p-4">
      {cal.data && !cal.data.linked ? <p className="rounded-2xl bg-surface-raised p-4 text-sm text-fg-secondary">Your account is not linked to an employee record yet, so no shifts can be shown. Ask your manager to link it.</p> : next ? (
        <ShiftHero eyebrow={open ? "On duty" : todays ? "Today's shift" : "Next shift"} time={next.title} detail={[next.sub, todays ? null : new Date(`${next.start}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })].filter(Boolean).join(" · ")} status={open ? `Booked on at ${time(open.data.clockIn)}` : next.status === "assigned" ? "Waiting for you to accept" : "Not booked on"}>
          {open
            ? <Button className="h-12 w-full bg-black text-white hover:bg-black/80" loading={busy} onClick={() => run(() => suite("attendance.clockOut", { breakMinutes: 0 }), "Booked off")}>Book off</Button>
            : todays && next.status === "confirmed" ? <Button className="h-12 w-full bg-black text-white hover:bg-black/80" loading={busy} onClick={() => run(() => suite("attendance.clockIn", { shiftId: next.id }), "Booked on")}>Book on</Button>
            : <Link href="/officer/shifts" className="inline-flex h-12 w-full items-center justify-center rounded-full bg-black text-sm font-semibold text-white">{next.status === "assigned" ? "Accept or decline" : "View my shifts"}</Link>}
        </ShiftHero>
      ) : cal.data ? <p className="rounded-2xl bg-surface-raised p-4 text-sm text-fg-secondary">You have no shifts in the next two weeks. <Link href="/officer/shifts" className="font-semibold underline">Look for open shifts</Link>.</p> : <div className="h-40 animate-pulse rounded-xl bg-surface-hover" />}
      {open && !next && <Button variant="secondary" loading={busy} onClick={() => run(() => suite("attendance.clockOut", { breakMinutes: 0 }), "Booked off")}>Book off</Button>}
      <ShiftsToAccept events={(cal.data?.events ?? []) as CalEvent[]} onDone={() => { cal.reload(); att.reload(); }} />
      {quick.length > 0 && <section aria-label="Quick actions"><ul className="grid grid-cols-2 gap-2">{quick.map(({ label, Icon, href }) => (
        <li key={label}><Link href={href} className="flex min-h-20 flex-col justify-center gap-2 rounded-2xl bg-surface-raised p-4 text-sm font-semibold shadow-xs active:bg-surface-hover"><Icon className="size-6" aria-hidden />{label}</Link></li>))}</ul></section>}
      <section aria-label="Request assistance" className="grid gap-3 rounded-2xl bg-surface-raised p-4 shadow-xs">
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
