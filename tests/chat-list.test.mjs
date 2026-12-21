import test from "node:test";
import assert from "node:assert/strict";
import { categoryOf, categoryCounts, matches, ordered, isMuted, muteUntil, MUTE_FOREVER } from "../src/domain/chat-list.ts";
import { pushWanted } from "../src/domain/chat.ts";

const ch = (over = {}) => ({ id: "c" + Math.random(), kind: "group", name: "Alpha", unread: 0, lastAt: null, pinned: false, archived: false, mutedUntil: null, ...over });

test("every kind of conversation sits in exactly one category", () => {
  assert.equal(categoryOf({ kind: "direct" }), "direct");
  assert.equal(categoryOf({ kind: "group" }), "teams");
  assert.equal(categoryOf({ kind: "regional" }), "teams");
  assert.equal(categoryOf({ kind: "site" }), "sites");
  assert.equal(categoryOf({ kind: "incident" }), "incidents");
  assert.equal(categoryOf({ kind: "announcement" }), "announcements");
  assert.equal(categoryOf({ kind: "client" }), "support");
});

test("filters: unread, category and archived are separate views", () => {
  const read = ch({ kind: "site" }), unread = ch({ kind: "direct", unread: 2 }), archived = ch({ kind: "direct", unread: 1, archived: true });
  assert.equal(matches(read, "all", false), true);
  assert.equal(matches(archived, "all", false), false, "archived stays out of the inbox");
  assert.equal(matches(archived, "all", true), true);
  assert.equal(matches(unread, "unread", false), true);
  assert.equal(matches(read, "unread", false), false);
  assert.equal(matches(read, "sites", false), true);
  assert.equal(matches(read, "direct", false), false);
});

test("ordering: pinned first, then newest activity, then name", () => {
  const list = ordered([
    ch({ name: "Old", lastAt: "2026-12-01T10:00:00Z" }), ch({ name: "New", lastAt: "2026-12-20T10:00:00Z" }),
    ch({ name: "Pinned old", pinned: true, lastAt: "2026-11-01T10:00:00Z" }), ch({ name: "Empty B" }), ch({ name: "Empty A" }),
  ]);
  assert.deepEqual(list.map((item) => item.name), ["Pinned old", "New", "Old", "Empty A", "Empty B"]);
});

test("category counts hide Control and Support while empty and ignore muted and archived unread", () => {
  const now = Date.parse("2026-12-21T12:00:00Z");
  const rows = categoryCounts([
    ch({ kind: "direct", unread: 3 }), ch({ kind: "direct", unread: 5, mutedUntil: "2026-12-22T00:00:00Z" }), ch({ kind: "site", unread: 4, archived: true }),
  ], now);
  const ids = rows.map((row) => row.id);
  assert.ok(!ids.includes("control") && !ids.includes("support"));
  assert.equal(rows.find((row) => row.id === "direct").unread, 3, "muted unread does not add to the badge");
  assert.equal(rows.find((row) => row.id === "sites").count, 0, "archived is not counted in the inbox");
  const withSupport = categoryCounts([ch({ kind: "client" })], now).map((row) => row.id);
  assert.ok(withSupport.includes("support"));
});

test("mute windows expire and never apply to critical messages, alerts or broadcasts", () => {
  const now = Date.parse("2026-12-21T12:00:00Z");
  assert.equal(isMuted({ mutedUntil: "2026-12-21T13:00:00Z" }, now), true);
  assert.equal(isMuted({ mutedUntil: "2026-12-21T11:00:00Z" }, now), false);
  assert.equal(isMuted({ mutedUntil: null }, now), false);
  assert.equal(muteUntil("hour", now), "2026-12-21T13:00:00.000Z");
  assert.equal(muteUntil("always", now), MUTE_FOREVER);
  assert.equal(muteUntil("nonsense", now), null);
  const future = "2026-12-21T13:00:00Z";
  assert.equal(pushWanted("all", { priority: "urgent", kind: "message", mentioned: true }, future, now), false);
  assert.equal(pushWanted("all", { priority: "urgent", kind: "message", mentioned: true }, "2026-12-21T11:00:00Z", now), true);
  assert.equal(pushWanted("none", { priority: "critical", kind: "message", mentioned: false }, future, now), true);
  assert.equal(pushWanted("none", { priority: "normal", kind: "alert", mentioned: false }, future, now), true);
  assert.equal(pushWanted("none", { priority: "normal", kind: "broadcast", mentioned: false }, future, now), true);
});
