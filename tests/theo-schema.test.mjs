import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The Theo migration is read as text; the isolation test in tests/tenant-isolation.test.mjs also covers row level security for every table.
const sql = readFileSync("supabase/migrations/20261218050000_theo_core.sql", "utf8");
const down = readFileSync("supabase/migrations-down/20261218050000_theo_core.down.sql", "utf8");
const tables = ["theo_conversations", "theo_messages", "theo_tool_calls", "theo_actions", "theo_usage"];

test("every Theo table is company-scoped, has row level security and is reachable only by the service role", () => {
  for (const table of tables) {
    assert.match(sql, new RegExp(`create table public\\.${table} \\(`));
    const block = sql.slice(sql.indexOf(`create table public.${table} (`), sql.indexOf(");", sql.indexOf(`create table public.${table} (`)));
    assert.match(block, /organization_id uuid not null/, table);
    assert.match(sql, new RegExp(`'${table}'`), `${table} is in the row level security loop`);
  }
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.%I from public, anon, authenticated/);
  assert.doesNotMatch(sql, /grant [^;]*to (anon|authenticated|public)/i);
});

test("children are tied to their conversation's company and a decided action can never be rewritten", () => {
  assert.equal([...sql.matchAll(/foreign key \(conversation_id, organization_id\) references public\.theo_conversations \(id, organization_id\)/g)].length, 3);
  assert.match(sql, /theo_actions_guard/);
  assert.match(sql, /A decided Theo action cannot be changed/);
  assert.match(sql, /cannot be rewritten after it is proposed/);
});

test("the migration is additive and has a matching down script", () => {
  assert.doesNotMatch(sql, /drop table|truncate|delete from|alter table public\.(?!theo_|%I)/i);
  for (const table of tables) assert.match(down, new RegExp(`drop table if exists public\\.${table}`));
});

test("the per-company Theo switch migration is service-role only, reversible and non-destructive", () => {
  const up = readFileSync("supabase/migrations/20261219010000_theo_org_settings.sql", "utf8");
  const back = readFileSync("supabase/migrations-down/20261219010000_theo_org_settings.down.sql", "utf8");
  assert.match(up, /create table public\.theo_org_settings/);
  assert.match(up, /enable row level security/);
  assert.match(up, /revoke all on public\.theo_org_settings from public, anon, authenticated/);
  assert.match(up, /references public\.organizations\(id\)/);
  assert.doesNotMatch(up, /drop table|truncate|delete from|alter table public\.(?!theo_org_settings)/i);
  assert.match(back, /drop table if exists public\.theo_org_settings/);
});
