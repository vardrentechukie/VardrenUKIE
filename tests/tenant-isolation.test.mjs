import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const walk = (dir) => readdirSync(dir).flatMap((name) => { const full = join(dir, name); return statSync(full).isDirectory() ? walk(full) : [full]; });
const sourceFiles = walk(join(root, "src")).filter((file) => /\.(ts|tsx)$/.test(file));
const migrations = readdirSync(join(root, "supabase/migrations")).filter((name) => name.endsWith(".sql")).map((name) => [name, readFileSync(join(root, "supabase/migrations", name), "utf8")]);
const allSql = migrations.map(([, sql]) => sql).join("\n");

const orgTables = ["audit_events", "organization_profiles", "chat_channels", "chat_clients", "chat_settings", "communication_reads", "document_versions", "emergency_alerts", "escalation_notices", "evidence_custody_events", "evidence_items", "evidence_shares", "form_submissions", "incidents", "notebook_entries", "operational_records", "vardren_integration_secrets", "organization_members", "organization_settings", "push_subscriptions", "record_links", "record_registry", "reference_sequences", "retention_review_runs", "shifts", "sites", "chat_messages", "tenant_brand_assets", "tenant_brand_audit", "tenant_brand_versions", "tenant_entitlements", "tenant_reference_formats", "chat_members", "chat_message_revisions", "chat_pins", "chat_reactions", "chat_reads"];
// Lookups by an unguessable token (the link itself is the credential); the organisation then comes from the row, never from the caller.
const tokenLookups = [/statement_approvals"\)\.select\([^)]*\)\.eq\("token_hash"/, /organization_invites"\)\.select\("\*"\)\.eq\("token_hash"/];

test("every query on a tenant table names its organisation (or is an unguessable-token lookup)", () => {
  const problems = [];
  for (const file of sourceFiles) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/\.from\(\s*["']([a-z_]+)["']\s*\)/g)) {
      if (!orgTables.includes(match[1])) continue;
      const semicolon = text.indexOf(";", match.index + match[0].length);
      const chunk = text.slice(match.index, Math.min(semicolon > 0 ? semicolon : match.index + 900, match.index + 900));
      const near = text.slice(Math.max(0, match.index - 250), match.index + 900);
      const scoped = chunk.includes("organization_id") || (chunk.includes(".insert(") && near.includes("organization_id"));
      if (scoped || tokenLookups.some((pattern) => pattern.test(chunk))) continue;
      problems.push(`${file.replace(root, "")}: ${match[1]}: ${chunk.slice(0, 90).replace(/\n/g, " ")}`);
    }
  }
  // Two known, reviewed exceptions: removing a push endpoint the user themself owns, and a notification fan-out whose insert rows each carry organization_id.
  const unexpected = problems.filter((line) => !/push_subscriptions"\)\.delete\(\)\.eq\("endpoint", body\.endpoint\)\.eq\("user_id"/.test(line) && !/notifications\.ts: operational_records/.test(line));
  assert.deepEqual(unexpected, []);
});

test("every table ever created has row level security turned on", () => {
  for (const match of allSql.matchAll(/create table (?:if not exists )?public\.([a-z_]+)/gi)) {
    const enabled = [...allSql.matchAll(/alter table ([^;]*?) enable row level security/gi)].some((statement) => new RegExp(`public\\.${match[1]}\\b`).test(statement[1]));
    const looped = [...allSql.matchAll(/foreach\s+\w+\s+in array array\[([^\]]*)\][\s\S]{0,200}?enable row level security/gi)].some((loop) => loop[1].includes(`'${match[1]}'`));
    assert.ok(enabled || looped, `RLS missing for ${match[1]}`);
  }
});

