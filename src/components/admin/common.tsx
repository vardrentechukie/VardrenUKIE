"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { when, type Loaded } from "./api";
import type { AuditRow } from "./types";

export function Stat({ label, value, tone }: { label: string; value: number | string; tone?: "warning" }) {
  return <div className="flex min-h-32 flex-col justify-between rounded-[24px] bg-surface-raised p-5 shadow-xs"><p className="text-sm font-medium">{label}</p><p className={cn("text-[2.25rem] font-medium leading-none tabular tracking-[-0.04em]", tone === "warning" && "text-warning-text")}>{typeof value === "number" ? value.toLocaleString("en-GB") : value}</p></div>;
}

/** Shows loading and failure states for a page, and the page itself once data has arrived. */
export function Async<T>({ state, children }: { state: Loaded<T>; children: (data: T) => React.ReactNode }) {
  if (state.data) return <>{children(state.data)}</>;
  if (state.loading) return <p role="status" className="py-10 text-center text-sm text-fg-muted">Loading…</p>;
  const status = state.error?.status;
  return <div className="grid max-w-sm gap-3 py-10"><h2 className="text-lg font-semibold">{status === 404 ? "Not found" : "Could not load"}</h2>
    <p className="text-sm text-fg-muted">{status === 404 ? "That does not exist." : state.error?.message ?? "Retry in a moment."}</p>
    {status !== 404 && <Button className="w-fit" onClick={state.reload}>Retry</Button>}</div>;
}

export const Panel = ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={cn("overflow-hidden rounded-[28px] bg-surface-raised shadow-xs", className)}>{children}</div>;
export const Empty = ({ children }: { children: React.ReactNode }) => <li className="px-4 py-10 text-center text-sm text-fg-muted list-none">{children}</li>;

const detailText = (detail: Record<string, unknown>) => Object.entries(detail).map(([key, value]) => `${key}: ${typeof value === "object" ? JSON.stringify(value) : String(value)}`).join(" · ");

export function AuditList({ rows, showCompany = true }: { rows: AuditRow[]; showCompany?: boolean }) {
  return <Panel><ul className="divide-y divide-border">
    {rows.map((row) => <li key={row.id} className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_minmax(0,1fr)_minmax(0,14rem)] sm:gap-4">
      <span className="text-xs text-fg-muted tabular">{when(row.at)}</span>
      <span className="min-w-0 text-sm"><span className="font-medium">{row.action}</span>{showCompany && row.organization_name && <span className="text-fg-muted"> · {row.organization_name}</span>}
        {Object.keys(row.detail ?? {}).length > 0 && <span className="block break-words font-mono text-xs text-fg-muted">{detailText(row.detail)}</span>}</span>
      <span className="truncate text-xs text-fg-muted sm:text-right">{row.actor_email}</span></li>)}
    {!rows.length && <Empty>Nothing recorded.</Empty>}
  </ul></Panel>;
}
