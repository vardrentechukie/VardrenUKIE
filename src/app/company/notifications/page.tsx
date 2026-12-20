import type { Metadata } from "next";
import { LegacyHost } from "@/components/company/legacy-host";
import { NotificationsView } from "@/components/company/notifications-view";

export const metadata: Metadata = { title: "Notifications", robots: { index: false, follow: false } };
export default function Page() { return <LegacyHost title="Notifications"><NotificationsView /></LegacyHost>; }