test("the isolation migration ties every child row to its parent's organisation", () => {
  const sql = readFileSync(join(root, "supabase/migrations/20261214020000_tenant_isolation.sql"), "utf8");
  for (const name of ["chat_members_org_channel_fk", "chat_members_org_client_fk", "chat_reads_org_channel_fk", "chat_pins_org_message_fk", "chat_reactions_org_message_fk", "chat_revisions_org_message_fk", "chat_channels_org_site_fk", "chat_messages_org_reply_fk", "document_versions_org_document_fk", "statement_approvals_org_submission_fk"]) assert.match(sql, new RegExp(name), name);
  for (const table of ["incidents", "shifts", "operational_records", "notebook_entries", "form_submissions", "evidence_items", "evidence_custody_events", "evidence_shares", "emergency_alerts", "chat_channels", "chat_messages", "chat_members"]) assert.match(sql, new RegExp(`tenant_people_[a-z_]+ before insert or update on public\\.${table} `), table);
  assert.match(sql, /tenant_member_sites/);
  assert.doesNotMatch(sql, /grant [^;]*to (anon|authenticated|public)/i);
});

test("the organisation comes from the signed-in session, never from the request body", () => {
  const checked = ["src/server/workspace.ts", "src/server/chat.ts", "src/server/brand.ts", "src/server/administration.ts", "src/server/evidence.ts"];
  for (const file of checked) {
    const text = readFileSync(join(root, file), "utf8");
    assert.doesNotMatch(text, /body\.organi[sz]ationId/, file);
    assert.doesNotMatch(text, /input\.organi[sz]ationId/, file);
  }
  const context = readFileSync(join(root, "src/server/context.ts"), "utf8");
  assert.match(context, /You do not belong to this organization/);
  assert.match(context, /available\.find\(\(item\) => item\.id === organizationId\)/);
});

