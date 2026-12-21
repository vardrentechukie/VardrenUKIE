import test from "node:test";
import assert from "node:assert/strict";
import { renderTemplate, templates, escapeHtml } from "../src/server/email-templates.ts";
import { samples } from "../src/server/email-samples.ts";

const brand = { organizationName: "Acme Security", origin: "https://app.vardren.example" };

test("every template has sample data and renders a Vardren email", () => {
  assert.deepEqual(Object.keys(samples).sort(), Object.keys(templates).sort());
  for (const id of Object.keys(templates)) {
    const mail = renderTemplate(id, samples[id], brand);
    assert.ok(mail.subject.length > 5 && mail.subject.length < 90, `${id}: subject length`);
    assert.ok(mail.html.includes("https://app.vardren.example/brand/vardren-email-logo.png"), `${id}: Vardren logo at the top`);
    assert.ok(mail.html.includes("Acme Security"), `${id}: organisation name`);
    assert.ok(mail.text.length > 40 && !/[<>]/.test(mail.text.replace(/\b[a-z]+@[a-z.]+/g, "")), `${id}: plain text`);
    assert.ok(!/\bundefined\b|\bnull\b|NaN/.test(mail.html), `${id}: no undefined values`);
  }
});

test("templates escape everything they are given", () => {
  const evil = '<img src=x onerror=alert(1)>"&';
  const mail = renderTemplate("invitation", { name: evil, inviter: evil, role: evil, url: "javascript:alert(1)", expires: Date.now() }, { organizationName: evil, origin: null });
  assert.ok(!mail.html.includes("<img src=x"), "markup is escaped");
  assert.ok(!mail.html.includes("javascript:"), "script links are refused");
  assert.equal(escapeHtml(`<a href="x">'&</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&lt;/a&gt;");
});

test("without a public address the email falls back to the Vardren name in text", () => {
  const mail = renderTemplate("accountReady", samples.accountReady, { organizationName: "Acme", origin: null });
  assert.ok(!mail.html.includes("<img") && mail.html.includes(">Vardren<") && mail.html.includes("Acme"));
});

test("the Vardren colour is used and status colours are fixed", () => {
  const neutral = renderTemplate("leaveRequested", samples.leaveRequested, brand);
  assert.ok(neutral.html.toUpperCase().includes("#000000"), "default tone uses the Vardren black");
  assert.ok(renderTemplate("accountReady", samples.accountReady, brand).html.includes("#12805C"), "success keeps its own colour");
  assert.ok(renderTemplate("incidentEscalation", samples.incidentEscalation, brand).html.includes("#C0262D"), "critical stays red");
});

test("Vardren's own mail names no organisation", () => {
  const own = renderTemplate("demoRequestReceived", samples.demoRequestReceived, { organizationName: "Vardren", origin: "https://app.vardren.example", platform: true });
  assert.ok(own.html.includes("vardren-email-logo"));
});

test("emails do not carry record content", () => {
  for (const id of ["incidentEscalation", "statementReview", "payslipReady", "leaveDecision"]) {
    const mail = renderTemplate(id, samples[id], brand);
    assert.ok(!/salary|£\d|diagnos|description of/i.test(mail.html), `${id}: no sensitive content`);
  }
});

test("all templates use the signature single-brand, responsive email frame", () => {
  for (const id of Object.keys(templates)) {
    const { html, text } = renderTemplate(id, samples[id], brand);
    assert.match(html, /bgcolor="#FAF101"/, `${id}: electric-yellow brand accent`);
    assert.match(html, /width="198" height="48"/, `${id}: explicit logo dimensions`);
    assert.match(html, /<meta name="viewport" content="width=device-width/);
    assert.match(html, /@media only screen and \(max-width:480px\)/);
    assert.match(html, /\[if mso\].*width="600"/, `${id}: Outlook width fallback`);
    assert.match(html, /Built from frontline experience\./);
    assert.match(text, /Built from frontline experience\./);
    assert.match(text, /Sent by Acme Security through Vardren\./);
    assert.doesNotMatch(html, /<script\b|<iframe\b/i);
    const cta = templates[id](samples[id]).cta;
    if (cta) {
      assert.ok(html.includes(`href="${escapeHtml(cta.url)}"`), `${id}: original CTA URL`);
      assert.ok(html.includes(escapeHtml(cta.label)), `${id}: original CTA label`);
      assert.ok(text.includes(cta.url), `${id}: plain-text link`);
    }
  }
});

test("platform mail omits the organisation identity in the frame and footer", () => {
  const mail = renderTemplate("demoRequestReceived", samples.demoRequestReceived, {
    organizationName: "DO NOT SHOW COMPANY IN FRAME",
    origin: brand.origin,
    platform: true,
  });
  assert.ok(!mail.html.includes("DO NOT SHOW COMPANY IN FRAME"));
  assert.ok(!mail.text.includes("DO NOT SHOW COMPANY IN FRAME"));
  assert.match(mail.html, /Sent by Vardren Technologies\./);
  assert.match(mail.text, /Sent by Vardren Technologies\./);
});

test("status notices retain written meaning and account codes use a dedicated panel", () => {
  assert.match(renderTemplate("accountReady", samples.accountReady, brand).html, /Confirmation/);
  assert.match(renderTemplate("newDevice", samples.newDevice, brand).html, /Important update/);
  assert.match(renderTemplate("incidentEscalation", samples.incidentEscalation, brand).html, /Priority notice/);
  const recovery = renderTemplate("recoveryCode", samples.recoveryCode, brand);
  assert.match(recovery.html, /Your code/);
  assert.match(recovery.text, /Code: 482 913/);
  assert.ok(!recovery.html.includes('href="'));
  const temporary = renderTemplate("accountCredentials", samples.accountCredentials, brand);
  assert.match(temporary.html, /Temporary password/);
  assert.ok(temporary.text.includes(samples.accountCredentials.password));
});

test("email families use distinct hero palettes with priority overriding the family", () => {
  const expected = {
    invitation: "#FAF101", passwordChanged: "#000000", shiftAssigned: "#B8BCEA",
    leaveRequested: "#CEF0E4", payslipReady: "#FBDFB7", statementReview: "#C2EDF1",
    interviewInvite: "#EBDCF3", demoRequestReceived: "#FAF101", incidentEscalation: "#000000",
  };
  for (const [id, colour] of Object.entries(expected)) {
    const { html } = renderTemplate(id, samples[id], brand);
    assert.ok(html.includes(`class="email-hero" bgcolor="${colour}"`), `${id}: correct family colour`);
    assert.match(html, /class="email-title" style="margin:0;font-size:40px/);
    assert.match(html, /class="email-art"/);
    assert.match(html, /class="email-footer" bgcolor="#000000"/);
  }
  assert.match(renderTemplate("incidentEscalation", samples.incidentEscalation, brand).html, /Priority notice/);
});
