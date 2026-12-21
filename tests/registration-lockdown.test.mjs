import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { authPathOf, isRegistrationPath, registrationRefused } from "../src/lib/local-auth/registration.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("every public sign-up path is recognised, whatever its spelling", () => {
  for (const path of ["/sign-up/email", "/sign-up", "/sign-up/", "/Sign-Up/Email", "//sign-up/email", "sign-up/email/", "/sign-up/anything/else"]) assert.equal(isRegistrationPath(path), true, path);
  for (const path of ["/api/auth/sign-up/email", "/API/AUTH/sign-up/email/", "/api/auth/sign-up"]) assert.equal(isRegistrationPath(authPathOf(path)), true, path);
});

test("sign-in, two-factor and password paths are not treated as registration", () => {
  for (const path of ["/sign-in/email", "/two-factor/verify-totp", "/get-session", "/change-password", "/reset-password", "/sign-out", "/signup-help", "/sign-upgrade"]) assert.equal(isRegistrationPath(path), false, path);
});

test("a request over HTTP can never register; Vardren's own server call after an invitation can", () => {
  assert.equal(registrationRefused("/sign-up/email", true), true);
  assert.equal(registrationRefused("/sign-up/email", false), false);
  assert.equal(registrationRefused("/sign-in/email", true), false);
});

test("the HTTP route refuses sign-up before authentication starts", () => {
  const route = read("src/app/api/auth/[...all]/route.ts");
  assert.match(route, /isRegistrationPath\(authPathOf\(/);
  assert.ok(route.indexOf("isRegistrationPath") < route.indexOf("getLocalAuth()"), "the guard must run before getLocalAuth()");
  assert.match(route, /status: 403/);
});

test("Better Auth itself also refuses sign-up for any request that arrived over HTTP", () => {
  const core = read("src/lib/local-auth/core.ts");
  assert.match(core, /registrationRefused\(ctx\.path, Boolean\(ctx\.request\)\)/);
});

test("the workspace API no longer creates organisations for the person asking", () => {
  const workspace = read("src/server/workspace.ts");
  const branch = workspace.slice(workspace.indexOf('action === "session.createOrganization"'), workspace.indexOf('action === "session.bootstrap"'));
  assert.match(branch, /throw new HttpError\(403/);
  assert.doesNotMatch(branch, /\.insert\(|organizations/);
  assert.doesNotMatch(workspace, /from\("organizations"\)\.insert/);
});

test("no organisation is created from code a company user can reach", () => {
  const found = [];
  const walk = (dir) => { for (const name of readdirSync(dir)) { const full = join(dir, name); if (statSync(full).isDirectory()) walk(full); else if (/\.(ts|tsx)$/.test(name) && /from\("organizations"\)\s*\.insert|from\('organizations'\)\s*\.insert/.test(readFileSync(full, "utf8"))) found.push(full); } };
  walk(new URL("../src", import.meta.url).pathname);
  assert.deepEqual(found, [], "application code never inserts a company directly");
  // The one way a company is created is the platform console's database function, behind the platform administrator gate.
  const platform = readFileSync(new URL("../src/server/platform.ts", import.meta.url), "utf8");
  assert.equal((platform.match(/platform_create_company/g) ?? []).length, 1);
  assert.match(readFileSync(new URL("../supabase/migrations/20261221010000_company_accounts.sql", import.meta.url), "utf8"), /revoke all on function public\.platform_create_company[^;]*from public, anon, authenticated/);
});

test("no browser code can call sign-up or create an organisation", () => {
  const files = ["src/prototype/auth.tsx", "src/app/invite/page.tsx", "src/services/api/index.ts", "src/services/contracts.ts"];
  for (const file of files) assert.doesNotMatch(read(file), /\bsignUp\b|createOrganization/, file);
});

test("the sign-in page carries the managed-access message and the three calls to action", () => {
  const shell = read("src/prototype/auth-shell.tsx");
  assert.match(shell, /Vardren accounts are provided by your organisation\. Contact your administrator if you require access\./);
  for (const label of ["Request a demo", "Contact sales", "Contact support"]) assert.match(shell, new RegExp(label));
  assert.doesNotMatch(shell + read("src/prototype/auth.tsx"), /Create organisation|Create account|Set up your organisation|New to Vardren/i);
});

test("the public website offers no registration or trial", () => {
  const found = [];
  const walk = (dir) => { for (const name of readdirSync(dir)) { const full = join(dir, name); if (statSync(full).isDirectory()) walk(full); else if (/\.(ts|tsx)$/.test(name)) { const text = readFileSync(full, "utf8"); if (/create an account|sign up|free trial|start (your )?trial|get started free/i.test(text)) found.push(full); } } };
  walk(new URL("../src/app/(marketing)", import.meta.url).pathname); walk(new URL("../src/components/marketing", import.meta.url).pathname);
  assert.deepEqual(found, []);
});

test("invitation activation is the only server path that creates an account", () => {
  const route = read("src/app/api/invitations/route.ts");
  assert.match(route, /signUpEmail/);
  // The invitation is checked (unexpired, unused, not revoked) before the account is created.
  assert.ok(route.indexOf("invite.accepted_at||invite.revoked_at") < route.indexOf("signUpEmail"));
  assert.match(route, /ACCOUNT_EXISTS/);
  assert.match(route, /countAttempt\(local,"invite-activate:"/);
});
