import { Wordmark } from "./wordmark";

/**
 * Full-screen loading screen shown while the workspace opens. Deliberately quiet: the wordmark, one line of status and a slim
 * indeterminate bar, on the current theme's surface so it never flashes a different colour before the workspace appears.
 * The bar stops moving under reduced motion.
 */
export function Splash({ message = "Opening your workspace", detail }: { message?: string; detail?: string }) {
  return (
    <div role="status" aria-live="polite" aria-label={message} className="grid h-full min-h-dvh place-items-center bg-background px-6 text-fg">
      <div className="grid w-full max-w-xs justify-items-center gap-8 text-center">
        <Wordmark tone="auto" height={36} priority />
        <div className="grid w-full justify-items-center gap-3">
          <div aria-hidden className="h-0.5 w-full overflow-hidden rounded-full bg-border">
            <div className="h-full w-1/3 animate-[splash-bar_1.4s_var(--ease-standard)_infinite] rounded-full bg-gradient-to-r from-brand to-brand-accent" />
          </div>
          <p className="text-sm font-medium">{message}</p>
          {detail ? <p className="text-xs text-fg-muted">{detail}</p> : null}
        </div>
      </div>
    </div>
  );
}
