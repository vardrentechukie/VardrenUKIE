import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { HttpError } from "./auth-session";
import { context } from "./context";
import { suiteAction } from "./suite";
import { isPlatformAdminSession } from "./platform";
import type { SuiteApps } from "@/prototype/suite/client";

/** The active organisation, remembered by the browser. It is only a hint: `context()` checks membership on every request. */
export const ORGANISATION_COOKIE = "vardren_org";

export type CompanyLoad =
  | { status: "ok"; data: SuiteApps; platformAdmin: boolean }
  | { status: "locked" }
  | { status: "redirect"; to: string }
  | { status: "error"; message: string };

/**
 * Loads the signed-in company workspace on the server, once per request, for layouts and pages alike.
 * Authentication, organisation membership, MFA, device lock and role entitlement all come from `context()`; nothing here trusts the browser.
 */
const loader = (area: "/company" | "/officer") => cache(async (): Promise<CompanyLoad> => {
  const [requestHeaders, jar] = await Promise.all([headers(), cookies()]);
  const hint = jar.get(ORGANISATION_COOKIE)?.value;
  const requested = requestHeaders.get("x-vardren-path") ?? area;
  const next = encodeURIComponent(new RegExp(`^${area}(/|\\?|$)`).test(requested) && !requested.includes("//") ? requested : area);
  try {
    const ctx = await context(requestHeaders, hint && /^[0-9a-f-]{36}$/i.test(hint) ? hint : undefined);
    const data = (await suiteAction(ctx, "suite.apps", null)) as SuiteApps;
    return { status: "ok", data, platformAdmin: await isPlatformAdminSession(requestHeaders) };
  } catch (error) {
    if (error instanceof HttpError) {
      const code = (error.details as { code?: string } | undefined)?.code;
      if (error.status === 401) return { status: "redirect", to: `/login?next=${next}&reason=session` };
      if (error.status === 423 || code === "DEVICE_LOCKED") return { status: "locked" };
      if (code === "ORGANIZATION_REQUIRED" || code === "NO_ORGANIZATION" || code === "MFA_ENROLLMENT_REQUIRED" || code === "PASSWORD_CHANGE_REQUIRED" || code === "TEMP_PASSWORD_EXPIRED") return { status: "redirect", to: `/login?next=${next}` };
      return { status: "error", message: error.message };
    }
    console.error("Vardren company workspace failed to load", error instanceof Error ? error.message : "Unknown server error");
    return { status: "error", message: "The workspace could not be loaded. Please try again." };
  }
});

/** The company workspace on a desktop. */
export const loadCompany = loader("/company");
/** The officer application: the same session, organisation and device checks, with return links under /officer. */
export const loadOfficer = loader("/officer");
