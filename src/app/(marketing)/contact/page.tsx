import type { Metadata } from "next";
import { CalendarCheck2, MessagesSquare, ShieldCheck } from "lucide-react";
import { Eyebrow, Heading, Highlight, Lead } from "@/components/marketing/ui";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = {
  title: "Request a demo",
  description: "Tell us about your security operation and we’ll show you how Vardren would work for your officers, supervisors, control room and clients.",
  alternates: { canonical: "/contact" },
};

const promises = [
  { icon: CalendarCheck2, title: "Built around your operation", body: "A walkthrough using your kind of sites, roles and shifts." },
  { icon: ShieldCheck, title: "Your questions answered", body: "Security, data protection and how your records are kept." },
  { icon: MessagesSquare, title: "No pressure", body: "No obligation, and no sales pressure." },
];

const reasons = {
  demo: { eyebrow: "Request a demo", lead: "Tell us a little about your company and what you’d like to improve. We’ll be in touch to arrange a walkthrough." },
  sales: { eyebrow: "Contact sales", lead: "Tell us about your operation and what you need. Our team will reply about plans, modules and how your company would be set up on Vardren." },
  support: { eyebrow: "Contact support", lead: "Already a Vardren customer? Your company administrator is your first contact. If you cannot reach them, tell us who you are and what you need and we will reply." },
} as const;

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ reason?: string | string[] }> }) {
  const { reason } = await searchParams;
  const view = reasons[(typeof reason === "string" && reason in reasons ? reason : "demo") as keyof typeof reasons];
  return (
    <section aria-labelledby="contact-title" className="mk-wash relative -mt-[76px] overflow-hidden pb-20 pt-[136px] sm:-mt-[80px] sm:pb-28 sm:pt-[168px]">
      <div aria-hidden className="mk-grid pointer-events-none absolute inset-0" />
      <div className="relative mx-auto grid w-full max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div className="mk-rise">
          <Eyebrow>{view.eyebrow}</Eyebrow>
          <Heading as="h1" className="mt-6 lg:text-[4.25rem]"><span id="contact-title">Let’s talk about <Highlight>your operation.</Highlight></span></Heading>
          <Lead className="mt-6">{view.lead}</Lead>
          <ul className="mt-10 grid gap-3">
            {promises.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4 rounded-[22px] bg-white/60 p-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-(--mk-ink) text-white"><Icon className="size-5" aria-hidden /></span>
                <span><span className="block font-medium text-(--mk-ink)">{title}</span><span className="mt-0.5 block text-[15px] leading-snug">{body}</span></span>
              </li>
            ))}
          </ul>
        </div>
        <div className="mk-rise" style={{ animationDelay: "120ms" }}><ContactForm /></div>
      </div>
    </section>
  );
}
