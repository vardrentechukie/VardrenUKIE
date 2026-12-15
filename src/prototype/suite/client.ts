"use client";
import * as React from "react";
import { requestStepUp } from "@/lib/step-up";
import type { App, Collection, Tone } from "@/config/suite/types";

const selectionKey = "vardren.selected-organization";

export class SuiteError extends Error {
  details?: { conflicts?: { rule: string; message: string; blocking: boolean }[]; needsConfirmation?: boolean; blockers?: string[] };
  status: number;
  constructor(message: string, status: number, details?: SuiteError["details"]) { super(message); this.status = status; this.details = details; }
}

/** One call to the suite API for the company the person is signed in to. */
export async function suite<T>(action: string, input: unknown = null, retried = false): Promise<T> {
  const organizationId = typeof window === "undefined" ? undefined : sessionStorage.getItem(selectionKey) ?? undefined;
  const response = await fetch("/api/suite", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, organizationId, input }) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (body.details?.code === "DEVICE_LOCKED" && typeof window !== "undefined") window.dispatchEvent(new Event("vardren:locked"));
    // Sensitive HR actions (creating a sign-in, resetting a password) ask for the PIN first, as administration does.
    if (body.details?.code === "STEP_UP_REQUIRED" && !retried && typeof window !== "undefined") { await requestStepUp(); return suite<T>(action, input, true); }
    if (body.details?.code === "STEP_UP_NO_PIN" && typeof window !== "undefined") window.dispatchEvent(new Event("vardren:set-pin"));
    if (response.status === 401 && typeof window !== "undefined") window.dispatchEvent(new Event("vardren:session-expired"));
    throw new SuiteError(body.error ?? "That could not be completed.", response.status, body.details);
  }
  return body.result as T;
}

export type EmployeeLite = { id: string; userId: string | null; number: string; firstName: string; lastName: string; preferredName: string | null; name: string; email: string | null; phone: string | null; jobTitle: string | null; department: string | null; employmentType: string; contractedHours: number | null; lineManagerId: string | null; siteIds: string[]; startDate: string | null; endDate: string | null; status: string; activatedAt: string | null };
export type SuiteApps = { apps: App[]; employee: EmployeeLite | null; organization: { id: string; name: string; slug: string | null }; user: { id: string; name: string; role: string }; sites: { id: string; name: string }[] };
export type Row = { id: string; reference: string; status: string; version: number; collection: string; title: string; data: Record<string, unknown>; employee_id: string | null; site_id: string | null; employeeName?: string | null; siteName?: string | null; created_at: string; updated_at: string; history?: { version: number; status: string; data: Record<string, unknown>; note: string | null; changed_at: string }[]; canWrite?: boolean };
export type ListResult = { collection: string; rows: Row[]; canWrite: boolean; canCreate: boolean };

/** Load something once and again whenever `key` changes. */
export function useLoad<T>(load: () => Promise<T>, key: string) {
  const [state, setState] = React.useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const [tick, setTick] = React.useState(0);
  React.useEffect(() => {
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads server data when the screen opens; the loading flag is set before the request
    setState((current) => ({ ...current, loading: true, error: undefined }));
    load().then((data) => { if (live) setState({ data, loading: false }); }).catch((error: Error) => { if (live) setState({ error: error.message, loading: false }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);
  return { ...state, reload: React.useCallback(() => setTick((value) => value + 1), []) };
}

export const toneBadge: Record<Tone, "neutral" | "info" | "success" | "warning" | "critical"> = { neutral: "neutral", info: "info", success: "success", warning: "warning", critical: "critical" };
export const statusOf = (col: Collection, code: string) => col.statuses.find((item) => item.code === code) ?? { code, label: code, tone: "neutral" as Tone };
