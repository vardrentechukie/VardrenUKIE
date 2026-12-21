"use client";
import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { EmptyState } from "@/components/patterns/states";
import { companyHref, useOfficerLinks } from "./context";

/** Messaging is being rebuilt separately. Until it has its own officer screens this opens the existing messages, so nobody loses access. */
export function OfficerChat() {
  const href = companyHref(useOfficerLinks(), "communications", "messages");
  return (
    <div className="p-4">
      {href
        ? <div className="grid gap-3 rounded-2xl bg-surface-raised p-5 shadow-xs"><MessagesSquare className="size-7" aria-hidden /><h1 className="text-lg font-semibold">Messages</h1><p className="text-sm text-fg-secondary">Open your conversations with your supervisor, control and your team.</p><Link href={href} className="inline-flex h-12 items-center justify-center rounded-full bg-black px-5 text-sm font-semibold text-white">Open messages</Link></div>
        : <EmptyState title="Messages are not switched on" body="Your company has not enabled messaging for your account." />}
    </div>
  );
}
