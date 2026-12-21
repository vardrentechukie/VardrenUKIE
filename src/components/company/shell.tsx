"use client";
import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { Toaster, toast } from "@/components/ui/toast";
import { SecureAccess } from "@/components/secure-access/secure-access";
import { appIdForSegment, COMPANY_BASE } from "@/config/routes";
import { orderedNav } from "@/config/suite/apps";
import type { App } from "@/config/suite/types";
import { services } from "@/services";
import { DirectoryProvider } from "@/prototype/suite/directory";
import { TheoBubble } from "@/prototype/suite/theo";
import { useVardren, VardrenStore } from "@/prototype/store";
import type { SuiteApps } from "@/prototype/suite/client";
import { CompanyProvider, useCompany } from "./context";
import { MenuSheet, MobileBar, NewSheet, SectionNav, Sidebar, sidebarLabel } from "./navigation";
import { CompanySearch } from "./search";
import { useIdleSignOut } from "@/lib/use-idle-signout";
import { AnnouncementBanners } from "./announcements";
import { WorkspaceHeader } from "./workspace-header";

/** The company workspace frame. The server has already authenticated the person and chosen their organisation; this renders what they may open. */
export function CompanyShell({ data, platformAdmin, children }: { data: SuiteApps; platformAdmin: boolean; children: React.ReactNode }) {
  return (
    <CompanyProvider data={data} platformAdmin={platformAdmin}>
      <VardrenStore>
        <Frame>{children}</Frame>
        <Toaster />
      </VardrenStore>
    </CompanyProvider>
  );
}

/** Which application and section the address names. The pages validate it on the server; this only highlights navigation. */
function usePlace(apps: App[]) {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  const appId = parts[0] === COMPANY_BASE.slice(1) ? appIdForSegment(parts[1]) : null;
  const app = apps.find((entry) => entry.id === appId) ?? null;
  const item = app ? app.nav.find((entry) => entry.id === parts[2]) ?? orderedNav(app)[0] ?? null : null;
  return { app, item, special: parts[0] === COMPANY_BASE.slice(1) && !appId ? parts[1] : undefined };
}

function Frame({ children }: { children: React.ReactNode }) {
  const { data, startNew } = useCompany();
  const router = useRouter();
  const s = useVardren();
  const { app, item, special } = usePlace(data.apps);
  const [sheet, setSheet] = React.useState<"" | "menu" | "new">("");
  const [search, setSearch] = React.useState(false);
  const [epoch, setEpoch] = React.useState(0);
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setSearch(true); } };
    const expired = () => { window.location.assign(`/login?reason=session&next=${encodeURIComponent(window.location.pathname)}`); };
    window.addEventListener("keydown", onKey); window.addEventListener("vardren:session-expired", expired);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("vardren:session-expired", expired); };
  }, []);
  // Give a first-time administrator an employee record of their own, so rostering, leave and the directory work from the first day.
  const bootstrapped = React.useRef(false);
  React.useEffect(() => {
    if (data.employee || bootstrapped.current) return;
    bootstrapped.current = true;
    void import("@/prototype/suite/client").then(({ suite }) => suite("suite.bootstrap")).then(() => router.refresh()).catch(() => undefined);
  }, [data.employee, router]);
  // Sign out after 30 quiet minutes, with a warning two minutes before. The control room board is watched rather than touched, so it is exempt.
  useIdleSignOut({
    enabled: app?.id !== "command",
    onWarn: (seconds) => toast({ title: "Still there?", description: `You will be signed out in about ${Math.ceil(seconds / 60)} minute${seconds > 60 ? "s" : ""} unless you use Vardren.` }),
    onExpire: () => { void s.flushWrites().catch(() => undefined).then(() => services.session.signOut()).catch(() => undefined).finally(() => window.location.assign("/login?reason=idle")); },
  });
  const leave = () => { void s.flushWrites().catch(() => undefined).then(() => services.session.signOut()).catch(() => undefined).finally(() => window.location.assign("/login")); };
  const theoContext = app ? `${sidebarLabel(app)}${item ? ` · ${item.label}` : ""}` : "Today";
  return (
    <DirectoryProvider home={data}>
      <div className="app-wash flex h-dvh flex-col text-fg md:flex-row md:gap-3 md:p-3">
        <a href="#company-main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[var(--z-critical)] focus:rounded-md focus:bg-surface-raised focus:px-3 focus:py-2">Skip to content</a>
        <SecureAccess identity={data.user.name} organisation={data.organization.name} onUnlocked={() => { setEpoch((value) => value + 1); router.refresh(); }} onSignOut={leave} onSwitchAccount={leave} />
        <Sidebar app={app} />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col md:gap-3">
          <WorkspaceHeader app={app} item={item} special={special} onSearch={() => setSearch(true)} onSignOut={leave} />
          <AnnouncementBanners />
          {app && item && <SectionNav app={app} item={item} />}
          <main id="company-main" tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-y-auto pb-[calc(var(--bottom-nav-h)+1.5rem+env(safe-area-inset-bottom))] outline-none md:-mx-1 md:px-1 md:pb-2"><React.Fragment key={epoch}>{children}</React.Fragment></main>
        </div>
        {data.user.theo && <TheoBubble context={theoContext} />}
        <MobileBar app={app} onMenu={() => setSheet("menu")} onNew={() => setSheet("new")} onSearch={() => setSearch(true)} />
        <MenuSheet open={sheet === "menu"} onOpenChange={(open) => setSheet(open ? "menu" : "")} />
        <NewSheet open={sheet === "new"} onOpenChange={(open) => setSheet(open ? "new" : "")} data={data} onNew={startNew} />
        <CompanySearch open={search} onOpenChange={setSearch} />
      </div>
    </DirectoryProvider>
  );
}
