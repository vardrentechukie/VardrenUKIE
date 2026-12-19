"use client";
import * as React from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Slide to confirm, for actions that must not happen by accident (clocking in with a thumb in a pocket).
 * Touch and mouse: drag the handle most of the way across. Keyboard and screen readers: the handle is a button, and Enter,
 * Space or a screen-reader activation confirms directly, so there is always a way that needs no dragging.
 * The handle returns if released early. Reduced motion removes the return animation.
 */
export function SlideToConfirm({ label, onConfirm, busy, disabled, className }: { label: string; onConfirm: () => void; busy?: boolean; disabled?: boolean; className?: string }) {
  const track = React.useRef<HTMLDivElement>(null);
  const [offset, setOffset] = React.useState(0);
  const [dragging, setDragging] = React.useState(false);
  const start = React.useRef<{ x: number; max: number } | null>(null);
  const HANDLE = 48;
  const inactive = disabled || busy;
  const finish = () => { setOffset(0); onConfirm(); };
  return (
    <div ref={track} className={cn("relative h-14 select-none overflow-hidden rounded-full bg-rail p-1 text-rail-foreground", inactive && "opacity-60", className)}>
      <span aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center pl-12 text-sm font-semibold">{busy ? "Please wait…" : `${label} →`}</span>
      <button
        type="button"
        aria-label={label}
        disabled={inactive}
        onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); finish(); } }}
        onClick={(event) => { if (event.detail === 0) finish(); }}
        onPointerDown={(event) => {
          if (inactive || !track.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          start.current = { x: event.clientX, max: track.current.clientWidth - HANDLE - 8 };
          setDragging(true);
        }}
        onPointerMove={(event) => { if (start.current) setOffset(Math.min(start.current.max, Math.max(0, event.clientX - start.current.x))); }}
        onPointerUp={() => { const current = start.current; start.current = null; setDragging(false); if (current && offset >= current.max * 0.9) finish(); else setOffset(0); }}
        onPointerCancel={() => { start.current = null; setDragging(false); setOffset(0); }}
        style={{ transform: `translateX(${offset}px)` }}
        className={cn("relative z-10 grid size-12 touch-none place-items-center rounded-full bg-surface-raised text-fg shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus", !dragging && "transition-transform motion-reduce:transition-none")}
      >
        {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ArrowRight className="size-5" aria-hidden />}
      </button>
    </div>
  );
}
