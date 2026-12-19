"use client";
import * as React from "react";
import { Download, Users } from "lucide-react";
import { StatTile } from "@/components/ui/stat-tile";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import type { PeopleReport as Report, Count } from "@/domain/people-report";
import { suite, useLoad } from "./client";
import { Page, Panel } from "./collection-view";

const monthName = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
const longDate = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const percent = (value: number | null) => (value === null ? "Not enough data" : `${value}%`);

function Figure({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return <StatTile label={label} value={value} note={hint} icon={<Users />} tint="lavender" className="h-full" />;
}

/** A labelled list of counts with a proportional bar. The figures are always printed, so colour is never the only signal. */
function Breakdown({ title, rows, empty = "Nothing to show yet." }: { title: string; rows: Count[]; empty?: string }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <Panel title={title}>
      {!rows.length || rows.every((row) => row.value === 0) ? <p className="text-sm text-fg-muted">{empty}</p> : (
        <ul className="grid gap-2">{rows.map((row) => (
          <li key={row.label} className="grid gap-1 text-sm">
            <div className="flex justify-between gap-3"><span className="truncate">{row.label}</span><span className="font-medium tabular-nums">{row.value}</span></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-neutral-subtle" aria-hidden="true"><div className="h-full rounded-full bg-fg-secondary/60" style={{ width: `${(row.value / max) * 100}%` }} /></div>
          </li>))}
        </ul>)}
    </Panel>
  );
}

export function PeopleReport() {
  const { data, error, loading } = useLoad<{ report: Report }>(() => suite("hr.peopleReport", {}), "people-report");
  const [exporting, setExporting] = React.useState(false);
  const download = async () => {
    setExporting(true);
    try {
      const out = await suite<{ filename: string; csv: string }>("hr.peopleReport", { export: true });
      const url = URL.createObjectURL(new Blob([out.csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a"); link.href = url; link.download = out.filename; link.click(); URL.revokeObjectURL(url);
    } catch (e) { toast({ title: "The report could not be exported", description: e instanceof Error ? e.message : undefined, tone: "critical" }); } finally { setExporting(false); }
  };
  const report = data?.report;
  return (
    <Page title="People reports" sub={report ? `Position at ${longDate(report.asOf)}. Totals only: no individual is named.` : "Headcount, movement, service, reporting lines and absence."} actions={<Button variant="secondary" onClick={download} disabled={!report || exporting}><Download className="size-4" aria-hidden="true" /> {exporting ? "Preparing…" : "Export CSV"}</Button>}>
      {error ? <EmptyState title="The people report could not be loaded" body={error} /> : loading && !report ? <p className="text-sm text-fg-muted">Loading…</p> : report && (
        <>
          <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6" role="group" aria-label="Key figures">
            <Figure label="Employees" value={report.headcount.total} hint={report.headcount.onboarding ? `${report.headcount.onboarding} being onboarded` : undefined} />
            <Figure label="Joiners, 12 months" value={report.movement.joiners} />
            <Figure label="Leavers, 12 months" value={report.movement.leavers} />
            <Figure label="Staff turnover" value={percent(report.movement.turnoverPercent)} hint="Leavers over average headcount" />
            <Figure label={`Absence, ${report.absence.windowDays} days`} value={percent(report.absence.ratePercent)} hint={`${report.absence.days} calendar days, ${report.absence.peopleAffected} people`} />
            <Figure label="Without a line manager" value={report.reportingLines.withoutManager} />
          </div>
          {(report.dataQuality.missingStartDate > 0 || report.dataQuality.missingDepartment > 0) && (
            <p className="rounded-lg border border-warning-border bg-warning-subtle px-3 py-2 text-sm text-warning-subtle-foreground" role="note">
              Some records are incomplete, which affects these figures: {report.dataQuality.missingStartDate} without a start date (left out of turnover and service) and {report.dataQuality.missingDepartment} without a department.
            </p>)}
          <div className="grid gap-4 lg:grid-cols-3">
            <Breakdown title="By department" rows={report.headcount.byDepartment} />
            <Breakdown title="By contract type" rows={report.headcount.byEmploymentType} />
            <Breakdown title="By site" rows={report.headcount.bySite} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Joiners and leavers by month">
              <div className="overflow-x-auto"><table className="w-full text-sm"><caption className="sr-only">Joiners and leavers in each of the last twelve months</caption>
                <thead><tr className="text-left text-xs text-fg-muted"><th scope="col" className="py-1 pr-3 font-medium">Month</th><th scope="col" className="py-1 pr-3 text-right font-medium">Joiners</th><th scope="col" className="py-1 text-right font-medium">Leavers</th></tr></thead>
                <tbody>{report.movement.months.map((m) => <tr key={m.month} className="border-t border-border"><th scope="row" className="py-1 pr-3 text-left font-normal">{monthName(m.month)}</th><td className="py-1 pr-3 text-right tabular-nums">{m.joiners}</td><td className="py-1 text-right tabular-nums">{m.leavers}</td></tr>)}</tbody></table></div>
            </Panel>
            <div className="grid content-start gap-4">
              <Breakdown title="Length of service" rows={report.service} />
              <Breakdown title={`Absence by type, last ${report.absence.windowDays} days`} rows={report.absence.byType} empty="No absence recorded in this period." />
            </div>
          </div>
          <Panel title="Reporting lines">
            <p className="text-sm text-fg-secondary">{report.reportingLines.managers} {report.reportingLines.managers === 1 ? "manager has" : "managers have"} direct reports; the average team is {report.reportingLines.average ?? "not available"} and the largest is {report.reportingLines.largestTeam}. {report.reportingLines.overLimit > 0 ? `${report.reportingLines.overLimit} ${report.reportingLines.overLimit === 1 ? "manager has" : "managers have"} more than ${report.reportingLines.limit} direct reports, which is worth a look at span of control.` : `No manager has more than ${report.reportingLines.limit} direct reports.`}</p>
          </Panel>
          <p className="text-xs text-fg-muted">Absence is counted in calendar days and is an indicator for managers and HR, not a basis for any decision about an individual. Turnover is leavers in the last 12 months divided by the average of headcount at the start and end of that period.</p>
        </>)}
    </Page>
  );
}
