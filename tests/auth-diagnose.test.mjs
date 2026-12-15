import test from "node:test";
import assert from "node:assert/strict";
import { checkAuthEnv, describeAuthFailure } from "../src/lib/local-auth/diagnose.ts";

const good = { BETTER_AUTH_SECRET: "a".repeat(64), BETTER_AUTH_URL: "https://vardren.up.railway.app", DATABASE_URL: "postgresql://postgres.abcdefghij:Secret123@aws-0-eu-west-2.pooler.supabase.com:5432/postgres" };
const code = (env) => checkAuthEnv({ ...good, ...env })?.code ?? null;

test("a complete configuration passes", () => assert.equal(checkAuthEnv(good), null));
test("missing variables are named", () => { const found = checkAuthEnv({ ...good, BETTER_AUTH_SECRET: "", DATABASE_URL: undefined }); assert.equal(found.code, "AUTH_ENV_MISSING"); assert.match(found.reason, /BETTER_AUTH_SECRET, DATABASE_URL/); });
test("a short secret reports its length, never its value", () => { const found = checkAuthEnv({ ...good, BETTER_AUTH_SECRET: "short-secret-value" }); assert.equal(found.code, "AUTH_SECRET_SHORT"); assert.match(found.reason, /18 characters/); assert.doesNotMatch(JSON.stringify(found), /short-secret-value/); });
test("spaces around the secret are caught", () => assert.equal(code({ BETTER_AUTH_SECRET: " " + "a".repeat(64) }), "AUTH_SECRET_SPACES"));
test("the site address must be a full https address", () => { assert.equal(code({ BETTER_AUTH_URL: "vardren.up.railway.app" }), "AUTH_URL_INVALID"); assert.equal(code({ BETTER_AUTH_URL: "https://vardren.up.railway.app/" }), "AUTH_URL_PATH"); assert.equal(checkAuthEnv({ ...good, BETTER_AUTH_URL: "https://x.app/" }).warning, true); });
test("database address problems are explained", () => {
  assert.equal(code({ DATABASE_URL: "postgresql://postgres.abc:[YOUR-PASSWORD]@aws-0-eu-west-2.pooler.supabase.com:5432/postgres" }), "DB_PASSWORD_PLACEHOLDER");
  assert.equal(code({ DATABASE_URL: '"postgresql://x"' }), "DB_URL_QUOTED");
  assert.equal(code({ DATABASE_URL: "postgresql://postgres:p@ss#word@host:5432/postgres" }), "DB_URL_INVALID");
  assert.equal(code({ DATABASE_URL: "postgresql://postgres:pw@db.abcdefghij.supabase.co:5432/postgres" }), "DB_DIRECT_IPV6");
  assert.equal(code({ DATABASE_URL: "postgresql://postgres:pw@aws-0-eu-west-2.pooler.supabase.com:5432/postgres" }), "DB_POOLER_USER");
});
test("a warning does not hide a later hard error", () => assert.equal(code({ BETTER_AUTH_URL: "https://x.app/", DATABASE_URL: "nonsense" }), "DB_URL_INVALID"));
test("runtime failures are classified without leaking the connection string", () => {
  assert.equal(describeAuthFailure(new Error("Local authentication requires a strong, persistent server secret.")).code, "AUTH_SECRET_SHORT");
  assert.equal(describeAuthFailure(Object.assign(new Error("password authentication failed for user"), { code: "28P01" })).code, "DB_PASSWORD_WRONG");
  assert.equal(describeAuthFailure(new Error("Tenant or user not found")).code, "DB_POOLER_USER");
  assert.equal(describeAuthFailure(Object.assign(new Error("connect ENETUNREACH"), { code: "ENETUNREACH" })).code, "DB_DIRECT_IPV6");
  const unknown = describeAuthFailure(new Error("boom at postgresql://postgres:hunter2@host/db"));
  assert.doesNotMatch(unknown.reason, /hunter2/);
});
test("a diagnosis attached at start-up is reported as is", () => { const diagnosis = { code: "AUTH_SECRET_SHORT", reason: "r", fix: "f" }; assert.deepEqual(describeAuthFailure(Object.assign(new Error("x"), { diagnosis })), diagnosis); });
import { checkSameProject } from "../src/lib/local-auth/diagnose.ts";
test("sign-in and data must use the same Supabase project", () => {
  const db = "postgresql://postgres.evvohjojhiskocopejhv:pw@aws-0-eu-west-2.pooler.supabase.com:5432/postgres";
  assert.equal(checkSameProject({ SUPABASE_URL: "https://evvohjojhiskocopejhv.supabase.co", DATABASE_URL: db }), null);
  assert.equal(checkSameProject({ SUPABASE_URL: "https://evvohjojhiskocopejhv.supabase.co/rest/v1", DATABASE_URL: db }).code, "SUPABASE_URL_PATH");
  assert.equal(checkSameProject({ SUPABASE_URL: "https://otherproject.supabase.co", DATABASE_URL: db }).code, "DB_PROJECT_MISMATCH");
  const railway = checkSameProject({ SUPABASE_URL: "https://evvohjojhiskocopejhv.supabase.co", DATABASE_URL: "postgresql://postgres:secretpw@postgres.railway.internal:5432/railway" });
  assert.equal(railway.code, "DB_NOT_SUPABASE"); assert.doesNotMatch(JSON.stringify(railway), /secretpw/);
});
