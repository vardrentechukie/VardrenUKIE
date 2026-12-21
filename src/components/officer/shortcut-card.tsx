"use client";
import Link from "next/link";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type Shortcut = { label: string; description?: string; href: string; Icon: LucideIcon; tint: string };

/** Matches Today’s pastel cards, with an icon to make on-shift tasks easy to recognise. */
export function OfficerShortcutCard({ label, description, href, Icon, tint, onClick }: Shortcut & { onClick?: () => void }) {
  return <Link href={href} onClick={onClick} className={cn("flex min-h-32 w-full flex-col justify-between gap-3 rounded-[24px] p-4 text-left text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black", tint)}>
    <span className="flex items-center justify-between gap-2"><Icon className="size-6" aria-hidden /><span className="grid size-9 place-items-center rounded-full bg-white/70"><ArrowUpRight className="size-4" aria-hidden /></span></span>
    <span className="grid gap-0.5"><span className="text-base font-semibold tracking-[-0.01em]">{label}</span>{description && <span className="text-xs text-black/70">{description}</span>}</span>
  </Link>;
}
