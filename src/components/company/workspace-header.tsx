"use client";
import { Wordmark } from "@/components/brand/wordmark";
import Link from "next/link";
import { Bell, Check, Monitor, Moon, Plus, Search, Sun, WifiOff } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import { toast } from "@/components/ui/toast";
import { useInstall } from "@/components/providers/pwa";
import { useTheme } from "@/components/providers/theme-provider";
import { destinationApps, entryNav } from "@/config/suite/apps";
import type { App } from "@/config/suite/types";
import { useAppHeader } from "@/lib/use-app-header";
import { useVardren } from "@/prototype/store";
import { useCompany } from "./context";
import { sidebarLabel } from "./navigation";
import { quickFor } from "./quick-actions";

const themeOptions = [{ id: "light", label: "Light", Icon: Sun }, { id: "dark", label: "Dark", Icon: Moon }, { id: "system", label: "Match this device", Icon: Monitor }] as const;

export function WorkspaceHeader({ app, item, special, onSearch, onSignOut, officer = false, officerPlace, onOfficerNew, offline = false }: {
  app: App | null; item: { label: string } | null; special?: string; onSearch?: () => void; onSignOut: () => void;
  officer?: boolean; officerPlace?: string; onOfficerNew?: () => void; offline?: boolean;
}) {
  const { data, hrefFor, startNew } = useCompany();
  const s = useVardren();
  const pwa = useInstall();
  const { preference, setPreference } = useTheme();
  const headerRef = useAppHeader<HTMLElement>();
  const quick = officer ? [] : quickFor(data);
  const homeHref = officer ? "/officer/home" : hrefFor(null);
  const profileHref = officer ? "/officer/profile" : "/company/profile";
  const unread = s.notifications.filter((entry) => !entry.read).length;
  const sectionCount = app ? destinationApps(app, data.apps).reduce((sum, member) => sum + member.nav.length, 0) : 0;
  const trail: Crumb[] = [{ label: data.organization.name, href: app || special || (officer && officerPlace !== "Today") ? homeHref : undefined }];
  if (officer && officerPlace) { trail.push({ label: officerPlace }); }
  else if (app) { trail.push({ label: sidebarLabel(app), href: sectionCount > 1 && item ? hrefFor(app.id, entryNav(app)) : undefined }); if (item && sectionCount > 1) trail.push({ label: item.label }); }
  else if (special === "notifications") trail.push({ label: "Notifications" });
  else if (special === "profile") trail.push({ label: "Profile" });
  else trail.push({ label: "Today" });
  const place = officerPlace ?? trail[trail.length - 1]?.label ?? "Today";
  return (
    <header ref={headerRef} className="flex min-h-14 shrink-0 items-center gap-2 px-4 pt-[env(safe-area-inset-top)] md:min-h-16 md:rounded-[24px] md:bg-surface-raised md:px-3 md:pt-0 md:shadow-xs">
      <Link href={homeHref} aria-label="Vardren, Today" className="flex shrink-0 items-center md:hidden"><Wordmark tone="auto" height={22} /></Link>
      <span className="sr-only md:hidden">{place}</span>
      <Breadcrumbs items={trail} className="sr-only" />
      {!officer && <button type="button" onClick={onSearch} className="ml-auto flex size-10 items-center justify-center gap-2.5 rounded-full bg-surface-sunken text-sm text-fg-muted hover:bg-surface-hover md:ml-0 md:h-11 md:w-full md:max-w-xl md:justify-start md:px-4">
        <Search className="size-[18px] shrink-0" aria-hidden /><span className="sr-only flex-1 truncate text-left md:not-sr-only">Search people, sites and records</span><Kbd aria-hidden className="hidden md:inline-flex">⌘K</Kbd>
      </button>}
      {officer && <div className="hidden min-w-0 flex-1 px-2 md:block"><p className="truncate text-xs text-fg-muted">{data.organization.name}</p><p className="truncate text-base font-semibold">{place}</p></div>}
      <span className={officer ? "flex-1 md:hidden" : "hidden flex-1 md:block"} />
      {officer && offline && <span role="status" className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warning-subtle px-2.5 py-1 text-xs font-medium text-warning-text"><WifiOff className="size-4" aria-hidden /><span className="sr-only sm:not-sr-only">Offline</span></span>}
      {officer && onOfficerNew && <button type="button" onClick={onOfficerNew} className="hidden h-10 items-center gap-1.5 rounded-full bg-action px-4 text-sm font-semibold text-action-foreground hover:bg-action-hover md:flex"><Plus className="size-4" aria-hidden />New</button>}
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
          <DropdownMenuItem asChild><Link href={profileHref}>Profile and account security</Link></DropdownMenuItem>
          <DropdownMenuItem onSelect={() => window.dispatchEvent(new Event("vardren:lock"))}>Lock device</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => window.dispatchEvent(new Event("vardren:set-pin"))}>Set or change PIN</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onSignOut}>Sign out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
