import test from "node:test";
import assert from "node:assert/strict";
import { isPlatformAdmin, signupReservedForPlatform } from "../src/lib/local-auth/platform-admins.ts";

const id = "6f1c2c1e-0000-4000-8000-000000000001";

test("account IDs, when set, are the only way into the platform console", () => {
  const env = { PLATFORM_ADMIN_USER_IDS: id, PLATFORM_ADMIN_EMAILS: "owner@example.invalid" };
  assert.equal(isPlatformAdmin({ id, email: "someone@example.invalid" }, env), true);
  assert.equal(isPlatformAdmin({ id: "6f1c2c1e-0000-4000-8000-000000000002", email: "owner@example.invalid" }, env), false);
});
test("without IDs, a listed email is admitted (case-insensitive) and others are not", () => {
  const env = { PLATFORM_ADMIN_EMAILS: " Owner@Example.invalid , second@example.invalid" };
  assert.equal(isPlatformAdmin({ id, email: "owner@example.invalid" }, env), true);
  assert.equal(isPlatformAdmin({ id, email: "other@example.invalid" }, env), false);
  assert.equal(isPlatformAdmin({ id, email: "" }, {}), false);
});
test("nobody can sign up with a platform administrator's email unless explicitly allowed", () => {
  const env = { PLATFORM_ADMIN_EMAILS: "owner@example.invalid" };
  assert.equal(signupReservedForPlatform("OWNER@example.invalid ", env), true);
  assert.equal(signupReservedForPlatform("staff@example.invalid", env), false);
  assert.equal(signupReservedForPlatform("owner@example.invalid", { ...env, VARDREN_ALLOW_PLATFORM_ADMIN_SIGNUP: "1" }), false);
});
