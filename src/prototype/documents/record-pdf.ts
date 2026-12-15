"use client";
import { brandPdfOptions } from "./brand-pdf";

/** The text body of a record export: labelled lines, blank values left out. */
export function recordText(sections: { heading: string; rows: [string, unknown][] }[]): string {
  return sections.map((section) => {
    const rows = section.rows.filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== "").map(([label, value]) => `${label}: ${String(value)}`);
    return rows.length ? `${section.heading.toUpperCase()}\n${rows.join("\n")}` : "";
  }).filter(Boolean).join("\n\n");
}

/**
 * Builds a branded PDF of a record in the browser and downloads it. The PDF carries the organisation's logo, a confidential
 * footer and page numbers, and states who exported it and when. Callers record the export in the audit trail.
 */
export async function downloadRecordPdf(input: { title: string; reference: string; status: string; exportedBy: string; content: string; organizationName: string; logoUrl?: string; accent?: string }) {
  const [{ createDocumentPdf }, font] = await Promise.all([import("./pdf"), fetch("/fonts/vardren-poppins.woff")]);
  if (!font.ok) throw new Error("The document font could not be loaded.");
  const at = new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
  const bytes = await createDocumentPdf({
    title: input.title, reference: input.reference, status: input.status, updatedAt: at, updatedBy: input.exportedBy,
    content: `${input.content}\n\nExported ${at} by ${input.exportedBy}. This copy is controlled: do not alter or forward it without authority.`,
    ...(await brandPdfOptions({ logoUrl: input.logoUrl || "/brand/vardren-wordmark.png", accent: input.accent, organizationName: input.organizationName })),
  }, new Uint8Array(await font.arrayBuffer()));
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url; link.download = `${input.reference.replace(/[^a-z0-9-]/gi, "-")}.pdf`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
