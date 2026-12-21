import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describeDevice, isNewDevice } from "../src/lib/local-auth/device.ts";
import { isBreachedPassword, breachCheckEnabled } from "../src/lib/local-auth/breached-passwords.ts";

const chromeWindows = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const safariIphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const edgeWindows = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0";

test("devices are described by browser and system", () => {
  assert.equal(describeDevice(chromeWindows), "Chrome on Windows");
  assert.equal(describeDevice(safariIphone), "Safari on iOS");
  assert.equal(describeDevice(edgeWindows), "Edge on Windows");
  assert.equal(describeDevice(null), "Unknown browser on unknown system");
});

test("a sign-in is new only when earlier sessions exist and none match", () => {
  assert.equal(isNewDevice([], chromeWindows), false, "the first ever sign-in has nothing to compare with");
  assert.equal(isNewDevice([chromeWindows], chromeWindows), false);
  assert.equal(isNewDevice([chromeWindows, safariIphone], safariIphone), false);
  assert.equal(isNewDevice([chromeWindows], safariIphone), true);
  assert.equal(isNewDevice([chromeWindows], edgeWindows), true);
});

const answerFor = (password, count) => {
  const hash = createHash("sha1").update(password).digest("hex").toUpperCase();
  return { prefix: hash.slice(0, 5), body: `0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n${hash.slice(5)}:${count}\r\n00D4F6E8FA6EECAD2A3AA415EEC418D38EC:2` };
};

test("a password found in the breach list is rejected and only the hash prefix is sent", async () => {
  const { prefix, body } = answerFor("Password1234!", 9001);
  let requested = "";
  const found = await isBreachedPassword("Password1234!", async (url) => { requested = String(url); return new Response(body); });
  assert.equal(found, true);
  assert.equal(requested, `https://api.pwnedpasswords.com/range/${prefix}`);
  assert.ok(!requested.includes("Password"));
});

test("padding rows with a zero count do not count as a breach", async () => {
  const { body } = answerFor("a-long-unlikely-passphrase-4821", 0);
  assert.equal(await isBreachedPassword("a-long-unlikely-passphrase-4821", async () => new Response(body)), false);
});

test("an outage skips the check instead of blocking sign-up", async () => {
  assert.equal(await isBreachedPassword("anything-at-all-12345", async () => { throw new Error("network down"); }), false);
  assert.equal(await isBreachedPassword("anything-at-all-12345", async () => new Response("no", { status: 503 })), false);
});

test("the breach check can be switched off only by an explicit setting", () => {
  assert.equal(breachCheckEnabled({}), true);
  assert.equal(breachCheckEnabled({ PASSWORD_BREACH_CHECK: "off" }), false);
});
