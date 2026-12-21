"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { groupMeta, modules, type ModuleGroup } from "@/components/marketing/modules";
import { cn } from "@/lib/utils";

/** Pick modules and carry the choice into the demo form. */
export function ModulePicker() {
  const [selected, setSelected] = React.useState<string[]>([]);
  const toggle = (slug: string) => setSelected((s) => (s.includes(slug) ? s.filter((x) => x !== slug) : [...s, slug]));
  const groups = Object.keys(groupMeta) as ModuleGroup[];
  const href = selected.length ? `/contact?modules=${selected.join(",")}` : "/contact";

  return (
    <div className="mk-glass rounded-[32px] p-4 sm:p-6">
      <div className="grid gap-6 lg:grid-cols-3">
        {groups.map((group) => (
          <fieldset key={group} className="min-w-0">
            <legend className="px-2 font-medium text-(--mk-ink)">{groupMeta[group].title}</legend>
            <div className="mt-3 grid grid-cols-1 gap-2">
              {modules.filter((m) => m.group === group).map((m) => {
                const on = selected.includes(m.slug);
                return (
                  <label key={m.slug} className={cn("flex cursor-pointer items-center gap-3 rounded-[20px] border p-3.5 transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-(--mk-signal)/20", on ? "border-(--mk-ink) bg-(--mk-ink) text-white" : "border-transparent bg-white/80 text-(--mk-ink) hover:bg-white")}>
                    <input type="checkbox" checked={on} onChange={() => toggle(m.slug)} className="sr-only" />
                    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", on ? "bg-white text-(--mk-ink)" : "bg-(--mk-canvas)")}>{on ? <Check className="size-4" aria-hidden /> : <m.icon className="size-4" aria-hidden />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium">{m.name}</span>
                      <span className={cn("block text-[13px] leading-snug", on ? "text-white/65" : "text-(--mk-subtle)")}>{m.summary}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
      <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-[24px] bg-(--mk-ink) p-5 text-white sm:flex-row sm:items-center sm:p-6">
        <p aria-live="polite" className="font-brand text-xl font-semibold tracking-tight">
          {selected.length === 0 ? "Choose the products you need." : `${selected.length} product${selected.length === 1 ? "" : "s"} selected.`}
          <span className="mt-1 block font-sans text-sm font-normal text-white/60">{selected.length === 0 ? "Or just ask us for a quote for the full platform." : "We’ll send a quote for these, and you can change them at any time."}</span>
        </p>
        <Link href={href} className="group inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-medium text-(--mk-ink) hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
          Get a quote<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
