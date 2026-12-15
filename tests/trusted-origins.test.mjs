import test from "node:test";
import assert from "node:assert/strict";
import { trustedOrigins } from "../src/lib/local-auth/origins.ts";

test("the www and bare domain are both trusted", () => {
  assert.deepEqual(trustedOrigins("https://vardren.co.uk"), ["https://vardren.co.uk", "https://www.vardren.co.uk"]);
  assert.deepEqual(trustedOrigins("https://www.vardren.co.uk"), ["https://www.vardren.co.uk", "https://vardren.co.uk"]);
});
test("extra origins are added; Railway and local addresses get no www twin", () => {
  assert.deepEqual(trustedOrigins("https://www.vardren.co.uk", "https://vardrenukie-production.up.railway.app, nonsense"), ["https://www.vardren.co.uk", "https://vardren.co.uk", "https://vardrenukie-production.up.railway.app"]);
  assert.deepEqual(trustedOrigins("http://localhost:3000"), ["http://localhost:3000"]);
});
test("other sites are never trusted", () => {
  const list = trustedOrigins("https://www.vardren.co.uk");
  for (const bad of ["https://evil.co.uk", "https://vardren.co.uk.evil.com", "http://www.vardren.co.uk"]) assert.ok(!list.includes(bad), bad);
});
