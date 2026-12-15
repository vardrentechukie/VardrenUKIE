"use client";
import * as React from "react";
import { Bookmark, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type SavedView<T> = { name: string; state: T };

/**
 * Saved views for any register or list: name the current search and filters, get them back with one click.
 * Views live in this browser only (a personal convenience, never shared and never a security control).
 */
export function SavedViews<T extends Record<string, string>>({ storageKey, current, onApply, isDefault }: { storageKey: string; current: T; onApply: (state: T) => void; isDefault: (state: T) => boolean }) {
  const [views, setViews] = React.useState<SavedView<T>[]>([]);
  const [naming, setNaming] = React.useState(false);
  const [name, setName] = React.useState("");
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads saved views from localStorage after hydration so server and client render the same
    try { const raw = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]"); setViews(Array.isArray(raw) ? raw.filter((v) => v && typeof v.name === "string" && v.state) : []); } catch { setViews([]); }
  }, [storageKey]);
  const persist = (next: SavedView<T>[]) => { setViews(next); try { window.localStorage.setItem(storageKey, JSON.stringify(next.slice(0, 12))); } catch { /* storage can be unavailable */ } };
  const save = () => {
    const label = name.trim().slice(0, 40);
    if (!label) return;
    persist([{ name: label, state: current }, ...views.filter((v) => v.name !== label)]);
    setName(""); setNaming(false);
  };
  const active = (view: SavedView<T>) => JSON.stringify(view.state) === JSON.stringify(current);
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Saved views">
      {views.map((view) => (
        <span key={view.name} className={cn("inline-flex h-8 items-center overflow-hidden rounded-md border text-sm", active(view) ? "border-primary bg-primary-subtle text-primary-subtle-foreground" : "border-border bg-surface")}>
          <button type="button" onClick={() => onApply(view.state)} aria-pressed={active(view)} className="h-full px-2.5 hover:bg-surface-hover">{view.name}</button>
          <button type="button" onClick={() => persist(views.filter((v) => v.name !== view.name))} aria-label={`Remove view ${view.name}`} className="grid h-full w-7 place-items-center text-fg-muted hover:bg-surface-hover hover:text-fg"><X className="size-3" /></button>
        </span>
      ))}
      {naming ? (
        <form onSubmit={(event) => { event.preventDefault(); save(); }} className="inline-flex items-center gap-1">
          <input autoFocus value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") setNaming(false); }} placeholder="View name" aria-label="View name" className="h-8 w-36 rounded-md border border-border-strong bg-surface px-2 text-sm" />
          <button type="submit" className="h-8 rounded-md bg-primary px-2.5 text-sm text-primary-foreground">Save</button>
        </form>
      ) : !isDefault(current) && !views.some(active) ? (
        <button type="button" onClick={() => setNaming(true)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-dashed border-border-strong px-2.5 text-sm text-fg-secondary hover:bg-surface-hover"><Bookmark className="size-3.5" /> Save view</button>
      ) : null}
    </div>
  );
}
