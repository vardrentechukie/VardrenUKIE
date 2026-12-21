"use client";
import * as React from "react";
import { CalendarCheck, MessagesSquare, FolderOpen, Menu, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export type BottomTab = "home" | "shift" | "comms" | "activity" | "launcher" | "create" | "profile" | "records-hub" | "more";
type Slot = { id: BottomTab; label: string; Icon: React.ElementType };
const left: Slot[] = [{ id: "home", label: "Today", Icon: CalendarCheck }, { id: "records-hub", label: "Records", Icon: FolderOpen }];
const right: Slot[] = [{ id: "comms", label: "Chat", Icon: MessagesSquare }, { id: "more", label: "More", Icon: Menu }];

/**
 * The phone's main menu: attached to the bottom edge of the screen (clear of the home indicator), with the create button raised in the middle.
 */
export function BottomNav({ active, onChange, activityCount, chatUnread, className }: { active: BottomTab; onChange: (t: BottomTab) => void; activityCount?: number; chatUnread?: number; className?: string }) {
  const tab = ({ id, label, Icon }: Slot) => {
    const isActive = active === id;
    return (
      <li key={id}>
        <button onClick={() => onChange(id)} aria-current={isActive ? "page" : undefined}
          className={cn("relative flex h-14 w-full flex-col items-center justify-center gap-0.5 text-2xs font-medium transition-colors", isActive ? "text-primary" : "text-fg-muted")}>
          <span className="relative">
            <Icon className="size-[22px]" strokeWidth={isActive ? 2.2 : 1.6} />
            {id === "comms" && chatUnread ? <span role="status" aria-label={`${chatUnread} unread messages`} className="absolute -right-2.5 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">{chatUnread > 99 ? "99+" : chatUnread}</span> : null}
            {id === "more" && activityCount ? <span className="absolute -right-2 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">{activityCount}</span> : null}
          </span>
          {label}
          {isActive && <span aria-hidden className="absolute bottom-1 h-1 w-5 rounded-full bg-primary" />}
        </button>
      </li>
    );
  };
  return (
    <nav aria-label="Primary" className={cn("relative z-20 rounded-t-[28px] bg-surface-raised pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_28px_-12px_rgb(0_0_0_/_0.3)]", className)}>
      <ul className="grid grid-cols-5 items-end px-2 pt-1">
        {left.map(tab)}
        <li className="grid place-items-center">
          <button onClick={() => onChange("create")} aria-label="Create record" aria-haspopup="dialog"
            className="-mt-7 mb-1 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-overlay ring-4 ring-surface-raised active:scale-95 active:bg-primary-hover">
            <Plus className="size-7" strokeWidth={2.4} />
          </button>
        </li>
        {right.map(tab)}
      </ul>
    </nav>
  );
}
