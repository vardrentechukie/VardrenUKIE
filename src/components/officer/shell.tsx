"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenText, CalendarClock, FileSignature, FolderOpen, Home, Menu, MessagesSquare, NotebookPen, Plus, TriangleAlert, UserRound } from "lucide-react";
import { Sidebar, WorkspaceMobileBar, type RailEntry } from "@/components/company/navigation";
import { WorkspaceHeader } from "@/components/company/workspace-header";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { appIdForSegment } from "@/config/routes";
import { OfficerLinks, companyHref } from "./context";
import { OfficerShortcutCard, type Shortcut } from "./shortcut-card";

/** Connection status is a hint only; each operation must still be confirmed by the server. */
function useOnline() {
  return React.useSyncExternalStore(
    (notify) => { window.addEventListener("online", notify); window.addEventListener("offline", notify); return () => { window.removeEventListener("online", notify); window.removeEventListener("offline", notify); }; },
    () => navigator.onLine,
    () => true,
  );
}

/** Share the company workspace chrome, but never its management destinations or global search. */
export function OfficerShell({ organisation, links, children, onSignOut }: { organisation: string; links: string[]; children: React.ReactNode; onSignOut: () => void }) {
  const path = usePathname();
  const online = useOnline();
  const [sheet, setSheet] = React.useState<"" | "menu" | "new">("");
  const app = path.startsWith("/company/") ? appIdForSegment(path.split("/")[2]) : null;
  const activeHref = path === "/company/profile" ? "/officer/profile" : app === "communications" ? "/officer/chat" : app === "workplace" ? (["shifts", "claim"].includes(path.split("/")[3]) ? "/officer/shifts" : "/officer/profile") : app ? "/officer/operations" : path;
  const set = React.useMemo(() => new Set(links), [links]);
  const messages = set.has("communications/messages");
  const operations = links.some((link) => /^(operations|patrols|documents)\//.test(link));
  const tabs = [
    { key: "home", label: "Today", Icon: Home, href: "/officer/home" },
    { key: "workforce", label: "Shifts", Icon: CalendarClock, href: "/officer/shifts" },
    ...(operations ? [{ key: "operations", label: "Operations", Icon: FolderOpen, href: "/officer/operations" }] : []),
    ...(messages ? [{ key: "communications", label: "Messages", Icon: MessagesSquare, href: "/officer/chat" }] : []),
    { key: "workplace", label: "Profile", Icon: UserRound, href: "/officer/profile" },
  ];
  const rail = tabs.map((tab) => ({ ...tab, current: activeHref === tab.href || activeHref.startsWith(`${tab.href}/`) })) satisfies RailEntry[];
  const current = (href: string) => rail.some((entry) => entry.href === href && entry.current);
  const place = path === "/company/notifications" ? "Notifications" : path === "/company/profile" ? "Profile" : rail.find((entry) => entry.current)?.label ?? "Today";
  const reportOptions: (Omit<Shortcut, "href"> & { href: string | null })[] = [
    { label: "Incident report", Icon: TriangleAlert, tint: "bg-tint-peach", href: companyHref(set, "operations", "incidents") },
    { label: "Occurrence entry", Icon: BookOpenText, tint: "bg-tint-lavender", href: companyHref(set, "operations", "occurrence") },
    { label: "Pocket notebook", Icon: NotebookPen, tint: "bg-tint-sky", href: companyHref(set, "operations", "notebook") },
    { label: "Statements and forms", Icon: FileSignature, tint: "bg-tint-mint", href: companyHref(set, "operations", "statements") },
  ];
  const reports = reportOptions.filter((entry): entry is Shortcut => !!entry.href);
  return (
    <OfficerLinks value={set}>
      <div className="app-wash flex h-dvh flex-col text-fg md:flex-row md:gap-3 md:p-3">
        <a href="#officer-main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[var(--z-critical)] focus:rounded-md focus:bg-surface-raised focus:px-3 focus:py-2">Skip to content</a>
        <Sidebar app={null} officerNavigation={rail} />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col md:gap-3">
          <WorkspaceHeader app={null} item={null} officer officerPlace={place} onOfficerNew={reports.length ? () => setSheet("new") : undefined} offline={!online} onSignOut={onSignOut} />
          {!online && <p role="alert" className="bg-warning-subtle px-4 py-2 text-xs text-warning-text md:rounded-xl">You are offline. What you see may be out of date, and nothing you send now reaches Vardren until you reconnect.</p>}
          <main id="officer-main" tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-y-auto pb-[calc(var(--bottom-nav-h)+1.5rem+env(safe-area-inset-bottom))] outline-none md:-mx-1 md:px-1 md:pb-2">{children}</main>
        </div>
        <WorkspaceMobileBar tabs={[
          { id: "today", label: "Today", icon: Home, href: "/officer/home", current: current("/officer/home") },
          { id: "work", label: "Shifts", icon: CalendarClock, href: "/officer/shifts", current: current("/officer/shifts") },
          { id: "new", label: "New", icon: Plus, onSelect: () => setSheet("new") },
          messages ? { id: "messages", label: "Messages", icon: MessagesSquare, href: "/officer/chat", current: current("/officer/chat") } : { id: "profile", label: "Profile", icon: UserRound, href: "/officer/profile", current: current("/officer/profile") },
          { id: "menu", label: "Menu", icon: Menu, onSelect: () => setSheet("menu"), current: current("/officer/operations") || (messages && current("/officer/profile")) },
        ]} />
        <Drawer open={sheet === "menu"} onOpenChange={(open) => setSheet(open ? "menu" : "")}>
          <DrawerContent side="bottom" title="Menu" description={organisation}>
            <div className="grid grid-cols-2 gap-3 overflow-y-auto p-4">
              {rail.map(({ href, label, Icon, key }) => <OfficerShortcutCard key={key} href={href} label={label} Icon={Icon} tint={key === "home" ? "bg-tint-amber" : key === "operations" ? "bg-tint-peach" : key === "workforce" ? "bg-tint-sky" : key === "communications" ? "bg-tint-blush" : "bg-tint-mint"} onClick={() => setSheet("")} />)}
            </div>
          </DrawerContent>
        </Drawer>
        <Drawer open={sheet === "new"} onOpenChange={(open) => setSheet(open ? "new" : "")}>
          <DrawerContent side="bottom" title="New report" description="Choose where to start your report">
            {reports.length ? <ul className="grid gap-1 overflow-y-auto p-3">{reports.map(({ label, href, Icon, tint }) => <li key={label}><Link href={href} onClick={() => setSheet("")} className="flex min-h-12 items-center gap-3 rounded-lg px-4 text-sm hover:bg-surface-hover"><span className={`grid size-8 place-items-center rounded-full text-black ${tint}`}><Icon className="size-4" aria-hidden /></span>{label}</Link></li>)}</ul> : <p className="p-5 text-sm text-fg-secondary">Your account has no reporting sections switched on.</p>}
          </DrawerContent>
        </Drawer>
      </div>
    </OfficerLinks>
  );
}
