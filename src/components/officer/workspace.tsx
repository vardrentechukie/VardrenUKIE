"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CompanyProvider } from "@/components/company/context";
import { SecureAccess } from "@/components/secure-access/secure-access";
import { Toaster, toast } from "@/components/ui/toast";
import { useIdleSignOut } from "@/lib/use-idle-signout";
import { useVardren, VardrenStore } from "@/prototype/store";
import { DirectoryProvider } from "@/prototype/suite/directory";
import type { SuiteApps } from "@/prototype/suite/client";
import { services } from "@/services";
import { OfficerShell } from "./shell";

/** Both officer routes and authorised legacy deep links use this frame.
 * It has no management launcher, global search, company dashboard or Theo.
 */
export function OfficerWorkspace({ data, children }: { data: SuiteApps; children: React.ReactNode }) {
  return <CompanyProvider data={data} platformAdmin={false}>
    <VardrenStore>
      <DirectoryProvider home={data}><Frame data={data}>{children}</Frame></DirectoryProvider>
      <Toaster />
    </VardrenStore>
  </CompanyProvider>;
}

function Frame({ data, children }: { data: SuiteApps; children: React.ReactNode }) {
  const router = useRouter();
  const { flushWrites } = useVardren();
  const [epoch, setEpoch] = React.useState(0);
  const leave = React.useCallback(() => {
    void flushWrites().catch(() => undefined).then(() => services.session.signOut()).catch(() => undefined).finally(() => window.location.assign("/login"));
  }, [flushWrites]);
  useIdleSignOut({ enabled: true, onWarn: (seconds) => toast({ title: "Still there?", description: `You will be signed out in about ${Math.ceil(seconds / 60)} minutes unless you use Vardren.` }), onExpire: leave });
  React.useEffect(() => {
    const expired = () => window.location.assign(`/login?reason=session&next=${encodeURIComponent(window.location.pathname)}`);
    window.addEventListener("vardren:session-expired", expired);
    return () => window.removeEventListener("vardren:session-expired", expired);
  }, []);
  const links = data.apps.flatMap((app) => app.nav.filter((item) => !item.hidden).map((item) => `${app.id}/${item.id}`));
  return <>
    <SecureAccess identity={data.user.name} organisation={data.organization.name} onUnlocked={() => { setEpoch((value) => value + 1); router.refresh(); }} onSignOut={leave} onSwitchAccount={leave} />
    <OfficerShell organisation={data.organization.name} links={links} onSignOut={leave}>
      <React.Fragment key={epoch}>{children}</React.Fragment>
    </OfficerShell>
  </>;
}

