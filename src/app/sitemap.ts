import type { MetadataRoute } from "next";
import { modules } from "@/components/marketing/modules";
import { solutions } from "@/components/marketing/solutions";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const pages = ["", "/modules", "/platform", "/our-story", "/solutions", "/resources", "/pricing", "/security", "/contact"].map((path) => ({ url: base + path, changeFrequency: "monthly" as const, priority: path === "" ? 1 : 0.8 }));
  const modulePages = modules.map((m) => ({ url: `${base}/modules/${m.slug}`, changeFrequency: "monthly" as const, priority: 0.7 }));
  const solutionPages = solutions.map((s) => ({ url: `${base}/solutions/${s.slug}`, changeFrequency: "monthly" as const, priority: 0.7 }));
  return [...pages, ...modulePages, ...solutionPages];
}
