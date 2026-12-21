import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, createHmac } from "node:crypto";
import { createLocalAuth } from "../src/lib/local-auth/core.ts";
import { clientIpForRateLimit, trustedClientIpHeaders } from "../src/lib/local-auth/client-ip.ts";

test("rate limits use Railway's client IP only with proxy trust enabled", () => {
  const headers = new Headers({
    "x-real-ip": "203.0.113.8",
    "x-forwarded-for": "192.0.2.5",
  });
  const previous = process.env.VARDREN_TRUST_RAILWAY_PROXY;
  try {
    delete process.env.VARDREN_TRUST_RAILWAY_PROXY;
    assert.deepEqual(trustedClientIpHeaders(), []);
    assert.equal(clientIpForRateLimit(headers), "unknown");

    process.env.VARDREN_TRUST_RAILWAY_PROXY = "1";
    assert.deepEqual(trustedClientIpHeaders(), ["x-real-ip"]);
    assert.equal(clientIpForRateLimit(headers), "203.0.113.8");
    headers.set("x-real-ip", "2001:db8::8");
    assert.equal(clientIpForRateLimit(headers), "2001:db8::8");
    headers.set("x-real-ip", "203.0.113.8, 192.0.2.5");
    assert.equal(clientIpForRateLimit(headers), "unknown");
    headers.delete("x-real-ip");
    assert.equal(clientIpForRateLimit(headers), "unknown");
  } finally {
    if (previous === undefined) delete process.env.VARDREN_TRUST_RAILWAY_PROXY;
    else process.env.VARDREN_TRUST_RAILWAY_PROXY = previous;
  }
});

const password = "Test-only-" + randomBytes(18).toString("hex");
// These tests need a throwaway Postgres database. Set TEST_DATABASE_URL to run them.
const databaseUrl = process.env.TEST_DATABASE_URL;
const skip = databaseUrl ? false : "TEST_DATABASE_URL is not set";
async function fixture() {
  const instance = await createLocalAuth(databaseUrl, randomBytes(48).toString("base64url"), "http://localhost:3017");
  // Each test signs up afresh; sign-up is limited to 3 an hour per address, so start every test with a clean limit table (test database only).
  await instance.database.run('DELETE FROM "rateLimit"');
  const call = (path, body, cookie = "", origin = "http://localhost:3017") => instance.auth.handler(new Request("http://localhost:3017/api/auth" + path, {
    method: "POST", headers: { "Content-Type": "application/json", Origin: origin, Cookie: cookie }, body: JSON.stringify(body),
  }));
  // Public sign-up over HTTP is closed. Fixtures create accounts the way Vardren's own invitation step does: by calling the API from the server.
  // A refusal raised by a Vardren hook (for example the breached-password check) is thrown on this path, so turn it back into the response an HTTP caller would see.
  const signUp = async (body) => { try { return await instance.auth.api.signUpEmail({ body, asResponse: true }); } catch (error) { if (typeof error?.statusCode === "number") return new Response(JSON.stringify(error.body ?? {}), { status: error.statusCode }); throw error; } };
  const close = async () => { await instance.database.run('DELETE FROM "user" WHERE email LIKE ?', ["%@example.invalid"]); };
  return { ...instance, call, signUp, close };
}
const cookies = (response) => response.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
const session = (auth, cookie) => auth.api.getSession({ headers:new Headers({ Cookie:cookie }) });

test("local passwords are hashed; cookies and session revocation are enforced", { skip }, async () => {
  const f = await fixture();
  try {
    const signup = await f.signUp({ name:"Security Fixture",email:"local-auth@example.invalid",password });
    assert.equal(signup.status,200);
    const cookie = cookies(signup);
    assert.match(signup.headers.getSetCookie().join(" "), /HttpOnly/i);
    assert.match(signup.headers.getSetCookie().join(" "), /SameSite=lax/i);
    assert.ok(await session(f.auth,cookie));
    const account = await f.database.get(`SELECT password FROM "account" WHERE "providerId"='credential' ORDER BY "createdAt" DESC LIMIT 1`);
    assert.notEqual(account.password,password);
    assert.ok(account.password.length > 64);
    const forbidden = await f.call("/sign-out",{},cookie,"https://untrusted.example");
    assert.equal(forbidden.status,403);
    assert.ok(await session(f.auth,cookie));
    const signout = await f.call("/sign-out",{},cookie);
    assert.equal(signout.status,200);
    assert.equal(await session(f.auth,cookie),null);
  } finally { await f.close(); }
});

test("weak passwords and repeated password guesses are rejected", { skip }, async () => {
  const f = await fixture();
  try {
    const weak = await f.signUp({name:"Fixture",email:"weak@example.invalid",password:"short"});
    assert.equal(weak.status,400);
    await f.signUp({name:"Fixture",email:"limits@example.invalid",password});
    let response;
    for (let attempt=0;attempt<6;attempt++) response=await f.call("/sign-in/email",{email:"limits@example.invalid",password:"incorrect-password-value"});
    assert.equal(response.status,429);
  } finally { await f.close(); }
});

