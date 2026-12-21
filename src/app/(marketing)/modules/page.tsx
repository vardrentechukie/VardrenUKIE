import type { Metadata } from "next";
import { ButtonLink, Eyebrow, Section } from "@/components/marketing/ui";
import { PlannedLater } from "@/components/marketing/home-sections";
import { CtaBand, ModuleGroups, PageHero } from "@/components/marketing/sections";

export const metadata: Metadata = {
  title: "Platform products",
  description: "The six Vardren modules: Workforce, People, Operations, Clients & Sites, Communications and Reports. One connected platform for security companies.",
  alternates: { canonical: "/modules" },
};

export default function ModulesPage() {
  return (
    <>
      <PageHero eyebrow={<Eyebrow>Six modules, one platform</Eyebrow>} title="Everything a security operation runs on." lead="Vardren is one product, not a set of separate systems. Start with the modules you need and add the rest when you are ready. They share the same people, sites and records, so nothing is typed twice.">
        <div className="mt-10 flex flex-wrap gap-3"><ButtonLink href="/contact" arrow>Book a demo</ButtonLink><ButtonLink href="/platform" variant="secondaryLight">Explore the platform</ButtonLink></div>
      </PageHero>
      <Section><ModuleGroups headingLevel="h2" /></Section>
      <PlannedLater />
      <CtaBand />
    </>
  );
}
