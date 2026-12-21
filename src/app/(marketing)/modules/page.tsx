import type { Metadata } from "next";
import { ButtonLink, Eyebrow, Section } from "@/components/marketing/ui";
import { CtaBand, ModuleGroups, PageHero } from "@/components/marketing/sections";

export const metadata: Metadata = {
  title: "Modules",
  description: "The ten Vardren modules: control room, incidents and records, intelligence, communications, workforce, payroll, people, clients and sites, library and assets, and reports.",
  alternates: { canonical: "/modules" },
};

export default function ModulesPage() {
  return (
    <>
      <PageHero eyebrow={<Eyebrow>Ten modules, one platform</Eyebrow>} title="Everything a security operation runs on." lead="Start with the modules you need and add the rest when you are ready. They all share the same people, sites and records, so nothing is typed twice.">
        <div className="mt-10 flex flex-wrap gap-3"><ButtonLink href="/contact" arrow>Request a demo</ButtonLink><ButtonLink href="/pricing" variant="secondaryLight">How pricing works</ButtonLink></div>
      </PageHero>
      <Section><ModuleGroups headingLevel="h2" /></Section>
      <CtaBand />
    </>
  );
}
