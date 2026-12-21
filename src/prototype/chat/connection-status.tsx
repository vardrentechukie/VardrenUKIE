"use client";
import * as React from "react";
import { Wifi, WifiOff, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { connectionState } from "@/domain/chat-connection";

export function useOnline() {
  const [online, setOnline] = React.useState(true);
  React.useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  return online;
}

/** A thin status strip. Hidden when all is well so it does not take space; always announced to screen readers when it changes. */
export function ConnectionBanner({ online, live, queued, failed }: { online: boolean; live: boolean; queued: number; failed: number }) {
  const state = connectionState({ online, live, queued, failed });
  return (
    <div role="status" aria-live="polite" className={cn(state.tone === "ok" ? "sr-only" : "flex items-center gap-2 border-b px-3 py-1.5 text-xs font-medium",
      state.tone === "critical" && "border-critical/30 bg-critical-subtle text-critical-text", state.tone === "warning" && "border-warning/30 bg-warning-subtle text-warning-text")}>
      {state.tone !== "ok" && (!online ? <WifiOff size={14} aria-hidden /> : queued ? <RefreshCw size={14} aria-hidden /> : <Wifi size={14} aria-hidden />)}
      {state.label}
    </div>
  );
}
