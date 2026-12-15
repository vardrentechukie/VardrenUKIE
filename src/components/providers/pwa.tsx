"use client";
import * as React from "react";
import { services, dataSource } from "@/services";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type PushState = "unsupported" | "off" | "on" | "blocked";
type InstallState = { canInstall: boolean; installed: boolean; ios: boolean; install: () => Promise<void>; push: PushState; togglePush: () => Promise<string> };
const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const keyBytes = (value: string) => { const pad = "=".repeat((4 - (value.length % 4)) % 4); const raw = atob((value + pad).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(raw, (char) => char.charCodeAt(0)); };

const InstallContext = React.createContext<InstallState>({ canInstall: false, installed: false, ios: false, install: async () => {}, push: "unsupported", togglePush: async () => "" });
export const useInstall = () => React.useContext(InstallContext);

/** Registers the service worker (production only) and exposes the browser's install prompt. */
export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [event, setEvent] = React.useState<InstallEvent | null>(null);
  const [installed, setInstalled] = React.useState(false);
  const [ios, setIos] = React.useState(false);
  const [push, setPush] = React.useState<PushState>("unsupported");

  React.useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser install state after hydration so server and client render the same
    setInstalled(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone);
    const before = (e: Event) => { e.preventDefault(); setEvent(e as InstallEvent); };
    const done = () => { setInstalled(true); setEvent(null); };
    window.addEventListener("beforeinstallprompt", before);
    window.addEventListener("appinstalled", done);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => { /* the app works without it */ });
    }
    if (vapidKey && dataSource === "api" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window) {
      if (Notification.permission === "denied") setPush("blocked");
      else void navigator.serviceWorker.ready.then((registration) => registration.pushManager.getSubscription()).then((subscription) => setPush(subscription ? "on" : "off")).catch(() => setPush("off"));
    }
    return () => { window.removeEventListener("beforeinstallprompt", before); window.removeEventListener("appinstalled", done); };
  }, []);

  const install = React.useCallback(async () => {
    if (!event) return;
    await event.prompt();
    await event.userChoice.catch(() => undefined);
    setEvent(null);
  }, [event]);

  const togglePush = React.useCallback(async () => {
    if (!vapidKey) return "Alerts are not configured.";
    try {
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      if (existing) { await services.push.unsubscribe(existing.endpoint); await existing.unsubscribe(); setPush("off"); return "Alerts are off on this device."; }
      if ((await Notification.requestPermission()) !== "granted") { setPush("blocked"); return "Notifications are blocked. Allow them in your browser settings."; }
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) });
      const json = subscription.toJSON();
      await services.push.subscribe({ endpoint: subscription.endpoint, keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" } });
      setPush("on");
      return "Alerts are on for this device.";
    } catch { return "Alerts could not be changed. Try again."; }
  }, []);

  const value = React.useMemo(() => ({ canInstall: Boolean(event) && !installed, installed, ios, install, push, togglePush }), [event, installed, ios, install, push, togglePush]);
  return <InstallContext.Provider value={value}>{children}</InstallContext.Provider>;
}
