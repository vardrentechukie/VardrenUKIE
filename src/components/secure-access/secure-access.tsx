"use client";
import * as React from "react";
import { Lock } from "lucide-react";
import { useBrand } from "@/lib/brand-store";
import { PoweredByVardren } from "@/components/brand/wordmark";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { accessCall } from "@/services/api";
import { PinKeypad } from "./pin-keypad";
import type { StepUpRequest } from "@/lib/step-up";

type Status = { hasPin: boolean; locked: boolean; cooldownUntil: number };
const IDLE_LOCK_MS = 5 * 60_000;
const BACKGROUND_LOCK_MS = 30_000;

/** Big time and date, as on a phone lock screen. */
function LockClock() {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 15_000); return () => window.clearInterval(timer); }, []);
  return <><p className="text-sm font-medium text-white/80">{now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p><p className="text-7xl font-light tabular-nums tracking-tight">{now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</p></>;
}

/**
 * Lock screen, PIN setup and idle auto-lock. The server refuses every data
 * request while a session is locked; this component only offers the way back in.
 * Events: vardren:lock (lock now), vardren:set-pin (open PIN setup), vardren:locked (server says locked).
 */
export function SecureAccess({ identity, organisation, onUnlocked, onSignOut, onSwitchAccount }: { identity: string; organisation: string; onUnlocked: () => void; onSignOut: () => void; onSwitchAccount: () => void }) {
  const pinMessage = useBrand()?.login.pinMessage ?? "";
  const [status, setStatus] = React.useState<Status | null>(null);
  const [locked, setLocked] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [setup, setSetup] = React.useState<null | "enter" | "confirm">(null);
  const [first, setFirst] = React.useState("");
  const [forgot, setForgot] = React.useState(false);
  const lastActive = React.useRef(0);
  const [stepUp, setStepUp] = React.useState<StepUpRequest | null>(null);

  const refresh = React.useCallback(async () => {
    try { const next = await accessCall<Status>("access.status"); setStatus(next); if (next.locked) setLocked(true); } catch { /* signed out or offline: nothing to lock */ }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads server data when the screen opens; the loading flag is set before the request
  React.useEffect(() => { void refresh(); }, [refresh]);

  const lockNow = React.useCallback(async () => {
    try { await accessCall("access.lock"); setLocked(true); setError(""); }
    catch (reason) { toast({ tone: "warning", title: "Set a PIN first", description: reason instanceof Error ? reason.message : "A PIN is needed to lock this device." }); setSetup("enter"); }
  }, []);

  React.useEffect(() => {
    const onLock = () => void lockNow();
    const onSet = () => { setFirst(""); setError(""); setSetup("enter"); };
    const onServerLocked = () => setLocked(true);
    const onStep = (event: Event) => { const request = (event as CustomEvent<StepUpRequest & { handled: () => void }>).detail; request.handled(); setError(""); setStepUp(request); };
    window.addEventListener("vardren:step-up", onStep);
    window.addEventListener("vardren:lock", onLock); window.addEventListener("vardren:set-pin", onSet); window.addEventListener("vardren:locked", onServerLocked);
    return () => { window.removeEventListener("vardren:lock", onLock); window.removeEventListener("vardren:set-pin", onSet); window.removeEventListener("vardren:locked", onServerLocked); window.removeEventListener("vardren:step-up", onStep); };
  }, [lockNow]);

  // Idle auto-lock, only for people who have a PIN (otherwise the normal session idle limit applies).
  React.useEffect(() => {
    if (!status?.hasPin || locked) return;
    lastActive.current = Date.now();
    const touch = () => { lastActive.current = Date.now(); };
    const events = ["pointerdown", "keydown", "touchstart"] as const;
    events.forEach((name) => window.addEventListener(name, touch, { passive: true }));
    const timer = window.setInterval(() => { if (Date.now() - lastActive.current > IDLE_LOCK_MS) void lockNow(); }, 15_000);
    return () => { events.forEach((name) => window.removeEventListener(name, touch)); window.clearInterval(timer); };
  }, [status?.hasPin, locked, lockNow]);

  // Like a phone: if the app has been out of sight for a while, it is locked when you come back.
  React.useEffect(() => {
    if (!status?.hasPin || locked) return;
    let hiddenAt = 0;
    const change = () => {
      if (document.visibilityState === "hidden") { hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt > BACKGROUND_LOCK_MS) void lockNow();
      hiddenAt = 0;
    };
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  }, [status?.hasPin, locked, lockNow]);

  const unlock = async (pin: string) => {
    setBusy(true); setError("");
    try { await accessCall("access.unlock", { pin }); setLocked(false); lastActive.current = Date.now(); onUnlocked(); }
    catch (reason) {
      const message = reason instanceof Error ? reason.message : "Could not unlock.";
      setError(message);
      if (/sign in again/i.test(message)) { setLocked(false); onSignOut(); }
    } finally { setBusy(false); }
  };

  const confirmStepUp = async (pin: string) => {
    if (!stepUp) return;
    setBusy(true); setError("");
    try { await accessCall("access.stepUp", { pin }); const done = stepUp; setStepUp(null); done.resolve(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not confirm."); }
    finally { setBusy(false); }
  };
  const cancelStepUp = () => { stepUp?.reject(new Error("Confirmation cancelled.")); setStepUp(null); setError(""); };

  const choose = async (pin: string) => {
    if (setup === "enter") { setFirst(pin); setError(""); setSetup("confirm"); return; }
    if (pin !== first) { setError("The PINs did not match. Start again."); setFirst(""); setSetup("enter"); return; }
    setBusy(true);
    try { await accessCall("access.setPin", { pin }); setStatus({ hasPin: true, locked: false, cooldownUntil: 0 }); setSetup(null); toast({ tone: "success", title: "PIN saved", description: "You can now lock this device from the account menu." }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save the PIN."); setFirst(""); setSetup("enter"); }
    finally { setBusy(false); }
  };

  return (
    <>
      <Dialog open={setup !== null && !locked} onOpenChange={(open) => { if (!open) { setSetup(null); setError(""); } }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{setup === "confirm" ? "Confirm your PIN" : status?.hasPin ? "Change your PIN" : "Set a six-digit PIN"}</DialogTitle>
            <DialogDescription>The PIN only unlocks a session you have already signed in to with your password and authenticator. It cannot sign you in.</DialogDescription>
          </DialogHeader>
          <PinKeypad onComplete={choose} busy={busy} error={error} />
          {status?.hasPin && <Button variant="secondary" onClick={async () => { await accessCall("access.removePin"); setStatus({ hasPin: false, locked: false, cooldownUntil: 0 }); setSetup(null); toast({ title: "PIN removed" }); }}>Remove PIN</Button>}
        </DialogContent>
      </Dialog>
      <Dialog open={stepUp !== null && !locked} onOpenChange={(open) => { if (!open) cancelStepUp(); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Confirm with your PIN</DialogTitle>
            <DialogDescription>This administrative action needs a fresh confirmation. It stays confirmed for five minutes on this device.</DialogDescription>
          </DialogHeader>
          <PinKeypad onComplete={confirmStepUp} busy={busy} error={error} />
        </DialogContent>
      </Dialog>
      {locked && (
        <div role="dialog" aria-modal="true" aria-label="Device locked" className="fixed inset-0 z-[100] flex animate-[lock-in_0.25s_ease-out] flex-col items-center overflow-y-auto bg-deep-navy px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(2.5rem,env(safe-area-inset-top))] text-white">
          <div aria-hidden className="pointer-events-none fixed inset-0 bg-[radial-gradient(60rem_40rem_at_50%_-10%,#635BDF_0%,transparent_60%),radial-gradient(40rem_30rem_at_90%_100%,#3b36a8_0%,transparent_60%)] opacity-80" />
          <div className="relative flex w-full max-w-sm flex-1 flex-col items-center justify-between gap-6">
            <div className="grid justify-items-center gap-1.5 text-center">
              <Lock className="size-5 text-white/80" aria-hidden />
              <LockClock />
              <p className="mt-3 text-base font-semibold">{identity}</p>
              <p className="text-sm text-white/70">{organisation}</p>
              {pinMessage ? <p className="mt-1 text-sm text-white/70">{pinMessage}</p> : null}
              <p className="mt-4 text-lg font-medium">Enter PIN</p>
            </div>
            <PinKeypad tone="glass" onComplete={unlock} busy={busy} error={error} />
            <div className="grid w-full justify-items-center gap-3 text-sm">
              <button type="button" className="text-white/90" onClick={() => setForgot((value) => !value)}>Forgot PIN?</button>
              {forgot && <p className="text-center text-white/70">Sign out and sign in again with your password and authenticator, then set a new PIN from the account menu.</p>}
              <div className="flex w-full justify-between text-white/70">
                <button type="button" onClick={onSwitchAccount}>Switch account</button>
                <button type="button" onClick={onSignOut}>Sign out</button>
              </div>
              <PoweredByVardren className="text-white/60" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
