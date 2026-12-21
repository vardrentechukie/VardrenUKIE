"use client";
import { useCompany } from "@/components/company/context";
import { OfficerRecordScreen } from "./record-screen";
import { OfficerShortcutCard } from "./shortcut-card";
import { MessagesSquare } from "lucide-react";
import { EmptyState } from "@/components/patterns/states";
import { companyHref, useOfficerLinks } from "./context";

/** Open the authorised frontline conversation screen directly, retaining the company link for delegated roles. */
export function OfficerChat() {
  const href = companyHref(useOfficerLinks(), "communications", "messages");
  const { data } = useCompany();
  if (href && data.user.frontline) return <OfficerRecordScreen root="comms" />;
  return (
    <div className="grid gap-4 px-4 py-3 md:px-1 md:py-2">
      {href
        ? <><h1 className="text-xl font-semibold tracking-tight">Messages</h1><div className="max-w-lg"><OfficerShortcutCard href={href} label="Open messages" description="Your conversations with supervisors, control and your team" Icon={MessagesSquare} tint="bg-tint-blush" /></div></>
        : <EmptyState title="Messages are not switched on" body="Your company has not enabled messaging for your account." />}
    </div>
  );
}

