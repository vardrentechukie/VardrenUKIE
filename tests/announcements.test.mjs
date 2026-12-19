import test from "node:test";
import assert from "node:assert/strict";
import { announcementVisible, announcementStatus, dismissible, cleanAnnouncementText } from "../src/domain/platform/announcements.ts";

const now = Date.parse("2026-12-19T12:00:00Z");
const base = { id: "a", title: "t", body: "b", severity: "info", audience_all: true, organization_ids: [], starts_at: "2026-12-19T00:00:00Z", ends_at: null, withdrawn_at: null };
test("an announcement shows only inside its window, and never once withdrawn", () => {
  assert.equal(announcementVisible(base, "org-1", now), true);
  assert.equal(announcementVisible({ ...base, starts_at: "2026-12-20T00:00:00Z" }, "org-1", now), false);
  assert.equal(announcementVisible({ ...base, ends_at: "2026-12-19T12:00:00Z" }, "org-1", now), false, "ends exactly now");
  assert.equal(announcementVisible({ ...base, ends_at: "2026-12-19T13:00:00Z" }, "org-1", now), true);
  assert.equal(announcementVisible({ ...base, withdrawn_at: "2026-12-19T01:00:00Z" }, "org-1", now), false);
});
test("a targeted announcement reaches only the companies named", () => {
  const targeted = { ...base, audience_all: false, organization_ids: ["org-2"] };
  assert.equal(announcementVisible(targeted, "org-1", now), false);
  assert.equal(announcementVisible(targeted, "org-2", now), true);
  assert.equal(announcementVisible({ ...targeted, organization_ids: [] }, "org-2", now), false, "an empty target list is never everyone");
});
test("only critical notices are impossible to dismiss", () => {
  assert.equal(dismissible("critical"), false);
  assert.equal(dismissible("warning"), true);
  assert.equal(dismissible("info"), true);
});
test("status and text cleaning", () => {
  assert.equal(announcementStatus({ ...base, starts_at: "2026-12-20T00:00:00Z" }, now), "scheduled");
  assert.equal(announcementStatus(base, now), "live");
  assert.equal(announcementStatus({ ...base, ends_at: "2026-12-19T01:00:00Z" }, now), "ended");
  assert.equal(announcementStatus({ ...base, withdrawn_at: "2026-12-19T01:00:00Z" }, now), "withdrawn");
  assert.equal(cleanAnnouncementText("  Hello\u0000 world\nline two\u0007 "), "Hello world\nline two");
});
