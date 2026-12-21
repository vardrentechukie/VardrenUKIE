import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(`src/components/${file}.tsx`, "utf8");
const company = read("company/shell");
const officer = read("officer/shell");
const header = read("company/workspace-header");
const nav = read("company/navigation");
const home = read("officer/home");

test("company and officer share the responsive workspace frame and navigation components", () => {
  for (const source of [company, officer]) {
    assert.match(source, /app-wash flex h-dvh/);
    assert.match(source, /<WorkspaceHeader /);
    assert.match(source, /<Sidebar /);
    assert.match(source, /overflow-y-auto pb-\[calc\(var\(--bottom-nav-h\)/);
  }
  assert.match(officer, /<WorkspaceMobileBar tabs=/);
  assert.match(nav, /return <WorkspaceMobileBar tabs=\{tabs\}/);
  assert.match(officer, /officerNavigation=\{rail\}/);
  assert.match(nav, /!officerNavigation && \(admin \|\| platformAdmin\)/);
  assert.match(header, /officer \? \[\] : quickFor\(data\)/);
  assert.match(header, /!officer && <button type="button" onClick=\{onSearch\}/);
});

test("officer navigation respects authorised paths and preserves the separate workspace", () => {
  assert.doesNotMatch(officer, /<CompanySearch|<TheoBubble|<MenuSheet|<NewSheet|href="\/admin"/);
  assert.match(officer, /set.has\("communications\/messages"\)/);
  for (const section of ["incidents", "occurrence", "notebook", "statements"]) {
    assert.match(officer, new RegExp(`companyHref\\(set, "operations", "${section}"\\)`));
  }
  assert.match(header, /officer \? "\/officer\/profile"/);
  assert.match(header, /officer \? "\/officer\/home"/);
  assert.match(header, /useTheme\(\)/);
});

test("frontline Today uses the same visual language without removing attendance and booking safeguards", () => {
  assert.match(home, /rounded-\[28px\] bg-tint-amber/);
  assert.match(home, /<OfficerShortcutCard/);
  for (const source of [read("officer/operations"), read("officer/profile")]) assert.match(source, /<OfficerShortcutCard/);
  assert.match(read("officer/shortcut-card"), /rounded-\[24px\]/);
  assert.match(home, /attendance\.clockIn/);
  assert.match(home, /attendance\.clockOut/);
  assert.match(home, /att\.error \? /);
  assert.match(home, /Unpaid break \(minutes\)/);
});
