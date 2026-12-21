import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium leading-none [&_svg]:size-3",
  {
    variants: {
      tone: {
        neutral: "bg-surface-sunken text-fg-secondary ring-1 ring-inset ring-border",
        info: "bg-tint-sky text-black",
        success: "bg-tint-mint text-black",
        warning: "bg-tint-amber text-black",
        critical: "bg-critical-subtle text-critical-subtle-foreground",
        outline: "border border-border-strong text-fg-secondary",
        solid: "bg-brand text-fg-inverse dark:bg-surface-hover dark:text-fg",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

export function Badge({ className, tone, ...props }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
