"use client";
import * as React from "react";
import { Check, CheckCircle2, Loader2 } from "lucide-react";
import { currentModuleSlug, modules } from "@/components/marketing/modules";
import { cn } from "@/lib/utils";

const field = "mt-2 block min-h-12 w-full rounded-2xl border border-(--mk-line) bg-white px-4 text-[15px] text-(--mk-ink) placeholder:text-(--mk-subtle) transition-shadow focus-visible:border-(--mk-signal) focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-(--mk-signal)/15";
const label = "text-sm font-medium text-(--mk-ink)";
const known = new Set(modules.map((m) => m.slug));

const noop = () => () => {};
/** Modules named in the address (?module=slug or ?modules=a,b), so a module page can pre-select itself. */
function useQueryModules() {
  const search = React.useSyncExternalStore(noop, () => window.location.search, () => "");
  return React.useMemo(() => {
    const params = new URLSearchParams(search);
    const raw = [params.get("module"), ...(params.get("modules") ?? "").split(",")].filter(Boolean) as string[];
    return [...new Set(raw.map((slug) => currentModuleSlug(slug)).filter((slug): slug is string => !!slug && known.has(slug)))];
  }, [search]);
}

export function ContactForm() {
  const [state, setState] = React.useState<"idle" | "sending" | "sent">("idle");
  const [confirmed, setConfirmed] = React.useState(false);
  const [error, setError] = React.useState("");
  const fromQuery = useQueryModules();
  const [picked, setPicked] = React.useState<string[] | null>(null);
  const selected = picked ?? fromQuery;

  function toggle(slug: string) {
    setPicked(selected.includes(slug) ? selected.filter((s) => s !== slug) : [...selected, slug]);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("sending");
    setError("");
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    delete data.interest;
    const reason = new URLSearchParams(window.location.search).get("reason");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, size: data.size || undefined, country: data.country || undefined, interests: selected, reason: reason === "demo" || reason === "sales" || reason === "support" ? reason : undefined }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? "We could not send your request. Please try again.");
      setConfirmed(body.confirmed === true);
      setState("sent");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "We could not send your request. Please try again.");
      setState("idle");
    }
  }

  if (state === "sent") {
    return (
      <div role="status" className="mk-glass rounded-[32px] p-10 text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-(--mk-ink) text-white"><CheckCircle2 className="size-6" aria-hidden /></span>
        <h2 className="mt-6 font-brand text-3xl font-semibold tracking-tight text-(--mk-ink)">Thank you</h2>
        <p className="mx-auto mt-3 max-w-sm text-lg leading-relaxed">We have your request and will be in touch to arrange your demo.{confirmed ? " A confirmation is on its way to your inbox." : ""}</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mk-glass relative grid gap-6 rounded-[32px] p-6 sm:p-9" aria-describedby={error ? "contact-error" : undefined}>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className={label}>Your name<input name="name" required minLength={2} maxLength={120} autoComplete="name" className={field} /></label>
        <label className={label}>Work email<input name="email" type="email" required maxLength={254} autoComplete="email" className={field} /></label>
        <label className={label}>Company<input name="company" required minLength={2} maxLength={160} autoComplete="organization" className={field} /></label>
        <label className={label}>Your role <span className="font-normal text-(--mk-subtle)">(optional)</span><input name="role" maxLength={120} autoComplete="organization-title" className={field} /></label>
        <label className={label}>Number of officers
          <select name="size" defaultValue="" className={field}>
            <option value="">Choose one</option>
            <option value="1-25">1 to 25</option>
            <option value="26-100">26 to 100</option>
            <option value="101-500">101 to 500</option>
            <option value="500+">More than 500</option>
          </select>
        </label>
        <label className={label}>Where you operate
          <select name="country" defaultValue="" className={field}>
            <option value="">Choose one</option>
            <option value="GB">United Kingdom</option>
            <option value="IE">Ireland</option>
            <option value="both">Both</option>
          </select>
        </label>
      </div>

      <fieldset>
        <legend className={label}>Products you are interested in <span className="font-normal text-(--mk-subtle)">(optional)</span></legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {modules.map((m) => {
            const on = selected.includes(m.slug);
            return (
              <label key={m.slug} className={cn("inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-(--mk-signal)/20", on ? "border-(--mk-ink) bg-(--mk-ink) text-white" : "border-(--mk-line) bg-white text-(--mk-ink-soft) hover:border-(--mk-ink)/30")}>
                <input type="checkbox" name="interest" value={m.slug} checked={on} onChange={() => toggle(m.slug)} className="sr-only" />
                {on ? <Check className="size-3.5" aria-hidden /> : <m.icon className="size-3.5" aria-hidden />}
                {m.name}
              </label>
            );
          })}
        </div>
      </fieldset>

      <label className={label}>What would you like to improve? <span className="font-normal text-(--mk-subtle)">(optional)</span>
        <textarea name="message" rows={4} maxLength={2000} className={cn(field, "py-3")} />
      </label>
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      {error && <p id="contact-error" role="alert" className="rounded-2xl bg-(--red-50) px-4 py-3 text-sm font-medium text-(--red-700)">{error}</p>}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-relaxed text-(--mk-subtle) sm:max-w-xs">We only use these details to respond to your request.</p>
        <button type="submit" disabled={state === "sending"} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-(--mk-ink) px-7 text-[15px] font-medium text-white shadow-[0_12px_30px_-12px_rgba(25,25,29,0.6)] transition-colors hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--mk-signal) disabled:opacity-60">
          {state === "sending" && <Loader2 className="size-4 animate-spin" aria-hidden />}{state === "sending" ? "Sending…" : "Request my demo"}
        </button>
      </div>
    </form>
  );
}
