"use client";
import * as React from "react";
import { HandHelping, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import { suite, useLoad } from "./client";
import { Page } from "./collection-view";

type OpenShift = { id: string; version: number; date: string; start: string; end: string; kind: string | null; post: string | null; role: string | null; siteName: string | null; claimed: boolean; blockers: string[]; notes: string[] };
const nice = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** An officer's list of open shifts at their sites. Asking for one does not assign it: the scheduler chooses. */
export function ClaimShifts() {
  const { data, error, loading, reload } = useLoad<{ shifts: OpenShift[] }>(() => suite("workforce.openShifts", { days: 28 }), "claim");
  const [busy, setBusy] = React.useState("");
  const act = async (shift: OpenShift, claim: boolean) => {
    setBusy(shift.id);
    try { await suite("workforce.claim", { id: shift.id, claim }); toast({ title: claim ? "Request sent" : "Request withdrawn", description: claim ? "Your scheduler will confirm. You are not on the shift until they do." : undefined }); reload(); }
    catch (caught) { toast({ title: "That did not work", description: caught instanceof Error ? caught.message : undefined, tone: "critical" }); reload(); }
    finally { setBusy(""); }
  };
  return (
    <Page title="Open shifts" sub="Shifts at your sites that nobody is on. Ask for one and your scheduler decides; you are not rostered until they confirm.">
      {error ? <EmptyState title="Open shifts could not be loaded" body={error} action={<Button variant="secondary" onClick={reload}>Try again</Button>} /> : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p> :
        !data?.shifts.length ? <EmptyState title="No open shifts" body="There are no unfilled shifts at your sites in the next four weeks." /> :
        <ul className="grid gap-2">{data.shifts.map((shift) => (
          <li key={shift.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface-raised p-3 shadow-xs">
            <span className="grid h-11 min-w-24 place-items-center rounded-2xl bg-surface-sunken px-3 text-sm font-semibold tabular-nums">{shift.start}–{shift.end}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{nice(shift.date)}</p>
              <p className="truncate text-xs text-fg-muted">{[shift.siteName, shift.post, shift.role, shift.kind].filter(Boolean).join(" · ")}</p>
              {shift.blockers.length > 0 && <p className="text-xs text-critical-text">Not available to you: {shift.blockers.join(" ")}</p>}
              {shift.blockers.length === 0 && shift.notes.length > 0 && <p className="text-xs text-warning-text">Your scheduler will see: {shift.notes.join(" ")}</p>}
            </div>
            {shift.claimed
              ? <Button size="sm" variant="secondary" loading={busy === shift.id} onClick={() => act(shift, false)}><Undo2 /> Withdraw request</Button>
              : <Button size="sm" disabled={shift.blockers.length > 0} loading={busy === shift.id} onClick={() => act(shift, true)}><HandHelping /> Ask for this shift</Button>}
          </li>))}</ul>}
    </Page>
  );
}
