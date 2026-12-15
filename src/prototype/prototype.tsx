"use client";
import { SecureAccess } from "@/components/secure-access/secure-access";
import * as React from "react";
import { Info, ArrowRight } from "lucide-react";
import { Toaster } from "@/components/ui/toast";
import { Switch } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { roles } from "@/config/roles";
import { environments } from "@/config/environments";
import { jurisdictions, type JurisdictionId } from "@/config/jurisdictions";
import { VardrenStore, useVardren, type Surface } from "./store";
import { ChatAlerts } from "./communications/chat-alerts";
import { MobileApp } from "./mobile/shell";
import { AuthFlow } from "./auth";
import { Onboarding } from "./onboarding/onboarding";
import { onboardingApi } from "./onboarding/api";
import { ManageApp } from "./manage/manage";
import { CommandApp } from "./command/command";
import { PortalApp } from "./portal/portal";
import { Launcher } from "./launcher";
import { dataSource, services } from "@/services";
import { EmptyState, ErrorState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import { persistOperationalWrites } from "./operational-collection";

export function Prototype() {
  return (
    <VardrenStore>
      <Frame />
      <Toaster />
    </VardrenStore>
  );
}

function Frame() {
  const s = useVardren();
  const setSurface = s.setSurface;
  React.useEffect(() => {
    if (new URLSearchParams(window.location.search).get("auth") === "update-password") setSurface("auth");
  }, [setSurface]);
  React.useEffect(()=>{const expired=()=>{void persistOperationalWrites().catch(()=>toast({tone:"critical",title:"Pending changes could not be saved",description:"Keep this device open and retry sync after signing in."}));s.prepareWorkspace();s.setBackendIdentity(null);s.setBackendUser(null);s.setSurface("auth");};window.addEventListener("vardren:session-expired",expired);return()=>window.removeEventListener("vardren:session-expired",expired);},[s.prepareWorkspace,s.setBackendIdentity,s.setBackendUser,s.setSurface]);
  const go = (id: Surface | "admin") => {
    if (dataSource === "api" && !s.backendUser && id !== "auth") { s.setSurface("auth"); return; }
    if (dataSource === "api" && ((id === "manage" && !(s.can("admin") || s.can("ops.supervise") || s.can("command"))) || ((id === "admin" || id === "onboarding") && !s.can("admin")) || (id === "command" && !s.can("command")) || (id === "portal" && !s.can("reports") && !s.can("admin")))) {
      toast({ tone: "warning", title: "Access restricted", description: "Your organization has not assigned access to this workspace." }); return;
    }
    if (id === "admin") { s.setSurface("portal"); s.setPortalSection("Administration"); return; }
    if (id === "portal" && s.portalSection === "Administration") s.setPortalSection("Overview");
    s.setSurface(id);
  };
  const leave = () => { void services.session.signOut().catch(() => undefined).finally(() => window.location.reload()); };
  return (
    <div className="flex h-dvh flex-col bg-background text-fg">
      {dataSource === "api" && s.backendUser && s.surface !== "auth" && <SecureAccess identity={s.backendUser} organisation={String((s.site as { name?: string } | undefined)?.name ?? "")} onUnlocked={s.retryRecords} onSignOut={leave} onSwitchAccount={leave} />}
      <div className="min-h-0 flex-1">
        {dataSource === "api" && s.surface !== "auth" && !s.recordsReady
          ? (s.loadError ? <ErrorState title="Records could not load" body={s.loadError} onRetry={s.retryRecords} /> : <EmptyState title="Loading workspace…" body="Retrieving your organization's records." />)
          : <>
        {s.surface !== "auth" && s.surface !== "onboarding" && <ChatAlerts />}
        {s.surface === "hub" && <Launcher go={go} />}
        {s.surface === "auth" && <AuthFlow />}
        {s.surface === "onboarding" && <Onboarding api={onboardingApi} onDone={() => { s.setSurface("hub"); window.location.reload(); }} onLater={() => s.setSurface("hub")} />}
        {s.surface === "mobile" && <MobileStage />}
        {s.surface === "command" && <CommandApp />}
        {s.surface === "portal" && <PortalApp />}
        {s.surface === "manage" && <ManageApp />}
        </>}
      </div>
    </div>
  );
}

/* ---------- Mobile ---------- */
function MobileStage() {
  return (
    <div className="flex h-full justify-center overflow-hidden bg-surface-sunken lg:p-6">
      <div className="relative h-full w-full max-w-[430px] overflow-hidden bg-background lg:h-[min(880px,100%)] lg:rounded-[2.4rem] lg:border-[10px] lg:border-deep-navy lg:shadow-2xl">
        <MobileApp />
      </div>
    </div>
  );
}

/* ---------- Hub ---------- */
