import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fakeDb } from "../support/fake-db.mjs";

/**
 * Conversation preferences (pin, archive, mute) and the details panel go through the same access rules as reading.
 * A person can only change their own settings, only on conversations they may read, and never see another company's.
 */
const { chatAction } = await import("../../src/server/chat.ts");
const { roles } = await import("../../src/config/roles.ts");
const { adminSettingsSchema } = await import("../../src/domain/admin.ts");

const A = randomUUID(), B = randomUUID(), me = randomUUID(), colleague = randomUUID(), outsider = randomUUID();
const channel = (org, kind, name, extra = {}) => ({ id: randomUUID(), organization_id: org, kind, access: "organisation", posting: "all", name, site_id: null, restricted: false, archived_at: null, last_seq: 0, created_at: new Date().toISOString(), ...extra });
const shared = channel(A, "regional", "North");
const mine = channel(A, "group", "Mine", { access: "members" });
const notMine = channel(A, "group", "Someone else's", { access: "members" });
const restricted = channel(A, "regional", "Managers", { restricted: true });
const otherCompany = channel(B, "regional", "COMPANY-B-PRIVATE");

function setup(roleId = "security-officer") {
  const db = fakeDb({
    chat_channels: [shared, mine, notMine, restricted, otherCompany],
    chat_members: [
      { organization_id: A, channel_id: mine.id, member_kind: "staff", user_id: me, role: "member", notify: "all", left_at: null },
      { organization_id: A, channel_id: mine.id, member_kind: "staff", user_id: colleague, role: "member", notify: "all", left_at: null },
      { organization_id: A, channel_id: notMine.id, member_kind: "staff", user_id: colleague, role: "member", notify: "all", left_at: null },
    ],
    organization_members: [{ organization_id: A, user_id: me, disabled: false, role: "officer", site_ids: [] }, { organization_id: A, user_id: colleague, disabled: false, role: "officer", site_ids: [] }, { organization_id: B, user_id: outsider, disabled: false, role: "officer", site_ids: [] }],
    profiles: [{ id: me, full_name: "Me" }, { id: colleague, full_name: "Colleague" }, { id: outsider, full_name: "COMPANY-B-PERSON" }],
    chat_messages: [], chat_pins: [], chat_reactions: [], chat_message_revisions: [], chat_reads: [], audit_events: [],
  });
  globalThis.__vardrenTestDb = db;
  const capabilities = roles.find((role) => role.id === roleId).caps;
  const ctx = {
    db, user: { id: me, name: "Me", email: "me@example.invalid" }, organization: { id: A, name: "Company A", slug: "company-a" },
    officer: { id: me, name: "Me", collarNumber: "", siaLicence: "", organisationId: A, role: "officer", capabilities, roleId, qualifications: [] },
    support: null, sites: [], capabilities, settings: adminSettingsSchema.parse({}), roleId, sessionId: randomUUID(),
  };
  return { db, ctx };
}
async function refused(promise) { try { await promise; return null; } catch (error) { return error.status ?? 500; } }
const row = (db, channelId) => db.store.tables.chat_members.find((item) => item.channel_id === channelId && item.user_id === me);

test("pin, archive and mute are saved on the person's own row and never touch anyone else's", async () => {
  const { db, ctx } = setup();
  const until = new Date(Date.now() + 3_600_000).toISOString();
  await chatAction(ctx, "chat.prefs", { channelId: mine.id, pinned: true, archived: true, mutedUntil: until });
  assert.ok(row(db, mine.id).pinned_at && row(db, mine.id).archived_at);
  assert.equal(row(db, mine.id).muted_until, until);
  const other = db.store.tables.chat_members.find((item) => item.channel_id === mine.id && item.user_id === colleague);
  assert.equal(other.pinned_at, undefined, "a colleague's settings are unchanged");
  await chatAction(ctx, "chat.prefs", { channelId: mine.id, pinned: false, mutedUntil: null });
  assert.equal(row(db, mine.id).pinned_at, null);
  assert.equal(row(db, mine.id).muted_until, null);
});

test("a shared channel gets a personal row on first use, so pinning works without joining anything", async () => {
  const { db, ctx } = setup();
  await chatAction(ctx, "chat.prefs", { channelId: shared.id, pinned: true });
  assert.ok(row(db, shared.id).pinned_at);
  assert.equal(row(db, shared.id).role, "member");
});

test("preferences are refused on conversations the person cannot read", async () => {
  const { ctx } = setup();
  assert.equal(await refused(chatAction(ctx, "chat.prefs", { channelId: notMine.id, pinned: true })), 403, "someone else's private group");
  assert.equal(await refused(chatAction(ctx, "chat.prefs", { channelId: restricted.id, pinned: true })), 403, "restricted channel for non-leads");
  assert.equal(await refused(chatAction(ctx, "chat.prefs", { channelId: otherCompany.id, pinned: true })), 404, "another company's channel");
  assert.equal(await refused(chatAction(ctx, "chat.prefs", { channelId: mine.id })), 400, "nothing to change");
});

test("the channel list reports the person's own pin, archive and mute state", async () => {
  const { ctx } = setup();
  await chatAction(ctx, "chat.prefs", { channelId: mine.id, pinned: true, archived: true });
  const list = await chatAction(ctx, "chat.channels", null);
  const found = list.find((item) => item.id === mine.id);
  assert.equal(found.pinned, true);
  assert.equal(found.archived, true);
  assert.equal(list.some((item) => item.id === notMine.id || item.id === otherCompany.id || item.id === restricted.id), false);
});

test("details show only people and files of a conversation the person can read, and nothing from another company", async () => {
  const { ctx } = setup();
  const details = await chatAction(ctx, "chat.details", { channelId: mine.id });
  assert.deepEqual(details.members.map((member) => member.name).sort(), ["Colleague", "Me"]);
  assert.equal(JSON.stringify(details).includes("COMPANY-B"), false);
  assert.equal(await refused(chatAction(ctx, "chat.details", { channelId: notMine.id })), 403);
  assert.equal(await refused(chatAction(ctx, "chat.details", { channelId: otherCompany.id })), 404);
});
