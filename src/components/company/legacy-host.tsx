"use client";
import * as React from "react";
import { ErrorState } from "@/components/patterns/states";
import { Splash } from "@/components/brand/splash";
import { services } from "@/services";
import { OrganizationSelectionRequired } from "@/services/contracts";
import { applyWorkspaceSession } from "@/prototype/apply-login";
import { D, useVardren, type PortalSection } from "@/prototype/store";
import { LegacySection } from "@/prototype/portal/portal";
import { MobileApp } from "@/prototype/mobile/shell";

/**
 * Transitional: sections that have not been rebuilt yet (incidents, occurrence book, intelligence, control, records, insights, codes,
 * administration and the phone screens) still read the shared prototype store. This host signs that store in from the same server
 * session the shell already trusts, then shows the section. It disappears as stages 6 to 9 move those sections onto their own routes.
 */
export function LegacyHost({ section, tab, screen, title, children }: { section?: string; tab?: string; screen?: string; title?: string; children?: React.ReactNode }) {
  const s = useVardren();
  const { backendUser, recordsReady, loadError, retryRecords } = s;
  const [failure, setFailure] = React.useState<string | null>(null);
  const started = React.useRef(false);
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    if (backendUser || started.current) return;
    started.current = true;
    services.session.currentWorkspace()
      .then((result) => applyWorkspaceSession(s, result))
      .catch((error: unknown) => { started.current = false; setFailure(error instanceof OrganizationSelectionRequired ? "Choose your organisation to continue." : error instanceof Error ? error.message : "This section could not be loaded."); });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- signs in once per page load; later navigation reuses the store
  }, [backendUser, attempt]);
  const target = screen;
  const opened = React.useRef<string | null>(null);
  React.useEffect(() => { if (target && recordsReady && opened.current !== target) { opened.current = target; s.nav.reset(target); } }, [target, recordsReady]); // eslint-disable-line react-hooks/exhaustive-deps
  if (failure) return <div className="grid h-full place-items-center p-6"><ErrorState title={`${title ?? "This section"} could not be loaded`} body={failure} onRetry={() => { setFailure(null); setAttempt((value) => value + 1); }} /></div>;
  if (!recordsReady) return loadError ? <ErrorState title="Records could not load" body={loadError} onRetry={retryRecords} /> : <Splash message="Loading your records" />;
  if (children) return <>{children}</>;
  if (screen) return <div className="mx-auto h-[calc(100dvh-7rem)] w-full max-w-[430px] overflow-hidden border-x border-border md:my-3 md:rounded-xl md:border"><MobileApp /></div>;
  return (
    <div className="min-w-0 px-4 pt-2 md:px-1 md:pt-0">
      {D.sites.length > 1 && <div className="flex justify-end px-1 pb-1"><select aria-label="Site" value={s.siteId} onChange={(event) => s.setSiteId(event.target.value)} className="h-10 max-w-56 rounded-full bg-surface-raised px-4 text-sm ring-1 ring-border">{D.sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></div>}
      <LegacySection section={section as PortalSection} tab={tab} />
    </div>
  );
}
