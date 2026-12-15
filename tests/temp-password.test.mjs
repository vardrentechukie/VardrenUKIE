import test from "node:test";
import assert from "node:assert/strict";
import { generateTemporaryPassword, temporaryPasswordExpired, TEMP_PASSWORD_ALPHABET, TEMP_PASSWORD_HOURS } from "../src/domain/temp-password.ts";
import { renderTemplate } from "../src/server/email-templates.ts";
import { samples } from "../src/server/email-samples.ts";

test("temporary passwords are long, readable and mixed", () => {
  const seen = new Set();
  for (let index = 0; index < 500; index += 1) {
    const value = generateTemporaryPassword();
    assert.match(value, /^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/);
    const chars = value.replace(/-/g, "");
    assert.ok(chars.length >= 12, "meets the sign-in minimum of 12");
    assert.ok([...chars].every((char) => TEMP_PASSWORD_ALPHABET.includes(char)));
    assert.doesNotMatch(chars, /[0O1lI]/, "no look-alike characters");
    assert.match(chars, /[A-Z]/); assert.match(chars, /[a-z]/); assert.match(chars, /[0-9]/);
    seen.add(value);
  }
  assert.equal(seen.size, 500, "no repeats");
});

test("temporary passwords expire", () => {
  const issued = Date.parse("2026-12-15T12:00:00Z");
  const expires = issued + TEMP_PASSWORD_HOURS * 3_600_000;
  assert.equal(temporaryPasswordExpired(expires, issued), false);
  assert.equal(temporaryPasswordExpired(expires, expires - 1), false);
  assert.equal(temporaryPasswordExpired(expires, expires), true);
});

test("credentials email carries the password, sign-in email and expiry", () => {
  const mail = renderTemplate("accountCredentials", samples.accountCredentials, { organizationName: "Acme Security", origin: "https://app.vardren.example" });
  assert.match(mail.subject, /sign-in details/i);
  assert.ok(mail.html.includes(samples.accountCredentials.password));
  assert.ok(mail.text.includes(samples.accountCredentials.password));
  assert.ok(mail.text.includes(samples.accountCredentials.email));
  assert.match(mail.text, /choose your own password/i);
  const reset = renderTemplate("accountCredentials", { ...samples.accountCredentials, reset: true }, { organizationName: "Acme Security", origin: null });
  assert.match(reset.subject, /new Vardren temporary password/i);
});
