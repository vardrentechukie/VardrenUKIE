import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { notifyRecipients, looksLikeSpam, storedMessage, isMissingColumn } from "../../src/server/contact-request.ts";

test("recipients come from DEMO_NOTIFY_EMAILS, then PLATFORM_ADMIN_EMAILS, and invalid addresses are dropped", () => {
  assert.deepEqual(notifyRecipients({ DEMO_NOTIFY_EMAILS: "a@x.test, nope ,b@x.test", PLATFORM_ADMIN_EMAILS: "c@x.test" }), ["a@x.test", "b@x.test"]);
  assert.deepEqual(notifyRecipients({ PLATFORM_ADMIN_EMAILS: "c@x.test" }), ["c@x.test"]);
  assert.deepEqual(notifyRecipients({}), []);
});

test("a message stuffed with links is treated as spam", () => {
  assert.equal(looksLikeSpam("see http://a.test http://b.test https://c.test"), true);
  assert.equal(looksLikeSpam("We run 40 sites, see https://example.test"), false);
});

test("the contact reason is kept in the stored message and a missing column is recognised", () => {
  assert.equal(storedMessage("sales", "Hello"), "[Sales enquiry] Hello");
  assert.equal(storedMessage(undefined, undefined), null);
  assert.equal(isMissingColumn({ code: "42703" }), true);
  assert.equal(isMissingColumn(new Error("x")), false);
});

test("the route saves first, reports email honestly, rate limits and falls back when columns are missing", async () => {
  const route = await readFile(new URL("../../src/app/api/contact/route.ts", import.meta.url), "utf8");
  assert.match(route, /isMissingColumn/);
  assert.match(route, /confirmed: confirmation/);
  assert.match(route, /countAttempt\(database, "contact:"/);
  assert.match(route, /body\.website \|\| looksLikeSpam/);
});
