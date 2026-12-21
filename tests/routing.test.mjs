import test from "node:test";
import assert from "node:assert/strict";
import { routeRegistry, isValidRoutePath, topLevelSegments, workspaceSegments, appIdForSegment, companyPath, isLiveRoute, privatePathPatterns } from "../src/config/routes.ts";
import { apps } from "../src/config/suite/apps.ts";
import { isCompanyAddress } from "../src/domain/tenant-address.ts";
import { locate, placeAddress } from "../src/prototype/suite/location.ts";

test("every registry path is lowercase kebab-case and listed once", () => {
  const seen = new Set();
  for (const entry of routeRegistry) {
    assert.ok(isValidRoutePath(entry.path), `${entry.path} is not a valid route path`);
    assert.ok(!seen.has(entry.path), `${entry.path} is listed twice`);
    seen.add(entry.path);
  }
  assert.ok(routeRegistry.length > 250);
});

test("no signed-in path carries an organisation name; only careers pages do", () => {
  for (const entry of routeRegistry.filter((item) => item.dynamic && /\[(organisation|org|slug)\]/.test(item.path) && item.area !== "marketing")) assert.equal(entry.area, "careers", entry.path);
  for (const area of ["company", "officer", "command", "client", "account", "admin", "theo"]) for (const entry of routeRegistry.filter((item) => item.area === area)) assert.ok(!/\[(organisation|org)\]/.test(entry.path), entry.path);
});

test("each application has its own workspace segment, and every segment maps back", () => {
  assert.equal(new Set(Object.values(workspaceSegments)).size, apps.length);
  for (const app of apps) assert.equal(appIdForSegment(workspaceSegments[app.id]), app.id);
  assert.equal(appIdForSegment("nothing"), null);
  assert.equal(companyPath("hr", "employees"), "/company/people/employees");
  assert.equal(companyPath(null), "/company");
});

test("a company can never take an address that the platform uses", () => {
  for (const segment of topLevelSegments) assert.equal(isCompanyAddress(segment), false, segment);
  for (const segment of ["company", "officer", "command", "theo", "account", "careers", "candidate", "launchpad", "admin", "login"]) assert.equal(isCompanyAddress(segment), false, segment);
  assert.equal(isCompanyAddress("acme-security"), true);
});

test("the workspace reads /company addresses and keeps company addresses working", () => {
  assert.deepEqual(locate("/company/people/employees", ""), { base: "/company", place: { app: "hr", nav: "employees" } });
  assert.deepEqual(locate("/company", ""), { base: "/company", place: { app: null, nav: "" } });
  assert.deepEqual(locate("/company/unknown/x", ""), { base: "/company", place: { app: null, nav: "" } });
  assert.deepEqual(locate("/acme/workforce/roster", ""), { base: "/acme", place: { app: "workforce", nav: "roster" } });
  assert.deepEqual(locate("/acme", ""), { base: "/acme", place: { app: null, nav: "" } });
  assert.deepEqual(locate("/login", ""), { base: null, place: { app: null, nav: "" } });
  assert.deepEqual(locate("/prototype", ""), { base: null, place: { app: null, nav: "" } });
});

test("addresses round-trip through locate", () => {
  for (const [base, app, nav] of [["/company", "hr", "employees"], ["/company", "analytics", "overview"], ["/company", "workplace", "leave"], ["/acme", "hr", "employees"], ["/company", null, ""]]) {
    const address = placeAddress(base, app, nav);
    assert.deepEqual(locate(address, "").place, { app, nav }, address);
  }
});

test("planned routes are not reported as live, and signed-in areas are marked private", () => {
  assert.equal(isLiveRoute("/theo/chat"), false);
  assert.equal(isLiveRoute("/officer/shifts"), true);
  assert.equal(isLiveRoute("/officer/availability"), false);
  assert.equal(isLiveRoute("/company/people/employees"), true);
  assert.equal(isLiveRoute("/company/overview"), false);
  assert.equal(isLiveRoute("/login"), true);
  for (const path of ["/company", "/officer", "/command", "/theo", "/admin", "/account", "/launchpad"]) assert.ok(privatePathPatterns.includes(path), path);
});
