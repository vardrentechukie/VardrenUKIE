import type { Metadata } from "next";
import { ButtonLink, Eyebrow, Section } from "@/components/marketing/ui";
import { CtaBand, ModuleGroups, PageHero } from "@/components/marketing/sections";

export const metadata: Metadata = {
  title: "Platform products",
  description: "The connected capabilities of Vardren: Workforce, Operations, Command, People, Connect, Compliance, Client and Insights, plus Theo, the integrated AI assistant in development.",
  alternates: { canonical: "/modules" },
};

export default function ModulesPage() {
  return (
    <>
      <PageHero eyebrow={<Eyebrow>One platform, connected capabilities</Eyebrow>} title="Everything a security operation runs on." lead="Vardren is one product, not a set of separate systems. Start with the capabilities you need and add the rest when you are ready. They share the same people, sites and records, so nothing is typed twice.">
        <div className="mt-10 flex flex-wrap gap-3"><ButtonLink href="/contact" arrow>Request a demo</ButtonLink><ButtonLink href="/platform" variant="secondaryLight">Explore the platform</ButtonLink></div>
      </PageHero>
      <Section><ModuleGroups headingLevel="h2" /></Section>
      <CtaBand />
    </>
  );
}
