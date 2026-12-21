import "server-only";

/** Where demo and sales requests are emailed: DEMO_NOTIFY_EMAILS, else PLATFORM_ADMIN_EMAILS. At most five valid addresses. */
export function notifyRecipients(env: Record<string, string | undefined> = process.env): string[] {
  return (env.DEMO_NOTIFY_EMAILS || env.PLATFORM_ADMIN_EMAILS || "").split(",").map((v) => v.trim()).filter((v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)).slice(0, 5);
}

export const contactReasons = ["demo", "sales", "support"] as const;
export type ContactReason = (typeof contactReasons)[number];
const reasonLabel: Record<ContactReason, string> = { demo: "Demo request", sales: "Sales enquiry", support: "Support enquiry" };

/** A cheap spam screen for free text: several links in a short message is almost never a real enquiry. */
export function looksLikeSpam(message: string | undefined): boolean {
  return !!message && (message.match(/https?:\/\//gi)?.length ?? 0) >= 3;
}

/** The message as stored. The reason is kept in the text so no new column is needed. */
export function storedMessage(reason: ContactReason | undefined, message: string | undefined): string | null {
  const text = [reason ? `[${reasonLabel[reason]}]` : "", message ?? ""].filter(Boolean).join(" ");
  return text || null;
}

/** An undefined-column error, which happens when the hosted table predates the country and interests columns. */
export const isMissingColumn = (error: unknown) => (error as { code?: string } | null)?.code === "42703";
