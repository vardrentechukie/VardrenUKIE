import "server-only";
import { normaliseProfile, type OnboardingProfile } from "@/domain/onboarding";
import { dbOf } from "./chat";
import type { Context } from "./context";

/** The company's saved profile, or the defaults when it has none yet (or before the onboarding migration is applied). */
export async function readCompanyProfile(ctx: Context): Promise<OnboardingProfile> {
  const { data, error } = await dbOf(ctx).from("organization_profiles").select("profile").eq("organization_id", ctx.organization.id).maybeSingle();
  if (error || !data) return normaliseProfile({});
  return normaliseProfile(data.profile);
}

/** Working-time limits set during onboarding; the legal defaults when nothing is saved. */
export async function workingTimeRules(ctx: Context) {
  const { operations } = await readCompanyProfile(ctx);
  return { minRestHours: operations.minRestHours, weeklyHoursLimit: operations.weeklyHoursLimit, maxShiftHours: operations.maxShiftHours };
}
