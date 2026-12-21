/**
 * Vardren is a managed business-to-business service: nobody registers themselves or creates a company.
 * Accounts exist only because a company administrator invited someone (or HR created their sign-in), and companies exist
 * only because a Vardren platform administrator created them.
 *
 * Better Auth would otherwise expose public sign-up endpoints. This module is the single definition of which request paths are
 * public registration, so the HTTP route and the Better Auth hook refuse the same things. Pure, so it is tested directly.
 */

/** Better Auth paths that create an account. Matching is case-insensitive and ignores a trailing slash. */
const registrationPaths = [/^\/sign-up(\/|$)/];

const normalise = (path: string) => `/${path.trim().toLowerCase().replace(/^\/+/, "").replace(/\/+$/, "")}`;

/** The path relative to the Better Auth mount, e.g. /api/auth/sign-up/email gives /sign-up/email. */
export const authPathOf = (pathname: string) => normalise(pathname.replace(/^\/api\/auth(?=\/|$)/i, ""));

export const isRegistrationPath = (path: string) => registrationPaths.some((pattern) => pattern.test(normalise(path)));

/**
 * Whether Better Auth must refuse this call. `viaHttp` is true for a real request arriving over HTTP and false for a call
 * made by Vardren's own server code (the invitation activation step, after it has checked the invitation).
 */
export const registrationRefused = (path: string, viaHttp: boolean) => viaHttp && isRegistrationPath(path);

export const registrationClosedMessage = "Vardren accounts are provided by your organisation. Contact your administrator if you require access.";
