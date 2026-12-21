import { brand } from "@/config/brand";

/**
 * The Vardren identity for a generated PDF: the Vardren wordmark and brand colour around the content. The organisation is named
 * as the issuing business, never as the platform. Record text, reference and status are passed through untouched.
 */
export async function brandPdfOptions(organisation: { organizationName: string }) {
  let logo: Uint8Array | null = null;
  try { const response = await fetch(brand.assets.wordmark, { credentials: "same-origin" }); if (response.ok) logo = new Uint8Array(await response.arrayBuffer()); } catch { /* the PDF is still produced without the logo */ }
  return { organizationName: organisation.organizationName, logoPng: logo ?? undefined, accent: brand.colours.black };
}
