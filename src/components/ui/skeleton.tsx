import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-sm bg-neutral-subtle", className)} />;
}

export function RecordSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="flex gap-3 rounded-[22px] bg-surface-raised shadow-xs p-4">
      <Skeleton className="size-10 rounded-md" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-3.5 w-2/5" />
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="h-3 w-1/4" />
      </div>
    </div>
  );
}
