"use client";
import * as React from "react";
import { ArrowLeft, Building2, Languages, MapPin, Users, ShieldCheck, Smartphone, ClipboardList, Tags, BellRing, GitBranch, Archive, ScrollText, Plug, Lock, MessagesSquare, Boxes, ChevronRight } from "lucide-react";
import { RestrictedState } from "@/components/patterns/states";
import { cn } from "@/lib/utils";
import { tintClass, type Tint } from "@/lib/tint";
import { useVardren } from "../../store";
import { AdminProvider } from "./provider";
import { OrganizationSettings, TerminologySettings, PermissionsSettings, CategoriesSettings, NotificationsSettings, ApprovalsSettings, RetentionSettings, FormsSettings } from "./configuration";
import { SitesSettings, UsersSettings, ChannelsSettings, DevicesSettings } from "./directories";
import { Applications } from "../../suite/applications";
import { IntegrationsSettings, SecuritySettings, AuditSettings } from "./system";

type Section = { id: string; label: string; about: string; Icon: React.ElementType; Content: React.ComponentType };
type Group = { label: string; tint: Tint; sections: Section[] };

/** Every entry is a screen that exists and saves real settings. Descriptions say what the screen does, nothing more. */
const groups: Group[] = [
  { label: "Your organisation", tint: "lavender", sections: [
    { id: "org", label: "Organisation and officer apps", about: "Company name and what officers see in their app.", Icon: Building2, Content: OrganizationSettings },
    { id: "sites", label: "Sites", about: "The sites you protect and their details.", Icon: MapPin, Content: SitesSettings },
    { id: "apps", label: "Modules", about: "Switch the modules in your plan on or off for the whole company.", Icon: Boxes, Content: () => <Applications embedded /> },
    { id: "terms", label: "Terminology", about: "Rename terms across the workspace to match how you work.", Icon: Languages, Content: TerminologySettings },
  ] },
  { label: "People and access", tint: "mint", sections: [
    { id: "users", label: "Users", about: "Invite people, assign roles and set which sites they can reach.", Icon: Users, Content: UsersSettings },
    { id: "roles", label: "Roles and permissions", about: "What each role is allowed to see and do.", Icon: ShieldCheck, Content: PermissionsSettings },
    { id: "devices", label: "Sessions and devices", about: "Signed-in sessions and devices, with the option to revoke them.", Icon: Smartphone, Content: DevicesSettings },
    { id: "security", label: "Security", about: "Authenticator verification and the protections that are always enforced.", Icon: Lock, Content: SecuritySettings },
  ] },
  { label: "How work runs", tint: "peach", sections: [
    { id: "forms", label: "Forms", about: "Which forms are in use and which need approval.", Icon: ClipboardList, Content: FormsSettings },
    { id: "categories", label: "Incident categories", about: "The categories used when logging incidents.", Icon: Tags, Content: CategoriesSettings },
    { id: "notifications", label: "Notification rules", about: "Which events send in-app notifications.", Icon: BellRing, Content: NotificationsSettings },
    { id: "approvals", label: "Approval workflows", about: "Who must approve each kind of record.", Icon: GitBranch, Content: ApprovalsSettings },
    { id: "channels", label: "Communications", about: "Shared channels everyone in the company or a site can see.", Icon: MessagesSquare, Content: ChannelsSettings },
  ] },
  { label: "Records and connections", tint: "sky", sections: [
    { id: "retention", label: "Retention and legal holds", about: "Retention periods, records due for review and legal holds.", Icon: Archive, Content: RetentionSettings },
    { id: "audit", label: "Audit log", about: "An append-only record of recent organisation events.", Icon: ScrollText, Content: AuditSettings },
    { id: "integrations", label: "Integrations", about: "Connection details for outside systems, such as rostering.", Icon: Plug, Content: IntegrationsSettings },
  ] },
];
const all = groups.flatMap((group) => group.sections.map((section) => ({ ...section, tint: group.tint, group: group.label })));
const fromHash = () => { const id = typeof window === "undefined" ? "" : window.location.hash.slice(1); return all.some((section) => section.id === id) ? id : ""; };

export function LiveAdministration() {
  const s = useVardren();
  const [section, setSection] = React.useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the address after hydration, and follows the back button
  React.useEffect(() => { setSection(fromHash()); const onHash = () => setSection(fromHash()); window.addEventListener("hashchange", onHash); return () => window.removeEventListener("hashchange", onHash); }, []);
  const open = (id: string) => { history.pushState(null, "", `${window.location.pathname}${window.location.search}#${id}`); setSection(id); };
  const home = () => { history.pushState(null, "", window.location.pathname + window.location.search); setSection(""); };
  if (!s.can("admin")) return <RestrictedState reason="Only organisation administrators can manage these settings." />;
  const current = all.find((item) => item.id === section);
  return (
    <AdminProvider>
      <div className="grid content-start gap-5 px-4 py-4 md:px-1 md:py-2">
        {current ? (
          <>
            <div className="grid gap-2">
              <button type="button" onClick={home} className="inline-flex h-9 items-center gap-1.5 justify-self-start rounded-full bg-surface-raised px-3.5 text-sm font-medium text-fg-secondary shadow-xs hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"><ArrowLeft className="size-4" aria-hidden />All settings</button>
              <h1 className="text-[1.75rem] font-medium leading-tight tracking-[-0.03em] sm:text-[2rem]">{current.label}</h1>
              <p className="text-sm text-fg-secondary">{current.about}</p>
            </div>
            <div className="grid min-w-0 content-start gap-5"><current.Content /></div>
          </>
        ) : (
          <>
            <div><h1 className="text-[1.75rem] font-medium leading-tight tracking-[-0.03em] sm:text-[2rem]">Settings</h1><p className="text-sm text-fg-secondary">Everything that controls how your company uses Vardren. Changes apply to the whole organisation.</p></div>
            {groups.map((group) => (
              <section key={group.label} aria-labelledby={`settings-${group.tint}`} className="grid gap-2.5">
                <h2 id={`settings-${group.tint}`} className="px-1 text-sm font-medium text-fg-secondary">{group.label}</h2>
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {group.sections.map(({ id, label, about, Icon }) => (
                    <li key={id}>
                      <button type="button" onClick={() => open(id)} className={cn("flex h-full min-h-36 w-full flex-col justify-between gap-5 rounded-[24px] p-5 text-left text-black transition-transform hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus motion-reduce:transition-none", tintClass[group.tint])}>
                        <span className="flex items-start justify-between"><span aria-hidden className="grid size-11 place-items-center rounded-2xl bg-white/75 [&_svg]:size-5"><Icon /></span><ChevronRight aria-hidden className="size-5" /></span>
                        <span className="min-w-0"><span className="block text-base font-semibold tracking-[-0.01em]">{label}</span><span className="mt-1 block text-sm text-black/70">{about}</span></span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>
    </AdminProvider>
  );
}
