"use client";
import { LaunchChecklistCard } from "./onboarding/launch-checklist";
import * as React from "react";
import { ArrowRight, LayoutDashboard, LogIn, Radio, ShieldCheck, Smartphone } from "lucide-react";
import { Wordmark } from "@/components/brand/wordmark";
import { Button } from "@/components/ui/button";
import { useInstall } from "@/components/providers/pwa";
import { toast } from "@/components/ui/toast";
import { dataSource } from "@/services";
import { useVardren, D, type Surface } from "./store";

type Go = (id: Surface | "admin") => void;
const LAST = "vardren.last-app";

/**
 * Application chooser. Vardren is three applications on one backend, one identity and one set of records:
 * Desktop for operations and investigation, Mobile for frontline work, Admin for managers on the move.
 */
export function Launcher({ go }: { go: Go }) {
  const s = useVardren();
  const pwa = useInstall();
  const [last, setLast] = React.useState("");
  React.useEffect(() => { try { setLast(window.localStorage.getItem(LAST) ?? ""); } catch { /* preference only */ } }, []);
  const staff = s.can("ops.supervise") || s.can("command");
  const pick = (id: string, run: () => void) => { try { window.localStorage.setItem(LAST, id); } catch { /* preference only */ } run(); };
  const apps = [
    { id: "desktop", name: "Vardren Desktop", body: "Operations, control room, investigations and administration.", Icon: LayoutDashboard, show: s.can("reports") || s.can("admin") || staff, run: () => go("portal") },
    { id: "mobile", name: "Vardren Mobile", body: "Today, records, chat and reporting for frontline work.", Icon: Smartphone, show: true, run: () => go("mobile") },
    { id: "manage", name: "Vardren Admin", body: "Approvals, people, devices and service health on your phone.", Icon: ShieldCheck, show: s.can("admin") || s.can("ops.supervise") || s.can("command"), run: () => go("manage") },
    { id: "control", name: "Control room", body: "Live dispatch and radio-style command view.", Icon: Radio, show: s.can("command"), run: () => go("command") },
  ].filter((app) => app.show);
  const firstName = dataSource === "api" ? (s.backendUser && !s.backendUser.includes("@") ? s.backendUser.split(" ")[0] : "") : D.me.name.split(" ")[0];
  return (
    <main className="grid h-full place-items-center overflow-y-auto bg-background p-4">
      <div className="grid w-full max-w-md gap-6">
        <Wordmark tenant tone="auto" height={28} />
        <div>
          <h1 className="text-lg font-semibold">{firstName ? `Welcome, ${firstName}` : "Welcome"}</h1>
          <p className="text-sm text-fg-secondary">{s.role.name} · {s.site.name}</p>
        </div>
        {dataSource === "api" && s.backendUser && s.can("admin") && <LaunchChecklistCard open={(target) => go(target)} />}
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {apps.map(({ id, name, body, Icon, run }) => (
            <li key={id}>
              <button type="button" onClick={() => pick(id, run)} autoFocus={id === last} className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-surface-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
                <Icon className="size-5 shrink-0 text-fg-secondary" aria-hidden />
                <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{name}{last === id && <span className="ml-2 text-xs font-normal text-fg-muted">Last used</span>}</span><span className="block text-xs text-fg-muted">{body}</span></span>
                <ArrowRight className="size-4 shrink-0 text-fg-muted" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          {(pwa.canInstall || pwa.ios) && <Button size="sm" variant="secondary" onClick={() => { if (pwa.canInstall) void pwa.install(); else toast({ title: "Install Vardren on this device", description: "In Safari choose Share, then Add to Home Screen." }); }}>Install on this device</Button>}
          {dataSource === "api" && !s.backendUser && <Button size="sm" onClick={() => go("auth")}><LogIn /> Sign in</Button>}
        </div>
      </div>
    </main>
  );
}
