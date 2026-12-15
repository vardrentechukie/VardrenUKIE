import test from "node:test";
import assert from "node:assert/strict";
import {
  onboardingSteps, emptyProfile, normaliseProfile, seedProfile, validateOnboardingStep, firstIncompleteStep, companyNumberProblem, postcodeProblem, vatProblem, phoneProblem,
  recommendedApps, environmentFor, shiftHours, progressOf, launchChecklist,
} from "../src/domain/onboarding.ts";

const complete = () => {
  const p = emptyProfile();
  p.company = { legalName: "Northgate Security Ltd", tradingName: "Northgate Security", companyType: "limited", country: "GB", companyNumber: "SC123456", vatNumber: "GB123456789", address: { line1: "1 George Square", line2: "", town: "Glasgow", county: "", postcode: "G2 1DU" }, phone: "0141 123 4567", website: "northgate.co.uk" };
  p.services = { orgType: "contractor", services: ["static-guarding", "mobile-patrol"], headcount: "51-250", regions: ["scotland"] };
  p.compliance = { ...p.compliance, acsStatus: "approved", acsReference: "ACS-1234", licenceTypes: ["Security Guarding"], vettingStandard: "BS 7858" };
  p.contacts = { ...p.contacts, primary: { name: "Kyle Example", role: "Director", email: "kyle@example.co.uk", phone: "07700 900123" }, operations: { name: "Control", role: "Control room", email: "", phone: "0141 987 6543" } };
  p.sites = { clients: [{ name: "City Retail", sector: "Retail" }], sites: [{ name: "Glasgow Central", code: "GC", client: "City Retail", address: "Gordon St", postcode: "G1 3SL", jurisdiction: "scotland" }] };
  p.modules.apps = recommendedApps(p);
  p.team.invites = [{ email: "sam@example.co.uk", roleId: "ops-manager", siteCodes: ["GC"] }];
  return p;
};
const opts = { appIds: ["operations", "command", "communications", "workforce", "compliance", "hr", "documents", "admin", "patrols", "clients", "portal", "recruitment", "payroll", "analytics", "assets", "intelligence", "evidence"], ownEmail: "kyle@example.co.uk", twoFactorEnabled: true };