test("stored files are always under the owning organisation's folder and checked before a link is made", () => {
  for (const file of ["src/server/evidence.ts", "src/server/chat.ts", "src/server/workspace.ts"]) {
    const text = readFileSync(join(root, file), "utf8");
    for (const match of text.matchAll(/createSignedUrl\(|\.download\(/g)) {
      const before = text.slice(Math.max(0, match.index - 700), match.index);
      assert.match(before, /organization\.id\s*\+\s*"\//, `${file}: a storage read without an organisation path check`);
    }
  }
  for (const file of ["src/app/api/documents/upload/route.ts", "src/app/api/communications/attachment/route.ts", "src/app/api/chat/attachment/route.ts", "src/app/api/brand/asset/route.ts"]) {
    assert.match(readFileSync(join(root, file), "utf8"), /organization\.id\s*(\+|\})|organization\.id\}/, file);
  }
  assert.match(readFileSync(join(root, "src/server/staged-upload.ts"), "utf8"), /stagingPrefix\(ctx\)/);
});

test("realtime topics are bound to the organisation by a server secret", () => {
  const signal = readFileSync(join(root, "src/server/chat-signal.ts"), "utf8");
  assert.match(signal, /\$\{organizationId\}:\$\{target\.kind\}:\$\{target\.id\}/);
});

test("a public brand lookup never replaces the signed-in organisation's brand, and sign-out or an organisation change clears it", () => {
  const store = readFileSync(join(root, "src/lib/brand-store.ts"), "utf8");
  assert.match(store, /if \(signedInSlug\) return;[^\n]*\n[^\n]*state = \{ brand: body\.brand/);
  assert.match(store, /export function clearSignedInBrand/);
  const api = readFileSync(join(root, "src/services/api/index.ts"), "utf8");
  assert.match(api, /signOut\(\)[\s\S]{0,300}clearSignedInBrand\(\)/);
  assert.equal((api.match(/clearSignedInBrand\(\)/g) ?? []).length >= 3, true);
});

test("brand assets are served only from the owning organisation's folder", () => {
  const route = readFileSync(join(root, "src/app/api/brand/asset/route.ts"), "utf8");
  assert.match(route, /asset\.path\.startsWith\(asset\.organization_id \+ "\/brand\/"\)/);
});

test("a company's address decides its brand and its workspace; nothing remembered by the browser does", () => {
  const address = readFileSync(join(root, "src/domain/tenant-address.ts"), "utf8");
  for (const name of ["api", "prototype", "client", "invite", "auth", "statement", "design-system", "contact", "platform", "security"]) assert.match(address, new RegExp(`"${name}"`), `${name} must be reserved`);
  assert.match(readFileSync(join(root, "src/app/[org]/[[...app]]/page.tsx"), "utf8"), /if \(!isCompanyAddress\(org\)\) notFound\(\)/);
  const runtime = readFileSync(join(root, "src/components/brand/brand-runtime.tsx"), "utf8");
  assert.match(runtime, /companyFromLocation\(location\.pathname, location\.search\)/);
  assert.doesNotMatch(runtime, /localStorage/);
  assert.doesNotMatch(readFileSync(join(root, "src/lib/brand-store.ts"), "utf8"), /vardren\.brand\.org/);
  const api = readFileSync(join(root, "src/services/api/index.ts"), "utf8");
  assert.match(api, /does not have access to that company/);
  // Every top-level route folder must be reserved, otherwise a company could claim its name.
  const folders = readdirSync(join(root, "src/app")).filter((name) => statSync(join(root, "src/app", name)).isDirectory() && !/^[(\[_]/.test(name));
  for (const folder of folders) assert.match(address, new RegExp(`"${folder}"`), `route /${folder} is not reserved`);
});
test("new organisations cannot take a reserved or invalid company address", () => { assert.match(readFileSync(join(root, "src/server/workspace.ts"), "utf8"), /isCompanyAddress\(body\.slug\)/); });

test("the Platform Console is narrow: admin-only, step-up on every change, audited, counts only, and suspension is enforced", () => {
  const platform = readFileSync(join(root, "src/server/platform.ts"), "utf8");
  assert.match(platform, /PLATFORM_ADMIN_EMAILS/);
  assert.match(platform, /throw new HttpError\(404, "Not found\."\)/);
  assert.match(platform, /twoFactorEnabled/);
  for (const action of ["createCompany", "setPlan", "suspend", "restore"]) {
    const start = platform.indexOf(`case "platform.${action}"`);
    const body = platform.slice(start, platform.indexOf("case ", start + 10));
    assert.match(body, /await write\(\)/, `${action} must need a fresh PIN`);
    assert.match(body, /await record\(db, admin/, `${action} must be audited`);
  }
  // It may count a company's data but never read its records, people or messages.
  for (const table of ["incidents", "chat_messages", "notebook_entries", "evidence_items", "profiles", "form_submissions"]) assert.doesNotMatch(platform, new RegExp(`from\\("${table}"\\)`), table);
  const sql = readFileSync(join(root, "supabase/migrations/20261214030000_platform_console.sql"), "utf8");
  assert.match(sql, /platform_audit_immutable/);
  assert.doesNotMatch(sql, /grant [^;]*to (anon|authenticated|public)/i);
  const context = readFileSync(join(root, "src/server/context.ts"), "utf8");
  assert.match(context, /organization\.suspended_at\) throw new HttpError\(403/);
  assert.match(readFileSync(join(root, "src/app/api/client-chat/route.ts"), "utf8"), /suspended_at/);
  assert.match(readFileSync(join(root, "src/domain/tenant-address.ts"), "utf8"), /"platform"/);
});

test("remote support is one-time, short, single-person, labelled and ends by itself", () => {
  const platform = readFileSync(join(root, "src/server/platform.ts"), "utf8");
  assert.match(platform, /randomInt/); assert.match(platform, /code_hash: createHash\("sha256"\)/);
  assert.match(platform, /\.is\("redeemed_at", null\)\.is\("revoked_at", null\)/);       // single use, decided by one atomic update
  assert.match(platform, /twoFactorEnabled/);                                            // redeemer needs two-step sign-in
  assert.match(platform, /already belongs to that company/);                              // never overlays a real member
  const context = readFileSync(join(root, "src/server/context.ts"), "utf8");
  assert.match(context, /SUPPORT_ENDED/); assert.match(context, /\[Vardren support\]/);
  const sql = readFileSync(join(root, "supabase/migrations/20261214040000_support_access.sql"), "utf8");
  assert.match(sql, /session_minutes between 15 and 240/); assert.doesNotMatch(sql, /grant [^;]*to (anon|authenticated|public)/i);
  assert.doesNotMatch(readFileSync(join(root, "src/server/platform.ts"), "utf8"), /password|pin\s*=\s*["'0-9]/i);
});
