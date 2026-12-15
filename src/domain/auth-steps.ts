/**
 * Step definitions and validation for the multistep sign-in and organisation signup screens.
 * Pure functions so the same rules are tested and used by the UI. The server still validates everything again.
 */

export const signInSteps = ["email", "password"] as const;
export type SignInStep = (typeof signInSteps)[number];

export const signupSteps = ["you", "password", "organisation", "site", "review"] as const;
export type SignupStep = (typeof signupSteps)[number];
export const signupStepLabels: Record<SignupStep, string> = { you: "About you", password: "Password", organisation: "Organisation", site: "First site", review: "Review" };

export type SignupDraft = { fullName: string; email: string; password: string; passwordAgain: string; organizationName: string; organizationCode: string; siteName: string; siteCode: string };
export type SignupField = keyof SignupDraft;
export type StepErrors = Partial<Record<SignupField, string>>;

export const emailProblem = (email: string): string | null => {
  const value = email.trim();
  return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 254 ? "Enter a valid work email address." : null;
};

/** The password rules the server enforces (12–128 characters), shown as a checklist while typing. */
export function passwordChecks(password: string, again?: string) {
  return [
    { id: "length", label: "At least 12 characters", ok: password.length >= 12 },
    { id: "max", label: "No more than 128 characters", ok: password.length <= 128 },
    ...(again === undefined ? [] : [{ id: "match", label: "Both passwords match", ok: password.length > 0 && password === again }]),
  ];
}

/** Lower-case letters, numbers and single hyphens, as the organisation code must be. */
export function slugify(value: string): string {
  return value.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/g, "");
}

/** A short site code from a site name: initials for several words, the first letters for one word. */
export function suggestSiteCode(name: string): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  const code = words.length === 1 ? words[0].slice(0, 4) : words.map((word) => word[0]).join("").slice(0, 6);
  return code.length >= 2 ? code : words[0].slice(0, 3);
}

/** Problems with the fields that belong to one signup step. An empty object means the step can continue. */
export function validateSignupStep(step: SignupStep, draft: SignupDraft): StepErrors {
  const errors: StepErrors = {};
  if (step === "you" || step === "review") {
    if (!draft.fullName.trim()) errors.fullName = "Enter your name.";
    else if (draft.fullName.trim().length > 120) errors.fullName = "Use no more than 120 characters.";
    const email = emailProblem(draft.email);
    if (email) errors.email = email;
  }
  if (step === "password" || step === "review") {
    if (draft.password.length < 12) errors.password = "Use at least 12 characters.";
    else if (draft.password.length > 128) errors.password = "Use no more than 128 characters.";
    else if (draft.password !== draft.passwordAgain) errors.passwordAgain = "The passwords do not match.";
  }
  if (step === "organisation" || step === "review") {
    const name = draft.organizationName.trim(), code = draft.organizationCode.trim();
    if (name.length < 2 || name.length > 120) errors.organizationName = "Enter an organisation name of 2–120 characters.";
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(code) || code.length > 120) errors.organizationCode = "Use letters, numbers and single hyphens, for example northgate-security.";
  }
  if (step === "site" || step === "review") {
    const name = draft.siteName.trim();
    if (name.length < 2 || name.length > 200) errors.siteName = "Enter a site name of 2–200 characters.";
    if (!/^[A-Z0-9-]{2,12}$/.test(draft.siteCode.trim())) errors.siteCode = "Use 2–12 letters, numbers or hyphens, for example HQ.";
  }
  return errors;
}

/** The first step, in order, that still has a problem: where the review screen sends the person back to. */
export function firstInvalidStep(draft: SignupDraft): SignupStep | null {
  for (const step of signupSteps) if (step !== "review" && Object.keys(validateSignupStep(step, draft)).length) return step;
  return null;
}
