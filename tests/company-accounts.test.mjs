import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { companyDetailsSchema, createCompanySchema, companyNumberKey, nameKey, ownerInviteState, profileRow, displayName, DEFAULT_TRIAL_DAYS } from "../src/domain/platform/company.ts";
import { actionPermission, mayRun } from "../src/domain/platform/roles.ts";
import { renderTemplate } from "../src/server/email-templates.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const good = {
  registeredName: "Northgate Security Ltd", tradingName: "Northgate", companyNumber: "SC123456", addressLine1: "1 High Street", addressLine2: "", city: "Glasgow", postcode: "G1 1AA", country: "GB",
  phone: "0141 496 0000", email: "Info@Northgate.example", website: "northgate.example", contactName: "Alex Doe", contactTitle: "Director", contactEmail: "Alex@Northgate.example", contactPhone: "07700 900123",
  billingFrequency: "monthly", employeeAllowance: "120", subscriptionStartsOn: "2026-12-21", trialEndsOn: "2027-01-20", timezone: "Europe/London", currency: "GBP", jurisdiction: "scotland", accountStatus: "trial",
};

test("a complete company validates and is normalised", () => {
  const parsed = companyDetailsSchema.parse(good);
  assert.equal(parsed.email, "info@northgate.example");
  assert.equal(parsed.website, "https://northgate.example");
  assert.equal(parsed.employeeAllowance, 120);
  assert.equal(displayName(parsed), "Northgate");
  assert.equal(profileRow(parsed).trading_name, "Northgate");
});

test("every required company field is required", () => {
  for (const key of ["registeredName", "addressLine1", "city", "postcode", "phone", "email", "contactName", "contactTitle", "contactEmail", "contactPhone"]) {
    assert.equal(companyDetailsSchema.safeParse({ ...good, [key]: "" }).success, false, key);
  }
});

test("optional fields may be left out, and bad values are refused", () => {
  assert.equal(companyDetailsSchema.safeParse({ ...good, tradingName: "", companyNumber: "", website: "", addressLine2: "" }).success, true);
  assert.equal(companyDetailsSchema.safeParse({ ...good, email: "nope" }).success, false);
  assert.equal(companyDetailsSchema.safeParse({ ...good, phone: "call me" }).success, false);
  assert.equal(companyDetailsSchema.safeParse({ ...good, website: "javascript:alert(1)" }).success, false);
  assert.equal(companyDetailsSchema.safeParse({ ...good, employeeAllowance: "0" }).success, false);
  assert.equal(companyDetailsSchema.safeParse({ ...good, jurisdiction: "mars" }).success, false);
  assert.equal(companyDetailsSchema.safeParse({ ...good, country: "IE" }).success, false, "version 1 is UK only");
});

test("a trial needs an end date that is not before the start", () => {
  assert.equal(companyDetailsSchema.safeParse({ ...good, trialEndsOn: "" }).success, false);
  assert.equal(companyDetailsSchema.safeParse({ ...good, trialEndsOn: "2026-12-01" }).success, false);
  assert.equal(companyDetailsSchema.safeParse({ ...good, accountStatus: "active", trialEndsOn: "" }).success, true);
  assert.equal(DEFAULT_TRIAL_DAYS, 30);
});

test("company numbers and names compare ignoring case, spaces and hyphens", () => {
  assert.equal(companyNumberKey("sc 123-456"), companyNumberKey("SC123456"));
  assert.equal(nameKey("  Northgate   Security LTD "), nameKey("northgate security ltd"));
  assert.notEqual(nameKey("Northgate Security"), nameKey("Northgate Security Ltd"));
});

test("creating a company needs a plan, an address and a valid owner email", () => {
  assert.equal(createCompanySchema.safeParse({ details: good, slug: "northgate", plan: "standard", ownerEmail: "Owner@Northgate.example" }).data.ownerEmail, "owner@northgate.example");
  assert.equal(createCompanySchema.safeParse({ details: good, slug: "northgate", plan: "free-forever" }).success, false);
  assert.equal(createCompanySchema.safeParse({ details: good, slug: "northgate", plan: "standard", ownerEmail: "not-an-email" }).success, false);
});

test("owner invitation state comes from its dates", () => {
  const now = Date.parse("2026-12-21T12:00:00Z");
  const base = { accepted_at: null, revoked_at: null, expires_at: "2026-12-25T00:00:00Z" };
  assert.equal(ownerInviteState(null, now), "none");
  assert.equal(ownerInviteState(base, now), "pending");
  assert.equal(ownerInviteState({ ...base, expires_at: "2026-12-20T00:00:00Z" }, now), "expired");
  assert.equal(ownerInviteState({ ...base, revoked_at: "2026-12-21T00:00:00Z" }, now), "revoked");
  assert.equal(ownerInviteState({ ...base, accepted_at: "2026-12-21T00:00:00Z", expires_at: "2026-12-20T00:00:00Z" }, now), "accepted");
});

test("only owners of the console can create or change companies and invite owners; support and read-only cannot", () => {
  for (const action of ["platform.createCompany", "platform.updateCompany", "platform.inviteOwner", "platform.revokeOwnerInvite"]) {
    assert.equal(actionPermission[action], "manage_companies", action);
    assert.equal(mayRun("owner", action), true, action);
    assert.equal(mayRun("support", action), false, action);
    assert.equal(mayRun("read_only", action), false, action);
  }
});

test("company creation runs only behind the platform gate, checks duplicates first and is atomic", () => {
  const source = read("src/server/platform.ts");
  assert.match(source, /const admin = await requirePlatformAdmin\(headers\);\s*if \(!\(action in actionPermission\)\)/);
  const create = source.slice(source.indexOf('case "platform.createCompany"'), source.indexOf('case "platform.updateCompany"'));
  assert.match(create, /await write\(\)/);
  assert.ok(create.indexOf("duplicateOf") < create.indexOf("platform_create_company"));
  assert.match(create, /DUPLICATE_COMPANY/);
  assert.doesNotMatch(create, /from\("organizations"\)\.insert/, "the company is created by the database function, in one transaction");
  // The invitation link is never stored, only its hash.
  assert.doesNotMatch(source, /token:\s*token[,}]/);
});

test("the owner invitation email names the company, carries one link and never a password", () => {
  const mail = renderTemplate("ownerInvitation", { name: "Alex", company: "Northgate <b>Security</b>", url: "https://app.vardren.example/invite#abc", expires: "2026-12-28T00:00:00Z" }, { organizationName: "Vardren", origin: null, platform: true });
  assert.match(mail.subject, /Activate Northgate/);
  assert.ok(!mail.html.includes("<b>Security</b>"), "company name is escaped");
  assert.match(mail.text, /https:\/\/app\.vardren\.example\/invite#abc/);
  assert.match(mail.text, /single-use/);
  assert.doesNotMatch(mail.text, /temporary password:|password:/i);
});

test("accepting an owner invitation activates the company, and only an owner invitation does", () => {
  const route = read("src/app/api/invitations/route.ts");
  assert.match(route, /kind\?:string\}\)\.kind==="owner"/);
  assert.match(route, /owner_activated_at/);
});

test("the migration is additive and keeps the table out of browsers' reach", () => {
  const sql = read("supabase/migrations/20261221011000_company_accounts.sql");
  assert.doesNotMatch(sql, /\bdrop\b|\btruncate\b|\bdelete from\b/i);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.organization_accounts from public, anon, authenticated/);
  assert.match(sql, /revoke all on function public\.platform_create_company/);
});
