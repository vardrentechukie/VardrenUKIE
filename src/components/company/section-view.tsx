"use client";
import { EmptyState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import { destinationLabel, overviewApps } from "@/config/suite/apps";
import type { App, NavItem } from "@/config/suite/types";
import { CollectionView, Page } from "@/prototype/suite/collection-view";
import { MyPayslips } from "@/prototype/suite/payslips";
import { ExportLayouts } from "@/prototype/suite/export-layouts";
import { PayRuns, PayrollSettings } from "@/prototype/suite/pay-runs";
import { ComplianceMatrix, Employees, LabourCosts, MyProfile, PayrollReview, Pipeline, Sites, Tiles, Timesheets, type Go } from "@/prototype/suite/views";
import { OpenShifts, Schedule, SitesAndCover } from "@/prototype/suite/schedule";
import { ClaimShifts } from "@/prototype/suite/claim-shifts";
import { TodayBoard } from "@/prototype/suite/today";
import { MyCalendar } from "@/prototype/suite/calendar";
import { Applications } from "@/prototype/suite/applications";
import { PeopleReport } from "@/prototype/suite/people-report";
import { Calibration, MyReviews } from "@/prototype/suite/reviews";
import { MyPolicies, PolicyCoverage } from "@/prototype/suite/policies";
import { ProbationView } from "@/prototype/suite/probation";
import { CandidateData } from "@/prototype/suite/candidate-data";
import { moduleOf } from "@/lib/modules";
import { useCompany } from "./context";
import { LegacyHost } from "./legacy-host";

const collectionToNav = (app: App, collection: string, statuses?: string[]) => app.nav.find((entry) => entry.kind === "collection" && entry.collection === collection && (!statuses || !entry.statuses || statuses.every((s) => entry.statuses!.includes(s)))) ?? app.nav.find((entry) => entry.kind === "collection" && entry.collection === collection);

export function SectionView({ app, item }: { app: App; item: NavItem }) {
  const { data, go } = useCompany();
  const goFor = (home: App): Go => (target) => {
    if (target.view) { const entry = home.nav.find((nav) => nav.kind === "view" && nav.view === target.view); if (entry) { go(home.id, entry.id); return; } }
    if (target.collection) { const entry = collectionToNav(home, target.collection, target.statuses); if (entry) { go(home.id, entry.id); return; } }
    toast({ title: "That is in another application", description: "Open it from the home screen." });
  };
  const inApp = goFor(app);
  switch (item.kind) {
    case "legacy": return <LegacyHost section={item.section} tab={item.tab} />;
    case "mobile": return <LegacyHost screen={item.screen} title={item.label} />;
    case "collection": return <CollectionView collection={item.collection} statuses={item.statuses} title={item.label} />;
    case "view": return <ViewSwitch app={app} view={item.view} title={item.label} inApp={inApp} overview={overviewApps(app.id, data.apps).flatMap((id) => data.apps.filter((entry) => entry.id === id)).map((entry) => ({ id: entry.id, go: goFor(entry) }))} />;
  }
}

function ViewSwitch({ app, view, title, inApp, overview }: { app: App; view: string; title: string; inApp: Go; overview: { id: string; go: Go }[] }) {
  switch (view) {
    case "dashboard": return app.id === "operations" ? <LegacyHost section="Overview" /> : <Tiles module={moduleOf(app.id)} sources={overview.length ? overview : [{ id: app.id, go: inApp }]} title={overview.length > 1 ? destinationLabel(app.id, app.name) : app.name} sub={overview.length > 1 ? undefined : app.description} />;
    case "employees": return <Employees />;
    case "roster": return <Schedule go={inApp} />;
    case "open-shifts": return <OpenShifts />;
    case "today": return <TodayBoard />;
    case "cover": return <SitesAndCover go={inApp} />;
    case "my-calendar": return <MyCalendar />;
    case "claim-shifts": return <ClaimShifts />;
    case "compliance-matrix": return <ComplianceMatrix />;
    case "compliance-audit": return <ComplianceMatrix gapsOnly title="Audit preparation: gaps and expiries" />;
    case "pipeline": return <Pipeline />;
    case "sites": return <Sites go={inApp} />;
    case "labour-costs": return <LabourCosts />;
    case "timesheets": return <Timesheets />;
    case "payroll-review": return <PayrollReview />;
    case "pay-runs": return <PayRuns />;
    case "payroll-settings": return <PayrollSettings />;
    case "export-layouts": return <ExportLayouts />;
    case "my-payslips": return <MyPayslips />;
    case "my-profile": return <MyProfile />;
    case "my-reviews": return <MyReviews />;
    case "review-calibration": return <Calibration />;
    case "policy-acknowledgements": return <PolicyCoverage />;
    case "my-policies": return <MyPolicies />;
    case "probation": return <ProbationView go={inApp} />;
    case "reporting": return <PeopleReport />;
    case "retention": return <CandidateData />;
    case "analytics-workforce": return <Tiles module="workforce" sources={[{ id: "workforce", go: inApp }]} title="Workforce analytics" />;
    case "analytics-hr": return <Tiles module="hr" sources={[{ id: "hr", go: inApp }]} title="HR analytics" />;
    case "analytics-compliance": return <Tiles module="workforce" sources={[{ id: "compliance", go: inApp }]} title="Compliance analytics" />;
    case "attendance-exceptions": return <CollectionView collection="attendance" statuses={["disputed", "clocked-in"]} title="Attendance exceptions" />;
    case "applications": return <Applications />;
    default: return <Page title={title}><EmptyState title="Not available" body="This section is not available." /></Page>;
  }
}
