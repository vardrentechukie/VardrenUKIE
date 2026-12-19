"use client";
import * as React from "react";
import { CircleCheck, CircleDashed, Keyboard, LogIn, Nfc, QrCode, Route, ScanLine, Timer, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ShiftHero } from "@/components/ui/shift-hero";
import { SlideToConfirm } from "@/components/ui/slide-to-confirm";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Timestamp } from "@/components/ui/ref";
import { EmptyState } from "@/components/patterns/states";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { suite, useLoad, type Row } from "../suite/client";
import { useVardren } from "../store";
import { Body, ScreenHeader, SectionTitle, Group } from "./kit";

/* Live frontline workflows: clocking, patrol scanning and lone-worker safety. Everything here is saved on the server. */

type Position = { lat: number; lng: number; accuracy?: number };
/** Best-effort location. Never blocks the action: a refused or slow location simply records no position. */
function locate(timeout = 6000): Promise<Position | undefined> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(undefined), timeout + 500);
    navigator.geolocation.getCurrentPosition(
      (pos) => { clearTimeout(timer); resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }); },
      () => { clearTimeout(timer); resolve(undefined); },
      { enableHighAccuracy: true, timeout, maximumAge: 30_000 },
    );
  });
}

const problem = (error: unknown) => (error instanceof Error ? error.message : "That could not be completed.");
const hoursBetween = (from: string, to = new Date().toISOString()) => { const mins = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 60_000)); return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`; };
const isUuid = (value: string | undefined) => !!value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

// ------------------------------------------------------------------ clock in and out
type AttendanceMine = { linked: boolean; active?: boolean; open: Row | null; recent: Row[] };
type DutyShift = { id: string; reference: string; date: string; start: string; end: string; post: string | null; siteName: string | null; checkCallMinutes: number | null };
type DutyMine = { shifts: DutyShift[]; current: (DutyShift & { state: string; dueAt: number | null; lateMinutes: number; bookedOnAt: string; checkCalls: number }) | null };
const clockTime = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

export function ClockCard() {
  const s = useVardren();
  const { data, error, reload: reloadClock } = useLoad<AttendanceMine>(() => suite("attendance.mine"), "attendance");
  const { data: duty, reload: reloadDuty } = useLoad<DutyMine>(() => suite("duty.mine"), "duty");
  const reload = React.useCallback(() => { reloadClock(); reloadDuty(); }, [reloadClock, reloadDuty]);
  const [busy, setBusy] = React.useState(false);
  const [closing, setClosing] = React.useState(false);
  const [breakMinutes, setBreakMinutes] = React.useState("0");
  const [, tick] = React.useState(0);
  React.useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(id); }, []);
  if (error) return <p className="soft-card p-3 text-sm text-fg-muted">Clocking is unavailable: {error}</p>;
  if (!data) return null;
  if (!data.linked) return <p className="soft-card p-3 text-sm text-fg-muted">Clocking in needs an employee record linked to your account. Ask HR to link it.</p>;
  const open = data.open;
  const clockIn = async (shiftId?: string) => {
    if (!s.online) { toast({ tone: "critical", title: "No connection", description: "Clocking in needs a connection so the server records the time." }); return; }
    setBusy(true);
    try { await suite("attendance.clockIn", { siteId: shiftId ? undefined : isUuid(s.siteId) ? s.siteId : null, shiftId, position: await locate() }); toast({ tone: "success", title: shiftId ? "Booked on" : "Clocked in" }); s.setDuty("on-duty"); reload(); }
    catch (caught) { toast({ tone: "critical", title: "Not clocked in", description: problem(caught) }); } finally { setBusy(false); }
  };
  const clockOut = async () => {
    setBusy(true);
    try { await suite("attendance.clockOut", { breakMinutes: Math.max(0, Math.round(Number(breakMinutes) || 0)), position: await locate() }); toast({ tone: "success", title: "Clocked out", description: "Your hours are ready for your manager to approve." }); s.setDuty("off-duty"); setClosing(false); reload(); }
    catch (caught) { toast({ tone: "critical", title: "Not clocked out", description: problem(caught) }); } finally { setBusy(false); }
  };
  const current = duty?.current ?? null;
  const checkCall = async () => {
    setBusy(true);
    try { await suite("duty.checkCall", {}); toast({ tone: "success", title: "Check call made", description: "Control can see you are safe." }); reload(); }
    catch (caught) { toast({ tone: "critical", title: "Check call not saved", description: problem(caught) }); } finally { setBusy(false); }
  };
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 soft-card p-4">
      {!open && duty?.shifts.slice(1).map((shift) => (
        <div key={shift.id} className="flex items-center gap-3 rounded-2xl bg-primary-subtle p-3">
          <div className="min-w-0 flex-1"><p className="text-sm font-semibold">Your shift {shift.start}–{shift.end}</p><p className="text-xs text-fg-secondary">{[shift.siteName, shift.post].filter(Boolean).join(" · ")}{shift.checkCallMinutes ? ` · check calls every ${shift.checkCallMinutes} min` : ""}</p></div>
          <Button loading={busy} disabled={data.active === false} onClick={() => clockIn(shift.id)}><LogIn /> Book on</Button>
        </div>
      ))}
      {open && current && (
        <div className={`flex items-center gap-3 rounded-2xl p-3 ${current.state === "check-late" ? "bg-critical-subtle" : "bg-success-subtle"}`}>
          <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{[current.siteName, current.post].filter(Boolean).join(" · ") || "On shift"} · {current.start}–{current.end}</p>
            <p className="text-xs text-fg-secondary">{current.state === "check-late" ? `Check call overdue by ${current.lateMinutes} min` : current.dueAt ? `Next check call by ${clockTime(current.dueAt)}` : "No check calls on this shift"}</p></div>
          {current.checkCallMinutes ? <Button loading={busy} onClick={checkCall}><Timer /> Check call</Button> : null}
        </div>
      )}
      {(() => {
        const next = !open ? duty?.shifts[0] : undefined;
        const inactive = data.active === false;
        return (
          <ShiftHero
            eyebrow={open ? "On shift" : next ? "Today's shift" : "Time and attendance"}
            time={open ? `Since ${clockTime(Date.parse(String(open.data.clockIn)))}` : next ? `${next.start}–${next.end}` : "Not clocked in"}
            detail={open ? `${hoursBetween(String(open.data.clockIn))} worked so far` : next ? `${[next.siteName, next.post].filter(Boolean).join(" · ")}${next.checkCallMinutes ? ` · check calls every ${next.checkCallMinutes} min` : ""}` : inactive ? "Your employee record is not active yet." : "Clock in when you start work."}
            status={open ? "Clocked in" : "Not clocked in"}
          >
            <SlideToConfirm
              label={open ? "Slide to clock out" : next ? "Slide to book on" : "Slide to clock in"}
              busy={busy}
              disabled={inactive}
              onConfirm={() => (open ? setClosing(true) : void clockIn(next?.id))}
            />
          </ShiftHero>
        );
      })()}
      <Dialog open={closing} onOpenChange={setClosing}>
        <DialogContent>
          <DialogHeader><DialogTitle>Clock out</DialogTitle><DialogDescription>Record any unpaid break you took. Your manager approves the hours.</DialogDescription></DialogHeader>
          <Field label="Unpaid break (minutes)"><Input inputMode="numeric" value={breakMinutes} onChange={(event) => setBreakMinutes(event.target.value.replace(/[^0-9]/g, "").slice(0, 3))} /></Field>
          <DialogFooter><Button variant="secondary" onClick={() => setClosing(false)}>Cancel</Button><Button loading={busy} onClick={clockOut}>Clock out</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ------------------------------------------------------------------ patrols
type RunCheckpoint = { id: string; name: string; order: number; method: string; hasCode: boolean; where: string | null; scannedAt: string | null; scanMethod: string | null };
type Run = Row & { checkpoints: RunCheckpoint[] };
type Available = { routes: { id: string; reference: string; name: string; estimatedMinutes: number | null; instructions: string | null; checkpoints: number }[]; active: Run[] };

type Detector = { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> };
type DetectorCtor = new (options: { formats: string[] }) => Detector;
type NdefReader = { scan(options?: { signal?: AbortSignal }): Promise<void>; onreading: ((event: { serialNumber?: string; message: { records: { recordType: string; data?: DataView }[] } }) => void) | null; onreadingerror: (() => void) | null };

function QrScanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = React.useRef<HTMLVideoElement>(null);
  const [cameraFailure, setFailure] = React.useState<string>();
  const Ctor = typeof globalThis === "undefined" ? undefined : (globalThis as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  const failure = Ctor ? cameraFailure : "This browser cannot read QR codes from the camera. Type the code printed under the tag instead.";
  React.useEffect(() => {
    if (!Ctor) return;
    let stream: MediaStream | undefined, stopped = false;
    const detector = new Ctor({ formats: ["qr_code"] });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped || !video.current) return;
        video.current.srcObject = stream; await video.current.play();
        const loop = async () => {
          if (stopped || !video.current) return;
          try { const [hit] = await detector.detect(video.current); if (hit?.rawValue) { stopped = true; onCode(hit.rawValue); return; } } catch { /* keep looking */ }
          setTimeout(loop, 250);
        };
        loop();
      } catch { setFailure("The camera could not be opened. Allow camera access, or type the code instead."); }
    })();
    return () => { stopped = true; stream?.getTracks().forEach((track) => track.stop()); };
  }, [onCode, Ctor]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4 max-md:top-[var(--app-header-h,0px)]" role="dialog" aria-label="Scan QR code">
      <div className="grid w-full max-w-sm gap-3">
        {failure ? <p className="rounded-lg bg-surface p-4 text-sm">{failure}</p> : <video ref={video} className="aspect-square w-full rounded-lg bg-black object-cover" muted playsInline />}
        <Button variant="secondary" onClick={onClose}><X /> Close</Button>
      </div>
    </div>
  );
}

async function readNfc(signal: AbortSignal): Promise<string> {
  const Reader = (globalThis as { NDEFReader?: new () => NdefReader }).NDEFReader;
  if (!Reader) throw new Error("This device cannot read NFC tags in the browser. Scan the QR code or type the code instead.");
  const reader = new Reader();
  await reader.scan({ signal });
  return new Promise((resolve, reject) => {
    reader.onreadingerror = () => reject(new Error("The tag could not be read. Hold the phone still against it."));
    reader.onreading = (event) => {
      const text = event.message.records.find((record) => record.recordType === "text" || record.recordType === "url");
      if (text?.data) { const bytes = new Uint8Array(text.data.buffer, text.data.byteOffset, text.data.byteLength); const decoded = new TextDecoder().decode(text.recordType === "text" ? bytes.slice(1 + (bytes[0] & 0x3f)) : bytes); resolve(decoded); return; }
      if (event.serialNumber) resolve(event.serialNumber); else reject(new Error("The tag has no readable code."));
    };
  });
}

export function LivePatrols() {
  const s = useVardren();
  const siteId = isUuid(s.siteId) ? s.siteId : "";
  const { data, error, reload } = useLoad<Available>(() => siteId ? suite("patrols.available", { siteId }) : Promise.resolve({ routes: [], active: [] }), `patrols-${siteId}`);
  const [chosen, setRun] = React.useState<Run | null | undefined>(undefined);
  const run = chosen === undefined ? data?.active[0] ?? null : chosen;
  const [busy, setBusy] = React.useState(false);
  const [scanning, setScanning] = React.useState(false);
  const [typing, setTyping] = React.useState(false);
  const [code, setCode] = React.useState("");
  const [manualFor, setManualFor] = React.useState<RunCheckpoint | null>(null);
  const [reason, setReason] = React.useState("");
  const [finishing, setFinishing] = React.useState<"finish" | "abort" | null>(null);
  const [note, setNote] = React.useState("");
  const nfc = React.useRef<AbortController | null>(null);
  React.useEffect(() => () => nfc.current?.abort(), []);

  const start = async (routeId: string) => { setBusy(true); try { setRun(await suite<Run>("patrols.start", { routeId })); toast({ title: "Patrol started" }); } catch (caught) { toast({ tone: "critical", title: "Patrol not started", description: problem(caught) }); } finally { setBusy(false); } };
  const record = React.useCallback(async (input: { code?: string; checkpointId?: string; method: "QR code" | "NFC tag" | "Manual entry"; reason?: string }) => {
    if (!run) return;
    setBusy(true);
    try {
      const next = await suite<Run>("patrols.scan", { runId: run.id, ...input, position: await locate(4000) });
      const hit = next.checkpoints.filter((cp) => cp.scannedAt).sort((a, b) => String(b.scannedAt).localeCompare(String(a.scannedAt)))[0];
      setRun(next); toast({ tone: "success", title: "Checkpoint recorded", description: hit?.name });
    } catch (caught) { toast({ tone: "critical", title: "Checkpoint not recorded", description: problem(caught) }); } finally { setBusy(false); }
  }, [run]);
  const onQr = React.useCallback((value: string) => { setScanning(false); void record({ code: value, method: "QR code" }); }, [record]);
  const tapNfc = async () => {
    nfc.current?.abort(); nfc.current = new AbortController();
    toast({ title: "Hold the phone against the tag" });
    try { const value = await readNfc(nfc.current.signal); await record({ code: value, method: "NFC tag" }); }
    catch (caught) { if ((caught as Error).name !== "AbortError") toast({ tone: "critical", title: "NFC not read", description: problem(caught) }); }
  };
  const finish = async () => {
    if (!run || !finishing) return;
    setBusy(true);
    try { const done = await suite<Run>("patrols.finish", { runId: run.id, abort: finishing === "abort", note: note.trim() || undefined }); toast({ tone: done.status === "completed" ? "success" : "warning", title: done.status === "completed" ? "Patrol complete" : done.status === "aborted" ? "Patrol aborted" : "Patrol finished with missed checkpoints" }); setRun(null); setFinishing(null); setNote(""); reload(); }
    catch (caught) { toast({ tone: "critical", title: "Patrol not finished", description: problem(caught) }); } finally { setBusy(false); }
  };

  if (!siteId) return <><ScreenHeader title="Patrols" /><Body><EmptyState title="Choose a site" body="Select the site you are working at to see its patrol routes." /></Body></>;
  if (run) {
    const done = run.checkpoints.filter((cp) => cp.scannedAt).length, total = run.checkpoints.length;
    const missing = total - done;
    return (
      <>
        <ScreenHeader title={String(run.data.route ?? "Patrol")} subtitle={`${done} of ${total} checkpoints · started ${new Date(String(run.data.startedAt)).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`} />
        <Body>
          <div className="h-2 overflow-hidden rounded-full bg-neutral-subtle"><div className="h-full bg-primary transition-all" style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
          <div className="grid grid-cols-3 gap-2">
            <Button disabled={busy} onClick={() => setScanning(true)}><QrCode /> Scan QR</Button>
            <Button variant="secondary" disabled={busy} onClick={tapNfc}><Nfc /> Tap NFC</Button>
            <Button variant="secondary" disabled={busy} onClick={() => setTyping(true)}><Keyboard /> Type code</Button>
          </div>
          <p className="text-xs text-fg-muted">Time, method and location (if allowed) are recorded with each checkpoint. A scan is evidence of the method used, not absolute proof of attendance.</p>
          <Group>
            {run.checkpoints.map((cp) => (
              <div key={cp.id} className="flex min-h-14 items-center gap-3 px-3.5 py-2">
                {cp.scannedAt ? <CircleCheck className="size-5 text-success" /> : <CircleDashed className="size-5 text-fg-muted" />}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{cp.name}</p>
                  <p className="text-xs text-fg-muted">{cp.scannedAt ? <>Recorded <Timestamp iso={cp.scannedAt} /> · {cp.scanMethod}</> : <>{cp.method}{cp.where ? ` · ${cp.where}` : ""}</>}</p>
                </div>
                {!cp.scannedAt && <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setManualFor(cp); setReason(""); }}>{cp.method === "Manual entry" ? "Confirm" : "Can't scan"}</Button>}
              </div>
            ))}
          </Group>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => setFinishing("abort")}>Abort patrol</Button>
            <Button disabled={busy} onClick={() => setFinishing("finish")}>{missing ? `Finish (${missing} missed)` : "Finish patrol"}</Button>
          </div>
        </Body>
        {scanning && <QrScanner onCode={onQr} onClose={() => setScanning(false)} />}
        <Dialog open={typing} onOpenChange={setTyping}>
          <DialogContent>
            <DialogHeader><DialogTitle>Type the checkpoint code</DialogTitle><DialogDescription>Use the code printed beside the tag.</DialogDescription></DialogHeader>
            <Field label="Code"><Input autoFocus autoCapitalize="characters" value={code} onChange={(event) => setCode(event.target.value)} /></Field>
            <DialogFooter><Button variant="secondary" onClick={() => setTyping(false)}>Cancel</Button><Button disabled={!code.trim()} loading={busy} onClick={async () => { await record({ code, method: "QR code" }); setCode(""); setTyping(false); }}>Record</Button></DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog open={!!manualFor} onOpenChange={(open) => !open && setManualFor(null)}>
          <DialogContent>
            <DialogHeader><DialogTitle>{manualFor?.name}</DialogTitle><DialogDescription>{manualFor?.method === "Manual entry" ? "Confirm you are at this checkpoint." : "Record this checkpoint without a scan. Your supervisor will see the reason."}</DialogDescription></DialogHeader>
            {manualFor?.method !== "Manual entry" && <Field label="Why could it not be scanned?"><Textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="For example: tag damaged or missing" /></Field>}
            <DialogFooter><Button variant="secondary" onClick={() => setManualFor(null)}>Cancel</Button><Button loading={busy} disabled={manualFor?.method !== "Manual entry" && reason.trim().length < 3} onClick={async () => { if (manualFor) await record({ checkpointId: manualFor.id, method: "Manual entry", reason: reason.trim() || undefined }); setManualFor(null); }}>Record</Button></DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog open={!!finishing} onOpenChange={(open) => !open && setFinishing(null)}>
          <DialogContent>
            <DialogHeader><DialogTitle>{finishing === "abort" ? "Abort patrol" : "Finish patrol"}</DialogTitle><DialogDescription>{finishing === "abort" ? "Say why the patrol stopped." : missing ? `${missing} checkpoint${missing === 1 ? " was" : "s were"} not recorded. Say why.` : "Add any observations from the patrol."}</DialogDescription></DialogHeader>
            <Field label={finishing === "abort" || missing ? "Reason" : "Observations (optional)"}><Textarea value={note} onChange={(event) => setNote(event.target.value)} /></Field>
            <DialogFooter><Button variant="secondary" onClick={() => setFinishing(null)}>Cancel</Button><Button loading={busy} disabled={(finishing === "abort" || missing > 0) && note.trim().length < 3} onClick={finish}>{finishing === "abort" ? "Abort" : "Finish"}</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }
  return (
    <>
      <ScreenHeader title="Patrols" subtitle={s.site.name} />
      <Body>
        {error ? <EmptyState title="Patrols could not be loaded" body={error} /> : !data ? <p className="text-sm text-fg-muted">Loading…</p> : !data.routes.length ? <EmptyState title="No patrol routes for this site" body="A supervisor sets up routes and checkpoints in Patrols & Response." /> :
          data.routes.map((route) => (
            <div key={route.id} className="grid gap-2 soft-card p-3.5">
              <span className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 font-semibold"><Route className="size-4 text-primary" />{route.name}</span><Badge tone="neutral">{route.checkpoints} checkpoints</Badge></span>
              {route.instructions && <span className="text-sm text-fg-secondary">{route.instructions}</span>}
              <Button size="sm" disabled={busy || !route.checkpoints} onClick={() => start(route.id)}><ScanLine /> Start patrol{route.estimatedMinutes ? ` (about ${route.estimatedMinutes} min)` : ""}</Button>
            </div>
          ))}
      </Body>
    </>
  );
}

// ------------------------------------------------------------------ lone worker and assistance
type SafetyMine = { linked: boolean; timer: Row | null; requests: Row[] };

export function LiveSafety() {
  const s = useVardren();
  const { data, error, reload } = useLoad<SafetyMine>(() => suite("safety.mine"), "safety");
  const [busy, setBusy] = React.useState(false);
  const [left, setLeft] = React.useState(0);
  const [asking, setAsking] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [where, setWhere] = React.useState("");
  const timer = data?.timer;
  const due = timer ? Date.parse(String(timer.data.dueAt)) : 0;
  const reported = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!timer) return;
    const update = () => {
      const remaining = Math.max(0, Math.round((due - Date.now()) / 1000));
      setLeft(remaining);
      // The server also escalates on its own schedule; reporting from the device makes the alert immediate.
      if (remaining === 0 && timer.status === "active" && reported.current !== timer.id) { reported.current = timer.id; suite("safety.overdue").then(reload).catch(() => undefined); }
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [timer, due, reload]);
  const siteId = isUuid(s.siteId) ? s.siteId : null;
  const act = async (label: string, run: () => Promise<unknown>, success: string) => {
    if (!s.online) { toast({ tone: "critical", title: "No connection", description: "Use your radio or phone to contact control." }); return; }
    setBusy(true);
    try { await run(); toast({ tone: "success", title: success }); reload(); }
    catch (caught) { toast({ tone: "critical", title: label, description: problem(caught) }); } finally { setBusy(false); }
  };
  if (error) return <p className="text-sm text-fg-muted">Officer safety could not be loaded: {error}</p>;
  if (data && !data.linked) return <p className="text-sm text-fg-muted">Lone-worker timers need an employee record linked to your account. Ask HR to link it.</p>;
  return (
    <>
      <SectionTitle>Lone worker timer</SectionTitle>
      {timer ? (
        <div className={`grid gap-3 rounded-lg border p-4 ${timer.status === "overdue" ? "border-critical bg-critical-subtle" : "border-border bg-surface"}`}>
          <div className="flex items-center gap-3"><Timer className="size-8 text-primary" /><div>
            <p className="font-mono text-2xl font-semibold tabular">{String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}</p>
            <p className="text-xs text-fg-muted">{timer.status === "overdue" ? "Overdue. Control has been alerted. Check in now if you are safe." : "Check in before the timer ends or control is alerted."}</p>
          </div></div>
          <div className="grid grid-cols-2 gap-2">
            <Button loading={busy} onClick={() => act("Check-in not recorded", () => suite("safety.checkIn"), "Checked in safe")}>I&apos;m safe</Button>
            <Button variant="secondary" disabled={busy} onClick={() => act("Timer not extended", () => suite("safety.start", { minutes: 15, siteId }), "Timer extended by 15 minutes")}>+15 min</Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-2">
          <Input placeholder="Where are you working? (optional)" value={where} onChange={(event) => setWhere(event.target.value)} />
          <div className="grid grid-cols-3 gap-2">{[15, 30, 60].map((minutes) => <Button key={minutes} variant="secondary" disabled={busy || !data} onClick={() => act("Timer not started", () => suite("safety.start", { minutes, location: where.trim() || undefined, siteId }), `Timer started for ${minutes} minutes`)}>{minutes} min</Button>)}</div>
        </div>
      )}
      <SectionTitle>Request a colleague</SectionTitle>
      {data?.requests.length ? data.requests.map((request) => <p key={request.id} className="flex items-center gap-2 soft-card p-3 text-sm"><Users className="size-4 text-primary" /><span className="flex-1">{String(request.data.reason)}</span><Badge tone={request.status === "assigned" ? "info" : "warning"}>{request.status === "assigned" ? "Colleague assigned" : "Requested"}</Badge></p>) : null}
      <Button variant="secondary" disabled={busy || !data} onClick={() => setAsking(true)}><Users /> Ask control for a colleague</Button>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogHeader><DialogTitle>Request a colleague</DialogTitle><DialogDescription>Control and supervisors are alerted. For immediate danger use Emergency assist, your radio or 999.</DialogDescription></DialogHeader>
          <Field label="Why do you need a colleague?"><Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="For example: group refusing to leave" /></Field>
          <Field label="Where are you?"><Input value={where} onChange={(event) => setWhere(event.target.value)} /></Field>
          <DialogFooter><Button variant="secondary" onClick={() => setAsking(false)}>Cancel</Button><Button loading={busy} disabled={reason.trim().length < 2} onClick={() => act("Request not sent", () => suite("safety.assist", { reason: reason.trim(), location: where.trim() || undefined, siteId }), "Control has been asked to send a colleague").then(() => { setAsking(false); setReason(""); })}>Send request</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
