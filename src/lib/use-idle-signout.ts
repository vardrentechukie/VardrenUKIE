"use client";
import * as React from "react";

const KEY = "vardren:last-active";
const EVENTS = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

/**
 * Signs the person out after a period with no activity in any open tab, after a warning.
 * Activity is shared between tabs through localStorage, so using one tab keeps the others alive.
 * Switch it off (`enabled: false`) on screens that are watched without touching them, such as the control room board.
 */
export function useIdleSignOut({ enabled, idleMinutes = 30, warnMinutes = 2, onWarn, onExpire }: { enabled: boolean; idleMinutes?: number; warnMinutes?: number; onWarn: (secondsLeft: number) => void; onExpire: () => void }) {
  const warn = React.useRef(onWarn);
  const expire = React.useRef(onExpire);
  React.useEffect(() => { warn.current = onWarn; expire.current = onExpire; });
  React.useEffect(() => {
    if (!enabled) return;
    let last = 0;
    const touch = () => {
      const now = Date.now();
      if (now - last < 5000) return; // writing storage on every mouse move would be wasteful
      last = now;
      try { localStorage.setItem(KEY, String(now)); } catch { /* private mode: this tab still tracks its own activity */ }
    };
    touch();
    let warned = false;
    const timer = window.setInterval(() => {
      let active = last;
      try { active = Math.max(active, Number(localStorage.getItem(KEY)) || 0); } catch { /* use this tab only */ }
      const idle = Date.now() - active;
      const limit = idleMinutes * 60_000;
      if (idle >= limit) { window.clearInterval(timer); expire.current(); return; }
      if (idle >= limit - warnMinutes * 60_000) { if (!warned) { warned = true; warn.current(Math.ceil((limit - idle) / 1000)); } } else warned = false;
    }, 15_000);
    for (const name of EVENTS) window.addEventListener(name, touch, { passive: true });
    return () => { window.clearInterval(timer); for (const name of EVENTS) window.removeEventListener(name, touch); };
  }, [enabled, idleMinutes, warnMinutes]);
}
