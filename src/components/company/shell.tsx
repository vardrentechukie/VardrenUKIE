"use client";
import { Wordmark } from "@/components/brand/wordmark";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Check, Monitor, Moon, Plus, Search, Sun } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import { Toaster, toast } from "@/components/ui/toast";
import { SecureAccess } from "@/components/secure-access/secure-access";
import { useInstall } from "@/components/providers/pwa";
import { useTheme } from "@/components/providers/theme-provider";
import { appIdForSegment, COMPANY_BASE } from "@/config/routes";
import { destinationApps, entryNav, orderedNav } from "@/config/suite/apps";
import type { App } from "@/config/suite/types";
import { services } from "@/services";
import { useAppHeader } from "@/lib/use-app-header";
import { DirectoryProvider } from "@/prototype/suite/directory";
import { TheoBubble } from "@/prototype/suite/theo";
import { useVardren, VardrenStore } from "@/prototype/store";
import type { SuiteApps } from "@/prototype/suite/client";
import { CompanyProvider, useCompany } from "./context";
import { MenuSheet, MobileBar, NewSheet, SectionNav, Sidebar, sidebarLabel } from "./navigation";
import { quickFor } from "./quick-actions";
import { CompanySearch } from "./search";
import { useIdleSignOut } from "@/lib/use-idle-signout";
import { AnnouncementBanners } from "./announcements";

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
          <Header app={app} item={item} special={special} onSearch={() => setSearch(true)} onSignOut={leave} />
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

const themeOptions = [{ id: "light", label: "Light", Icon: Sun }, { id: "dark", label: "Dark", Icon: Moon }, { id: "system", label: "Match this device", Icon: Monitor }] as const;

function Header({ app, item, special, onSearch, onSignOut }: { app: App | null; item: { label: string } | null; special?: string; onSearch: () => void; onSignOut: () => void }) {
  const { data, hrefFor, startNew } = useCompany();
  const s = useVardren();
  const pwa = useInstall();
  const { preference, setPreference } = useTheme();
  const headerRef = useAppHeader<HTMLElement>();
  const quick = quickFor(data);
  const unread = s.notifications.filter((entry) => !entry.read).length;
  const sectionCount = app ? destinationApps(app, data.apps).reduce((sum, member) => sum + member.nav.length, 0) : 0;
  const trail: Crumb[] = [{ label: data.organization.name, href: app || special ? hrefFor(null) : undefined }];
  if (app) { trail.push({ label: sidebarLabel(app), href: sectionCount > 1 && item ? hrefFor(app.id, entryNav(app)) : undefined }); if (item && sectionCount > 1) trail.push({ label: item.label }); }
  else if (special === "notifications") trail.push({ label: "Notifications" });
  else if (special === "profile") trail.push({ label: "Profile" });
  else trail.push({ label: "Today" });
  const place = trail[trail.length - 1]?.label ?? "Today";
  return (
    <header ref={headerRef} className="flex min-h-14 shrink-0 items-center gap-2 px-4 pt-[env(safe-area-inset-top)] md:min-h-16 md:rounded-[24px] md:bg-surface-raised md:px-3 md:pt-0 md:shadow-xs">
      <Link href={hrefFor(null)} aria-label="Vardren, Today" className="flex shrink-0 items-center md:hidden"><Wordmark tone="auto" height={22} /></Link>
      <span className="sr-only md:hidden">{place}</span>
      <Breadcrumbs items={trail} className="sr-only" />
      <button type="button" onClick={onSearch} className="ml-auto flex size-10 items-center justify-center gap-2.5 rounded-full bg-surface-sunken text-sm text-fg-muted hover:bg-surface-hover md:ml-0 md:h-11 md:w-full md:max-w-xl md:justify-start md:px-4">
        <Search className="size-[18px] shrink-0" aria-hidden /><span className="sr-only flex-1 truncate text-left md:not-sr-only">Search people, sites and records</span><Kbd aria-hidden className="hidden md:inline-flex">⌘K</Kbd>
      </button>
      <span className="hidden flex-1 md:block" />
      {quick.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild><button type="button" className="hidden h-10 items-center gap-1.5 rounded-full bg-action px-4 text-sm font-semibold text-action-foreground hover:bg-action-hover md:flex"><Plus className="size-4" aria-hidden />New</button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">{quick.map((entry) => <DropdownMenuItem key={entry.label} onSelect={() => startNew(entry)}><entry.Icon />{entry.label}</DropdownMenuItem>)}</DropdownMenuContent>
        </DropdownMenu>
      )}
      <Link href="/company/notifications" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} className="relative grid size-10 place-items-center rounded-full bg-surface-sunken text-fg hover:bg-surface-hover"><Bell className="size-[18px]" aria-hidden />{unread > 0 && <span className="absolute right-2 top-2 size-2.5 rounded-full bg-critical ring-2 ring-surface-sunken" aria-hidden />}</Link>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><button type="button" className="flex items-center gap-2.5 rounded-full md:pl-2"><span className="max-w-40 truncate text-sm font-medium max-md:sr-only">{data.user.name}</span><span className="sr-only">, account menu</span><span aria-hidden><Avatar name={data.user.name} size={40} /></span></button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <DropdownMenuLabel>{data.user.name}<span className="block text-xs font-normal text-fg-muted">{data.organization.name}</span></DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs font-semibold uppercase tracking-wide text-fg-muted">Appearance</DropdownMenuLabel>
          {themeOptions.map(({ id, label, Icon }) => <DropdownMenuItem key={id} onSelect={(event) => { event.preventDefault(); setPreference(id); }}><Icon />{label}{preference === id && <Check className="ml-auto size-4 text-primary" aria-label="Selected" />}</DropdownMenuItem>)}
          <DropdownMenuSeparator />
          {(pwa.canInstall || pwa.ios) && <DropdownMenuItem onSelect={() => { if (pwa.canInstall) void pwa.install(); else toast({ title: "Install Vardren on this device", description: "Tap the Share button, then Add to Home Screen." }); }}>Install the app</DropdownMenuItem>}
          {(pwa.push === "on" || pwa.push === "off" || pwa.push === "blocked") && <DropdownMenuItem onSelect={() => { void pwa.togglePush().then((message) => toast({ title: "Alerts", description: message })); }}>{pwa.push === "on" ? "Turn alerts off" : "Turn alerts on"}</DropdownMenuItem>}
          <DropdownMenuItem asChild><Link href="/company/profile">Profile and account security</Link></DropdownMenuItem>
          <DropdownMenuItem onSelect={() => window.dispatchEvent(new Event("vardren:lock"))}>Lock device</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => window.dispatchEvent(new Event("vardren:set-pin"))}>Set or change PIN</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onSignOut}>Sign out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}

