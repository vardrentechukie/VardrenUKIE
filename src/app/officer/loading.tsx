export default function Loading() {
  return <div role="status" aria-live="polite" className="grid gap-3 p-4"><span className="sr-only">Loading</span><div className="h-40 animate-pulse rounded-xl bg-surface-hover" /><div className="h-24 animate-pulse rounded-xl bg-surface-hover" /></div>;
}
