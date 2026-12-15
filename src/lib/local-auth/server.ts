import "server-only";
import { createLocalAuth } from "./core";
import { checkAuthEnv } from "./diagnose";

const cache = globalThis as typeof globalThis & { vardrenLocalAuth?: ReturnType<typeof createLocalAuth> };
export function getLocalAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  const url = process.env.BETTER_AUTH_URL;
  const databaseUrl = process.env.DATABASE_URL;
  const found = checkAuthEnv(process.env);
  const problem = found && !found.warning ? found : null;
  if (problem || !secret || !url || !databaseUrl) throw Object.assign(new Error(problem ? `${problem.reason} ${problem.fix}` : "Authentication is not configured: set BETTER_AUTH_SECRET, BETTER_AUTH_URL and DATABASE_URL."), { diagnosis: problem ?? undefined });
  cache.vardrenLocalAuth ??= createLocalAuth(databaseUrl, secret, url).catch((error) => {
    cache.vardrenLocalAuth = undefined;
    throw error;
  });
  return cache.vardrenLocalAuth;
}
