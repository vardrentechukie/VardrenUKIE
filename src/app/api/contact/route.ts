import { trustedOrigins } from "@/lib/local-auth/origins";
import { z } from "zod";
import { createHash } from "node:crypto";
import { getLocalAuth } from "@/lib/local-auth/server";
import { clientIpForRateLimit } from "@/lib/local-auth/client-ip";
import { countAttempt } from "@/server/rate-limit";
import { readLimitedBody } from "@/server/http";
import { HttpError } from "@/server/auth-session";
import { sendTemplate } from "@/server/email";
import { modules } from "@/components/marketing/modules";
import { contactReasons, isMissingColumn, looksLikeSpam, notifyRecipients, storedMessage } from "@/server/contact-request";

const moduleSlugs = modules.map((m) => m.slug) as [string, ...string[]];
const countries = { GB: "United Kingdom", IE: "Ireland", both: "United Kingdom and Ireland" } as const;

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().max(254),
  company: z.string().trim().min(2).max(160),
  role: z.string().trim().max(120).optional(),
  size: z.enum(["1-25", "26-100", "101-500", "500+"]).optional(),
  country: z.enum(["GB", "IE", "both"]).optional(),
  interests: z.array(z.enum(moduleSlugs)).max(moduleSlugs.length).optional(),
  message: z.string().trim().max(2000).optional(),
  reason: z.enum(contactReasons).optional(),
  website: z.string().max(200).optional(), // honeypot: real people leave this empty
});

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const origin = request.headers.get("origin");
    const allowed = process.env.BETTER_AUTH_URL ? trustedOrigins(process.env.BETTER_AUTH_URL, process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "") : [new URL(request.url).origin];
    if (!origin || !allowed.includes(origin)) throw new HttpError(403, "This request must come from the Vardren website.");
    const body = schema.parse(JSON.parse(new TextDecoder().decode(await readLimitedBody(request, 20_000))));
    if (body.website || looksLikeSpam(body.message)) return Response.json({ ok: true }, { headers }); // silently drop bots
    const { database } = await getLocalAuth();
    const client = createHash("sha256").update(clientIpForRateLimit(request.headers)).digest("hex").slice(0, 32);
    if (await countAttempt(database, "contact:" + client, 3600_000) > 5) throw new HttpError(429, "Too many requests. Please try again later.");
    if (await countAttempt(database, "contact:global", 3600_000) > 200) throw new HttpError(429, "We are receiving a lot of requests. Please try again later.");
    const country = body.country ? countries[body.country] : null;
    const interests = body.interests?.length ? [...new Set(body.interests)].map((slug) => modules.find((m) => m.slug === slug)!.name).join(", ") : null;
    const message = storedMessage(body.reason, body.message);
    const row = [body.name, body.email.toLowerCase(), body.company, body.role || null, body.size ?? null];
    try {
      await database.run("INSERT INTO vardren_demo_requests(name,email,company,role,company_size,country,interests,message) VALUES(?,?,?,?,?,?,?,?)", [...row, country, interests, message]);
    } catch (error) {
      // The hosted table was created before the country and interests columns existed. Keep the request, and put those details in the message.
      if (!isMissingColumn(error)) throw error;
      console.error("[contact] vardren_demo_requests is missing the country and interests columns; saving them in the message. Apply migration 20261221020000_demo_request_columns.sql.");
      const extra = [country ? `Operates in: ${country}.` : "", interests ? `Interested in: ${interests}.` : ""].filter(Boolean).join(" ");
      await database.run("INSERT INTO vardren_demo_requests(name,email,company,role,company_size,message) VALUES(?,?,?,?,?,?)", [...row, [message, extra].filter(Boolean).join(" ") || null]);
    }
    // The request is saved at this point. Email is reported honestly: the visitor is only told a confirmation was sent if one was.
    const team = notifyRecipients();
    const [confirmation, ...notices] = await Promise.all([
      sendTemplate(body.email, "demoRequestReceived", { name: body.name, company: body.company }, { organizationName: "Vardren", platform: true }),
      ...team.map((to) => sendTemplate(to, "demoRequestInternal", { name: body.name, email: body.email, company: body.company, role: body.role, size: body.size, country, interests, message: message ?? undefined }, { organizationName: "Vardren", platform: true })),
    ]);
    if (!notices.some(Boolean)) console.error(`[contact] request saved but nobody was emailed (${team.length ? "sending failed" : "no recipient configured"}). Set RESEND_API_KEY, EMAIL_FROM and DEMO_NOTIFY_EMAILS, then read new rows in vardren_demo_requests.`);
    return Response.json({ ok: true, confirmed: confirmation }, { headers });
  } catch (error) {
    if (!(error instanceof HttpError) && !(error instanceof z.ZodError) && !(error instanceof SyntaxError)) console.error("[contact] could not save the request:", error instanceof Error ? error.message : "unknown error");
    const status = error instanceof HttpError ? error.status : error instanceof z.ZodError || error instanceof SyntaxError ? 400 : 500;
    const message = error instanceof HttpError ? error.message : status === 400 ? "Please check the form and try again." : "We could not send your request. Please try again.";
    return Response.json({ error: message }, { status, headers });
  }
}
