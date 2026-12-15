"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

const letters: Record<string, string> = { "2": "ABC", "3": "DEF", "4": "GHI", "5": "JKL", "6": "MNO", "7": "PQRS", "8": "TUV", "9": "WXYZ" };

/**
 * Six-dot PIN entry laid out like the iPhone passcode screen: round keys with letters, dots that fill and shake on a wrong PIN,
 * a light tap on each key. Digits live only in component state and are cleared on completion.
 * `tone="glass"` is for the lock screen (translucent keys on a dark background); the default suits dialogs.
 */
export function PinKeypad({ onComplete, busy, error, disabled, tone = "default", footer }: { onComplete: (pin: string) => void; busy?: boolean; error?: string; disabled?: boolean; tone?: "default" | "glass"; footer?: React.ReactNode }) {
  const [digits, setDigits] = React.useState("");
  const [shake, setShake] = React.useState(0);
  const glass = tone === "glass";
  const tap = () => { try { navigator.vibrate?.(8); } catch { /* not supported */ } };
  const push = React.useCallback((digit: string) => {
    if (busy || disabled) return;
    tap();
    setDigits((current) => {
      if (current.length >= 6) return current;
      const next = current + digit;
      if (next.length === 6) queueMicrotask(() => { onComplete(next); setDigits(""); });
      return next;
    });
  }, [busy, disabled, onComplete]);
  const back = () => { tap(); setDigits((current) => current.slice(0, -1)); };
  React.useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      if (/^\d$/.test(event.key)) push(event.key);
      else if (event.key === "Backspace") setDigits((current) => current.slice(0, -1));
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, [push]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- clears the PIN when the server reports a wrong PIN
  React.useEffect(() => { if (error) { setDigits(""); setShake((n) => n + 1); try { navigator.vibrate?.([30, 40, 30]); } catch { /* not supported */ } } }, [error]);
  return (
    <div className="flex flex-col items-center gap-6">
      <div key={shake} role="status" aria-label={`${digits.length} of 6 digits entered`} className={cn("flex gap-4", shake > 0 && "animate-[pin-shake_0.4s_ease-in-out]")}>
        {Array.from({ length: 6 }, (_, index) => <span key={index} className={cn("size-3.5 rounded-full border-[1.5px] transition-all duration-100", glass ? "border-white" : "border-primary", index < digits.length && (glass ? "scale-110 bg-white" : "scale-110 bg-primary"))} />)}
      </div>
      <p role="alert" className={cn("-mt-3 min-h-5 text-center text-sm", glass ? "text-white/90" : "text-critical")}>{error}</p>
      <div className="grid grid-cols-3 gap-x-5 gap-y-3.5">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => <Key key={digit} glass={glass} sub={letters[digit]} onClick={() => push(digit)} disabled={busy || disabled}>{digit}</Key>)}
        <span />
        <Key glass={glass} onClick={() => push("0")} disabled={busy || disabled}>0</Key>
        <button type="button" onClick={back} disabled={busy || disabled || digits.length === 0} className={cn("grid h-[4.5rem] place-items-center text-sm font-medium transition-opacity disabled:opacity-0", glass ? "text-white" : "text-fg-secondary")} aria-label="Delete">Delete</button>
      </div>
      {footer}
    </div>
  );
}

function Key({ children, sub, glass, onClick, disabled }: { children: React.ReactNode; sub?: string; glass?: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={cn("grid size-[4.5rem] select-none place-items-center rounded-full leading-none transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60 sm:size-20",
        glass ? "bg-white/15 text-white backdrop-blur-md active:bg-white/45 active:duration-0" : "bg-surface-sunken text-fg active:bg-primary-subtle")}>
      <span className="grid justify-items-center gap-0.5"><span className="text-[1.75rem] font-light tabular-nums">{children}</span><span className={cn("h-2 text-[0.55rem] font-semibold tracking-[0.2em]", glass ? "text-white/80" : "text-fg-muted")}>{sub ?? ""}</span></span>
    </button>
  );
}
