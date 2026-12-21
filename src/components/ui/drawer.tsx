"use client";
import * as React from "react";
import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/** Side panel (desktop record detail) or bottom sheet (mobile actions). */
export const Drawer = D.Root;
export const DrawerTrigger = D.Trigger;
export const DrawerClose = D.Close;

export function DrawerContent({
  side = "right",
  className,
  children,
  title,
  description,
  ...props
}: React.ComponentProps<typeof D.Content> & { side?: "right" | "bottom"; title: string; description?: string }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-overlay max-md:top-[var(--app-header-h,0px)]" />
      <D.Content
        className={cn(
          "fixed z-50 flex flex-col bg-surface shadow-overlay",
          side === "right" && "inset-y-0 right-0 w-full max-w-md md:inset-y-3 md:right-3 md:rounded-[28px] max-md:top-[var(--app-header-h,0px)] max-md:max-w-none max-md:rounded-l-none max-md:rounded-t-3xl max-md:border-l-0 max-md:border-t",
          side === "bottom" && "inset-x-0 bottom-0 mx-auto max-h-[min(88dvh,calc(100dvh-var(--app-header-h,0px)))] w-full sm:max-w-[430px] rounded-t-3xl border-t border-border pb-[env(safe-area-inset-bottom)]",
          className,
        )}
        {...props}
      >
        {side === "bottom" && <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-border-strong" aria-hidden />}
        <div className="flex items-start justify-between gap-3 px-6 pb-3 pt-6">
          <div className="grid gap-0.5">
            <D.Title className="text-xl font-medium tracking-[-0.02em] text-fg">{title}</D.Title>
            {description ? <D.Description className="text-sm text-fg-muted">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
          </div>
          <D.Close className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-sunken text-fg hover:bg-surface-hover" aria-label="Close">
            <X className="size-4" />
          </D.Close>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </D.Content>
    </D.Portal>
  );
}
