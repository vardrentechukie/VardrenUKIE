"use client";
import * as React from "react";
import Link from "next/link";
import { LifeBuoy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Wordmark } from "@/components/brand/wordmark";

/** Where Vardren support staff enter a one-time code. They must already be signed in with their own account and two-step sign-in. */
export function SupportEntry() {
  const [code, setCode] = React.useState(""); const [error, setError] = React.useState(""); const [busy, setBusy] = React.useState(false);
  const submit = async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/support", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      const body = (await response.json().catch(() => ({}))) as { result?: { slug: string }; error?: string };
      if (response.status === 401) { setError("Sign in to Vardren with your own account first, then come back to this page."); return; }
      if (!response.ok || !body.result) { setError(body.error ?? "That code did not work."); return; }
      window.location.href = `/${body.result.slug}`;
    } finally { setBusy(false); }
  };
  return (
    <div className="glow-top grid min-h-dvh place-items-center bg-background p-6 text-fg">
      <div className="grid w-full max-w-sm gap-5">
        <Wordmark tone="auto" height={22} />
        <div className="grid gap-1"><h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight"><LifeBuoy className="size-5 text-primary" /> Support access</h1>
          <p className="text-sm text-fg-muted">Enter the one-time code you were given. It opens one company for a limited time. Everything you do is recorded as Vardren support and the company can see it.</p></div>
        <Input aria-label="Support code" autoComplete="off" autoFocus placeholder="XXXX-XXXX-XXXX-XXXX" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} onKeyDown={(event) => { if (event.key === "Enter" && code.length >= 16) void submit(); }} className="font-mono tracking-wider" />
        {error && <p role="alert" className="text-sm text-critical-text">{error}</p>}
        <Button loading={busy} disabled={code.replace(/[^A-Z0-9]/g, "").length !== 16} onClick={() => void submit()}>Start support session</Button>
        <Link href="/prototype" className="text-center text-xs text-fg-muted underline">Not signed in? Sign in first</Link>
      </div>
    </div>
  );
}