function totp(uri) {
  const url = new URL(uri);
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...url.searchParams.get("secret")].map((letter) => alphabet.indexOf(letter).toString(2).padStart(5,"0")).join("");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte)=>parseInt(byte,2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/1000/Number(url.searchParams.get("period") ?? 30))));
  const digest=createHmac((url.searchParams.get("algorithm") ?? "SHA1").toLowerCase(),key).update(counter).digest();
  const offset=digest[digest.length-1]&15;
  const value=digest.readUInt32BE(offset)&0x7fffffff;
  return String(value%10**Number(url.searchParams.get("digits") ?? 6)).padStart(Number(url.searchParams.get("digits") ?? 6),"0");
}

test("an enrolled authenticator is required before a session is issued", { skip }, async () => {
  const f=await fixture();
  try {
    const signup=await f.signUp({name:"MFA Fixture",email:"mfa@example.invalid",password});
    const cookie=cookies(signup);
    const enrollment=await f.call("/two-factor/enable",{password},cookie);
    assert.equal(enrollment.status,200);
    const setup=await enrollment.json();
    const enrolled=await f.call("/two-factor/verify-totp",{code:totp(setup.totpURI)},cookie);
    assert.equal(enrolled.status,200);
    const challenge=await f.call("/sign-in/email",{email:"mfa@example.invalid",password});
    assert.equal(challenge.status,200);
    assert.equal((await challenge.json()).twoFactorRedirect,true);
    const challengeCookie=cookies(challenge);
    assert.equal(await session(f.auth,challengeCookie),null);
    const verified=await f.call("/two-factor/verify-totp",{code:totp(setup.totpURI)},challengeCookie);
    assert.equal(verified.status,200);
    assert.ok(await session(f.auth,cookies(verified)));
  } finally { await f.close(); }
});

test("a platform administrator's email cannot be claimed by signing up", { skip }, async () => {
  const previous = process.env.PLATFORM_ADMIN_EMAILS;
  process.env.PLATFORM_ADMIN_EMAILS = "console-owner@example.invalid";
  const f = await fixture();
  try {
    const signup = await f.signUp({ name: "Impostor", email: "console-owner@example.invalid", password });
    assert.equal(signup.status, 403);
    assert.equal(await f.database.get('SELECT 1 AS x FROM "user" WHERE email=?', ["console-owner@example.invalid"]), undefined);
  } finally { if (previous === undefined) delete process.env.PLATFORM_ADMIN_EMAILS; else process.env.PLATFORM_ADMIN_EMAILS = previous; await f.close(); }
});

test("someone on a temporary password cannot bypass Vardren's change step through Better Auth", { skip }, async () => {
  const f = await fixture();
  try {
    const signup = await f.signUp({ name: "Temp Fixture", email: "temp@example.invalid", password });
    const cookie = cookies(signup);
    const user = await f.database.get('SELECT id::text AS id FROM "user" WHERE email=?', ["temp@example.invalid"]);
    await f.database.run("INSERT INTO vardren_temp_passwords(user_id,organization_id,issued_by,issued_at,expires_at) VALUES(?,?,?,?,?)", [user.id, "org", "hr", Date.now(), Date.now() + 3_600_000]);
    const changed = await f.call("/change-password", { currentPassword: password, newPassword: password + "-new" }, cookie);
    assert.equal(changed.status, 403);
    await f.database.run("DELETE FROM vardren_temp_passwords WHERE user_id=?", [user.id]);
    const allowed = await f.call("/change-password", { currentPassword: password, newPassword: password + "-new" }, cookie);
    assert.equal(allowed.status, 200);
  } finally { await f.close(); }
});

test("public sign-up over HTTP is refused, whatever the address, and creates nothing", { skip }, async () => {
  const f = await fixture();
  try {
    for (const path of ["/sign-up/email", "/Sign-Up/Email", "/sign-up/email/"]) {
      const response = await f.call(path, { name: "Visitor", email: "visitor@example.invalid", password });
      // The canonical path is refused by name (403). Odd spellings do not match any Better Auth route at all (404); the website route refuses those too. Either way nothing is created.
      assert.ok(path === "/sign-up/email" ? response.status === 403 : [403, 404].includes(response.status), `${path}: ${response.status}`);
      assert.equal(await f.database.get('SELECT 1 AS x FROM "user" WHERE email=?', ["visitor@example.invalid"]), undefined, path);
    }
    // The server's own call, used after an invitation has been checked, still works.
    assert.equal((await f.signUp({ name: "Invited", email: "invited@example.invalid", password })).status, 200);
  } finally { await f.close(); }
});
