import test from "node:test";
import assert from "node:assert/strict";
import { slugify, suggestSiteCode, passwordChecks, emailProblem } from "../src/domain/auth-steps.ts";

test("company addresses are suggested from the name",()=>{assert.equal(slugify("Northgate Security Ltd."),"northgate-security-ltd");assert.equal(slugify("  Tide & Co  "),"tide-and-co");assert.equal(slugify("Café Événements"),"cafe-evenements");assert.match(slugify("x".repeat(80)),/^x{60}$/);});
test("site codes are suggested from the site name",()=>{assert.equal(suggestSiteCode("Glasgow Central Station"),"GCS");assert.equal(suggestSiteCode("Headquarters"),"HEAD");assert.equal(suggestSiteCode(""),"");assert.match(suggestSiteCode("Hampden Park"),/^[A-Z0-9-]{2,12}$/);});
test("password checklist",()=>{assert.deepEqual(passwordChecks("short","short").map((c)=>c.ok),[false,true,true]);assert.deepEqual(passwordChecks("long enough pass","nope").map((c)=>c.ok),[true,true,false]);assert.equal(passwordChecks("x").length,2);});
test("email check",()=>{assert.equal(emailProblem(" a@b.co "),null);assert.ok(emailProblem("a@b"));assert.ok(emailProblem(""));});
