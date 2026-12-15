import test from "node:test";
import assert from "node:assert/strict";
import { databaseTls } from "../src/lib/local-auth/core.ts";

const pem = "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----";

test("with Supabase's CA certificate the database connection is verified", () => {
  assert.deepEqual(databaseTls(pem), { ca: pem, rejectUnauthorized: true });
});
test("a certificate pasted with \\n escapes (as Railway variables often are) is restored", () => {
  assert.deepEqual(databaseTls(pem.replace(/\n/g, "\\n")), { ca: pem, rejectUnauthorized: true });
});
test("something that is not a certificate is refused rather than silently ignored", () => {
  assert.throws(() => databaseTls("not a certificate"), /PEM certificate/);
});
test("without a certificate the connection stays encrypted but unverified, as before", () => {
  assert.deepEqual(databaseTls(undefined), { rejectUnauthorized: false });
  assert.deepEqual(databaseTls("  "), { rejectUnauthorized: false });
});
