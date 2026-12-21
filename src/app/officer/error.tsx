"use client";
import { ErrorState } from "@/components/patterns/states";

export default function OfficerError({ unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return <div className="grid min-h-[50dvh] place-items-center p-6"><ErrorState title="This page could not be shown" body="Something went wrong. Check your connection and try again." onRetry={unstable_retry} /></div>;
}
