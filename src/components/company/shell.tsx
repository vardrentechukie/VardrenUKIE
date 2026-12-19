"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Check, ChevronDown, Monitor, Moon, Plus, Search, Sun } from "lucide-react";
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
import { MenuSheet, MobileBar, NewSheet, SectionNav, SectionsSheet, Sidebar, sidebarLabel } from "./navigation";
import { quickFor } from "./quick-actions";
import { CompanySearch } from "./search";

/** The company workspace frame. The server has already authenticated the person and chosen their organisation; this renders what they may open. */
export function CompanyShell({ data, children }: { data: SuiteApps; children: React.ReactNode }) {
  return (
    <CompanyProvider data={data}>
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
  const [sheet, setSheet] = React.useState<"" | "menu" | "sections" | "new">("");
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
  const leave = () => { void s.flushWrites().catch(() => undefined).then(() => services.session.signOut()).catch(() => undefined).finally(() => window.location.assign("/login")); };
  const theoContext = app ? `${sidebarLabel(app)}${item ? ` · ${item.label}` : ""}` : "Today";
  return (
    <DirectoryProvider home={data}>
      <div className="flex h-dvh flex-col bg-background text-fg">
        <a href="#company-main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[var(--z-critical)] focus:rounded-md focus:bg-surface-raised focus:px-3 focus:py-2">Skip to content</a>
        <SecureAccess identity={data.user.name} organisation={data.organization.name} onUnlocked={() => { setEpoch((value) => value + 1); router.refresh(); }} onSignOut={leave} onSwitchAccount={leave} />
        <Header app={app} item={item} special={special} onSearch={() => setSearch(true)} onSections={() => setSheet("sections")} onSignOut={leave} />
        <div className="flex min-h-0 flex-1">
          <Sidebar app={app} />
          {app && item && <SectionNav app={app} item={item} />}
          <main id="company-main" tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-y-auto pb-[calc(var(--bottom-nav-h)+1.5rem+env(safe-area-inset-bottom))] outline-none md:pb-0"><React.Fragment key={epoch}>{children}</React.Fragment></main>
        </div>
        {data.user.theo && <TheoBubble context={theoContext} />}
        <MobileBar app={app} onMenu={() => setSheet("menu")} onNew={() => setSheet("new")} onSearch={() => setSearch(true)} />
        <MenuSheet open={sheet === "menu"} onOpenChange={(open) => setSheet(open ? "menu" : "")} />
        <SectionsSheet open={sheet === "sections"} onOpenChange={(open) => setSheet(open ? "sections" : "")} app={app} item={item} />
        <NewSheet open={sheet === "new"} onOpenChange={(open) => setSheet(open ? "new" : "")} data={data} onNew={startNew} />
        <CompanySearch open={search} onOpenChange={setSearch} />
      </div>
    </DirectoryProvider>
  );
}

/** The same initials the avatar shows, so the button's name contains its visible text. */
const initials = (name: string) => name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();
const themeOptions = [{ id: "light", label: "Light", Icon: Sun }, { id: "dark", label: "Dark", Icon: Moon }, { id: "system", label: "Match this device", Icon: Monitor }] as const;

function Header({ app, item, special, onSearch, onSections, onSignOut }: { app: App | null; item: { label: string } | null; special?: string; onSearch: () => void; onSections: () => void; onSignOut: () => void }) {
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
  return (
    <header ref={headerRef} className="flex min-h-[var(--header-h)] shrink-0 items-center gap-2 px-3 pt-[env(safe-area-inset-top)]">
      <Link href={hrefFor(null)} aria-label="Vardren, Today" className="flex shrink-0 items-center"><img src="/icons/icon-192.png" alt="" width={28} height={28} className="size-7 rounded-md" /></Link>
      <Breadcrumbs items={trail} className="min-w-0 flex-1 max-sm:[&_li:first-child]:hidden max-sm:[&_li:nth-child(2)>svg]:hidden" />
      {app && sectionCount > 1 && <button type="button" onClick={onSections} aria-label={`${app.name} sections`} className="flex h-8 items-center gap-1 rounded-md border border-border px-2 text-xs font-medium lg:hidden">Sections<ChevronDown className="size-3.5" aria-hidden /></button>}
      <button type="button" onClick={onSearch} className="flex h-9 items-center gap-2 rounded-full bg-surface-raised px-3 text-sm text-fg-muted shadow-xs hover:bg-surface-hover md:w-56">
        <Search className="size-4 shrink-0" aria-hidden /><span className="sr-only flex-1 truncate text-left md:not-sr-only">Search</span><Kbd aria-hidden className="hidden md:inline-flex">⌘K</Kbd>
      </button>
      {quick.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild><button type="button" className="hidden h-8 items-center gap-1.5 rounded-full bg-action px-4 text-sm font-semibold text-action-foreground shadow-xs hover:bg-action-hover md:flex"><Plus className="size-4" aria-hidden />New</button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">{quick.map((entry) => <DropdownMenuItem key={entry.label} onSelect={() => startNew(entry)}><entry.Icon />{entry.label}</DropdownMenuItem>)}</DropdownMenuContent>
        </DropdownMenu>
      )}
      <Link href="/company/notifications" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} className="relative grid size-8 place-items-center rounded-md text-fg-secondary hover:bg-surface-hover"><Bell className="size-4" aria-hidden />{unread > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-primary" aria-hidden />}</Link>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><button type="button" aria-label={`${initials(data.user.name)}, account menu`} className="rounded-full"><Avatar name={data.user.name} size={32} /></button></DropdownMenuTrigger>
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