test("onboarding runs nine steps ending in review", () => assert.deepEqual([...onboardingSteps], ["company", "services", "compliance", "contacts", "sites", "operations", "modules", "team", "review"]));
test("a complete profile passes every step", () => { const p = complete(); for (const step of onboardingSteps) assert.deepEqual(validateOnboardingStep(step, p, opts), {}, step); assert.equal(firstIncompleteStep(p, opts), null); });
test("an empty profile stops at company with the required fields flagged", () => {
  const p = emptyProfile();
  assert.equal(firstIncompleteStep(p, opts), "company");
  const errors = validateOnboardingStep("company", p, opts);
  for (const key of ["company.legalName", "company.tradingName", "company.companyType", "company.address.line1", "company.address.town", "company.address.postcode", "company.phone"]) assert.ok(errors[key], key);
});
test("company numbers follow Companies House and CRO formats", () => {
  for (const ok of ["SC123456", "12345678", "NI123456", "oc123456"]) assert.equal(companyNumberProblem("GB", ok), null, ok);
  for (const bad of ["1234567", "XX123456", "SC12345"]) assert.ok(companyNumberProblem("GB", bad), bad);
  assert.equal(companyNumberProblem("IE", "654321"), null);
  assert.ok(companyNumberProblem("IE", "SC123456"));
});
test("sole traders do not need a company number", () => { const p = complete(); p.company.companyType = "sole-trader"; p.company.companyNumber = ""; assert.deepEqual(validateOnboardingStep("company", p, opts), {}); });
test("postcodes, Eircodes, VAT and phone numbers are checked", () => {
  assert.equal(postcodeProblem("GB", "G2 1DU"), null); assert.equal(postcodeProblem("GB", "ec1a1bb"), null); assert.ok(postcodeProblem("GB", "12345"));
  assert.equal(postcodeProblem("IE", "D02 X285"), null); assert.equal(postcodeProblem("IE", "D6W1234"), null); assert.ok(postcodeProblem("IE", "G2 1DU"));
  assert.equal(vatProblem("GB", ""), null); assert.equal(vatProblem("GB", "GB 123 4567 89"), null); assert.ok(vatProblem("GB", "GB12"));
  assert.equal(vatProblem("IE", "IE1234567T"), null); assert.ok(vatProblem("IE", "IE12"));
  assert.equal(phoneProblem("+44 141 123 4567"), null); assert.ok(phoneProblem("123")); assert.ok(phoneProblem("call me")); assert.equal(phoneProblem("", false), null);
});
test("approved contractors must give their reference; Irish suppliers give a PSA licence", () => {
  const p = complete(); p.compliance.acsReference = "";
  assert.ok(validateOnboardingStep("compliance", p, opts)["compliance.acsReference"]);
  const ie = complete(); ie.company.country = "IE"; ie.compliance.licenceTypes = ["Door Supervisor"]; ie.compliance.psaLicence = "";
  assert.ok(validateOnboardingStep("compliance", ie, opts)["compliance.psaLicence"]);
  ie.compliance.psaLicence = "12345"; assert.deepEqual(validateOnboardingStep("compliance", ie, opts), {});
  ie.compliance.licenceTypes = ["Security Guarding"]; assert.ok(validateOnboardingStep("compliance", ie, opts)["compliance.licenceTypes"]);
});
test("sites need unique codes and clients from the list", () => {
  const p = complete();
  p.sites.sites.push({ name: "Edinburgh", code: "gc", client: "Unknown Ltd", address: "", postcode: "", jurisdiction: "scotland" });
  const errors = validateOnboardingStep("sites", p, opts);
  assert.ok(errors["sites.sites.1.code"]); assert.ok(errors["sites.sites.1.client"]);
  p.sites.sites = []; assert.ok(validateOnboardingStep("sites", p, opts)["sites.sites"]);
  const dup = complete(); dup.sites.clients.push({ name: "city retail", sector: "" }); assert.ok(validateOnboardingStep("sites", dup, opts)["sites.clients.1.name"]);
});
test("shift patterns respect the maximum shift and working-time ranges", () => {
  assert.equal(shiftHours("19:00", "07:00"), 12); assert.equal(shiftHours("07:00", "19:00"), 12); assert.equal(shiftHours("08:00", "08:00"), 24);
  const p = complete(); p.operations.maxShiftHours = 10;
  assert.match(validateOnboardingStep("operations", p, opts)["operations.shiftPatterns.0.end"], /10-hour/);
  const q = complete(); q.operations.minRestHours = 4; q.operations.overtimeMultiplier = 5; q.operations.hourlyRate = "abc"; q.operations.shiftPatterns[0].days = [];
  const errors = validateOnboardingStep("operations", q, opts);
  for (const key of ["operations.minRestHours", "operations.overtimeMultiplier", "operations.hourlyRate", "operations.shiftPatterns.0.days"]) assert.ok(errors[key], key);
});
test("invitations are unique, not yourself, and use real roles and sites", () => {
  const p = complete();
  p.team.invites.push({ email: "SAM@example.co.uk", roleId: "ops-manager", siteCodes: [] }, { email: "kyle@example.co.uk", roleId: "nope", siteCodes: ["XX"] });
  const errors = validateOnboardingStep("team", p, opts);
  assert.ok(errors["team.invites.1.email"]); assert.ok(errors["team.invites.2.email"]); assert.ok(errors["team.invites.2.roleId"]); assert.ok(errors["team.invites.2.siteCodes"]);
});
test("two-factor can only be required by an administrator who has it", () => {
  const p = complete(); p.team.requireMfa = true;
  assert.ok(validateOnboardingStep("team", p, { ...opts, twoFactorEnabled: false })["team.requireMfa"]);
  assert.deepEqual(validateOnboardingStep("team", p, opts), {});
});
test("recommended applications follow the services and always include administration", () => {
  const p = complete();
  const apps = recommendedApps(p);
  for (const id of ["admin", "operations", "patrols", "clients", "payroll"]) assert.ok(apps.includes(id), id);
  p.services = { orgType: "in-house", services: ["static-guarding"], headcount: "1-10", regions: ["england"] };
  const inHouse = recommendedApps(p);
  assert.ok(inHouse.includes("admin")); assert.ok(!inHouse.includes("payroll")); assert.ok(!inHouse.includes("clients"));
  const m = complete(); m.modules.apps = ["operations", "made-up"]; assert.ok(validateOnboardingStep("modules", m, opts)["modules.apps"]);
});
test("the environment follows the type of organisation", () => {
  const p = complete(); assert.equal(environmentFor(p), "security-operations");
  p.services.orgType = "events"; assert.equal(environmentFor(p), "events");
  p.services.orgType = "contractor"; p.services.services = ["mobile-patrol", "keyholding"]; assert.equal(environmentFor(p), "mobile-patrol");
  p.services.orgType = "venue"; assert.equal(environmentFor(p), "door");
});
test("stored drafts are filled out to the current shape and seeded from signup", () => {
  const p = normaliseProfile({ company: { legalName: "X" } });
  assert.equal(p.company.legalName, "X"); assert.equal(p.company.address.postcode, ""); assert.equal(p.operations.minRestHours, 11);
  const seeded = seedProfile({ organizationName: "Northgate", userName: "Kyle", email: "k@example.co.uk", sites: [{ id: "1", name: "Glasgow", code: "GLA", jurisdiction: "scotland" }] });
  assert.equal(seeded.company.tradingName, "Northgate"); assert.equal(seeded.contacts.primary.email, "k@example.co.uk"); assert.equal(seeded.sites.sites[0].code, "GLA");
});
test("progress and the launch checklist", () => {
  assert.equal(progressOf([]), 0); assert.equal(progressOf(["company", "services"]), 25); assert.equal(progressOf([...onboardingSteps]), 100);
  const items = launchChecklist({ onboardingComplete: true, sites: 1, members: 1, invites: 0, hasPin: false, twoFactor: true, logo: false, emailConfigured: false, requireMfa: false });
  assert.deepEqual(items.filter((item) => item.done).map((item) => item.id), ["setup", "two-factor", "sites"]);
});
import { readFileSync } from "node:fs";
test("the migration keeps profiles server-only and marks existing companies as set up", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261215010000_company_onboarding.sql", import.meta.url), "utf8");
  assert.match(sql, /enable row level security/); assert.match(sql, /revoke all on public\.organization_profiles from public, anon, authenticated/);
  assert.match(sql, /insert into public\.organization_profiles \(organization_id, onboarding_step, onboarding_completed_at\)/);
  for (const step of onboardingSteps) assert.match(sql, new RegExp(`'${step}'`));
});
