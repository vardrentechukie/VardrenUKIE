import { services } from "@/services";
import type { LaunchItem } from "@/domain/onboarding";
import type { OnboardingApi } from "./onboarding";

/** The live onboarding service. Invitations go through the normal administration action, so the PIN confirmation applies. */
export const onboardingApi: OnboardingApi = {
  get: () => services.admin.action("onboarding.get"),
  save: (input) => services.admin.action("onboarding.save", input),
  complete: (input) => services.admin.action("onboarding.complete", input),
  invite: (input) => services.admin.action("admin.invite", input),
};

export type LaunchChecklist = { items: LaunchItem[]; progress: number; step: string; started: boolean };
export const loadLaunchChecklist = () => services.admin.action<LaunchChecklist>("onboarding.checklist");
