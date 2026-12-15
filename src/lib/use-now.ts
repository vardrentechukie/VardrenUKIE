"use client";
import * as React from "react";

/**
 * The current time for rendering. Reading Date.now() during render is impure (it changes between renders), so screens that
 * compare against "now" read it from here instead. It refreshes every 30 seconds while anything is using it.
 */
let now = Date.now();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function subscribe(listener: () => void) {
  listeners.add(listener);
  now = Date.now();
  if (!timer) timer = setInterval(() => { now = Date.now(); listeners.forEach((notify) => notify()); }, 30_000);
  return () => {
    listeners.delete(listener);
    if (!listeners.size && timer) { clearInterval(timer); timer = undefined; }
  };
}
const snapshot = () => now;

export function useNow(): number {
  return React.useSyncExternalStore(subscribe, snapshot, snapshot);
}
