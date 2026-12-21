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

export default function ContactPage() {
  return (
    <section aria-labelledby="contact-title" className="mk-wash relative -mt-[76px] overflow-hidden pb-20 pt-[136px] sm:-mt-[80px] sm:pb-28 sm:pt-[168px]">
      <div aria-hidden className="mk-grid pointer-events-none absolute inset-0" />
      <div className="relative mx-auto grid w-full max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div className="mk-rise">
          <Eyebrow>Request a demo</Eyebrow>
          <Heading as="h1" className="mt-6 lg:text-[4.25rem]"><span id="contact-title">Let’s talk about <Highlight>your operation.</Highlight></span></Heading>
          <Lead className="mt-6">Tell us a little about your company and what you’d like to improve. We’ll be in touch to arrange a walkthrough.</Lead>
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
