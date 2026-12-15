import "server-only";

/**
 * Transactional email through Resend's HTTP API. Optional: with no RESEND_API_KEY and EMAIL_FROM configured,
 * nothing is sent and callers fall back to showing a private link that staff share themselves.
 * Emails never carry record content. They carry a private link that expires and a short explanation.
 */
export const emailConfigured = () => !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;

const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));

export function appOrigin(): string | null {
  const raw = process.env.BETTER_AUTH_URL;
  try { return raw ? new URL(raw).origin : null; } catch { return null; }
}

/** Sends one email with a single call-to-action link. Returns false (never throws) when it could not be sent. */
export async function sendLinkEmail(input: { to: string; subject: string; intro: string; action: string; url: string; footer: string; organizationName: string }): Promise<boolean> {
  if (!emailConfigured()) return false;
  const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;color:#1f2937;line-height:1.5;max-width:560px;margin:0 auto;padding:24px">
<p style="font-size:13px;color:#6b7280;margin:0 0 16px">${escape(input.organizationName)}</p>
<p>${escape(input.intro)}</p>
<p style="margin:28px 0"><a href="${escape(input.url)}" style="background:#1d4ed8;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;display:inline-block">${escape(input.action)}</a></p>
<p style="font-size:13px;color:#6b7280">If the button does not work, copy this link into your browser:<br><span style="word-break:break-all">${escape(input.url)}</span></p>
<p style="font-size:13px;color:#6b7280">${escape(input.footer)}</p></body></html>`;
  const text = `${input.organizationName}\n\n${input.intro}\n\n${input.action}: ${input.url}\n\n${input.footer}`;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [input.to], subject: input.subject, html, text, ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) { console.error("Email delivery failed", response.status); return false; }
    return true;
  } catch (error) { console.error("Email delivery failed", error instanceof Error ? error.message : "Unknown error"); return false; }
}
