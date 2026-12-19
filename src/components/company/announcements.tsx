"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/banner";
import { suite } from "@/prototype/suite/client";

type Notice = { id: string; title: string; body: string; severity: "info" | "warning" | "critical"; canDismiss: boolean };

/** Notices from Vardren (planned maintenance, security notices). Failing to load them never gets in the way of work. */
export function AnnouncementBanners() {
  const [notices, setNotices] = React.useState<Notice[]>([]);
  React.useEffect(() => {
    let live = true;
    const load = () => suite<Notice[]>("announcements.list").then((rows) => { if (live) setNotices(rows); }).catch(() => undefined);
    void load();
    const timer = setInterval(load, 5 * 60_000);
    return () => { live = false; clearInterval(timer); };
  }, []);
  if (!notices.length) return null;
  const dismiss = (id: string) => { setNotices((current) => current.filter((item) => item.id !== id)); void suite("announcements.dismiss", { id }).catch(() => undefined); };
  return <div className="grid gap-2 border-b border-border p-2" aria-label="Notices from Vardren">
    {notices.map((item) => <Banner key={item.id} tone={item.severity} title={item.title} action={item.canDismiss ? <Button size="sm" variant="ghost" onClick={() => dismiss(item.id)}>Dismiss</Button> : undefined}>
      <span className="whitespace-pre-line">{item.body}</span></Banner>)}
  </div>;
}
