import test from "node:test";
import assert from "node:assert/strict";
import { applyDeferral, collectionAllowed, deferredByNav, deferredToken } from "../src/domain/launch-scope.ts";
import { normaliseEntitlements, sellableModules, grantedDeferred } from "../src/domain/platform/entitlements.ts";

const all = ["workplace", "intelligence", "recruitment", "assets", "portal", "command", "hr", "analytics"];

test("a default plan grants no deferred application", () => {
  const set = applyDeferral(all, null);
  for (const id of ["intelligence", "recruitment", "assets", "portal"]) assert.equal(set.has(id), false, id);
  for (const id of ["workplace", "command", "hr", "analytics"]) assert.equal(set.has(id), true, id);
});

test("a deferred feature needs its explicit token", () => {
  const set = applyDeferral(all, [deferredToken("intelligence"), "hr"]);
  assert.equal(set.has("intelligence"), true);
  assert.equal(set.has("recruitment"), false);
  assert.deepEqual(grantedDeferred([deferredToken("recruitment")]), ["recruitment"]);
  assert.deepEqual(grantedDeferred(null), []);
});

test("advanced command collections are closed unless granted", () => {
  assert.equal(collectionAllowed("escalations", applyDeferral(all, null)), false);
  assert.equal(collectionAllowed("major-incidents", applyDeferral(all, null)), false);
  assert.equal(collectionAllowed("lone-worker", applyDeferral(all, null)), true);
  assert.equal(collectionAllowed("escalations", applyDeferral(all, [deferredToken("command-advanced")])), true);
  assert.ok(deferredByNav("command", "dispatch"));
  assert.equal(deferredByNav("command", "welfare"), undefined);
  assert.equal(deferredByNav("hr", "dispatch"), undefined);
});

test("entitlement lists accept deferred tokens and keep them explicit", () => {
  const ids = sellableModules.map((entry) => entry.id);
  assert.equal(sellableModules.some((entry) => entry.id === "intelligence"), false);
  assert.deepEqual(normaliseEntitlements(ids), { ok: true, apps: null });
  const withToken = normaliseEntitlements([...ids, deferredToken("intelligence")]);
  assert.equal(withToken.ok && withToken.apps?.includes(deferredToken("intelligence")), true);
  assert.equal(normaliseEntitlements([deferredToken("intelligence")]).ok, false);
  assert.equal(normaliseEntitlements(["deferred:nonsense"]).ok, false);
});
