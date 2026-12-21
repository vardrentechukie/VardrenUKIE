import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-[background-color,box-shadow,color]  duration-[var(--duration-fast)] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-action text-action-foreground hover:bg-action-hover",
        /** Strong but not the main action: the dark ink button. */
        dark: "bg-primary text-primary-foreground shadow-xs hover:bg-primary-hover",
        secondary: "bg-surface-raised text-fg ring-1 ring-inset ring-border hover:ring-border-strong hover:bg-surface-hover",
        subtle: "bg-primary-subtle text-primary-subtle-foreground hover:bg-primary-subtle/70",
        ghost: "text-fg-secondary hover:bg-surface-hover hover:text-fg",
        /** Reserved: emergencies and destructive operations only. */
        critical: "bg-critical text-white hover:bg-critical-hover",
        "critical-outline": "border border-critical/40 bg-surface text-critical-text hover:bg-critical-subtle",
        link: "h-auto px-0 text-link underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-9 px-4 text-sm [&_svg]:size-4",
        md: "h-11 px-5 text-sm [&_svg]:size-4 sm:h-10",
        lg: "h-12 px-5 text-md [&_svg]:size-5", // mobile primary, >=48px target
        icon: "size-10 [&_svg]:size-5",
        "icon-sm": "size-9 [&_svg]:size-4",
        "icon-lg": "size-12 [&_svg]:size-5",
      },
      block: { true: "w-full" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export function Button({ className, variant, size, block, asChild, loading, children, disabled, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, block }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {asChild ? children : (
        <>
          {loading && <Loader2 className="animate-spin" aria-hidden />}
          {children}
        </>
      )}
    </Comp>
  );
}

export { buttonVariants };
