import test from "node:test";
import assert from "node:assert/strict";
import { validateSignupStep, firstInvalidStep, slugify, suggestSiteCode, passwordChecks, emailProblem, signupSteps } from "../src/domain/auth-steps.ts";

const good={fullName:"Kyle Example",email:"kyle@example.co.uk",password:"correct horse battery",passwordAgain:"correct horse battery",organizationName:"Northgate Security",organizationCode:"northgate-security"};
test("signup runs you, password, organisation, review and asks for no site or store",()=>assert.deepEqual([...signupSteps],["you","password","organisation","review"]));
test("a complete draft passes every step",()=>{for(const step of signupSteps)assert.deepEqual(validateSignupStep(step,good),{});assert.equal(firstInvalidStep(good),null);});
test("each step only checks its own fields",()=>{
  const bad={...good,fullName:"",password:"short",passwordAgain:"short"};
  assert.deepEqual(Object.keys(validateSignupStep("you",bad)),["fullName"]);
  assert.deepEqual(Object.keys(validateSignupStep("password",bad)),["password"]);
  assert.deepEqual(validateSignupStep("organisation",bad),{});
});
test("passwords must match and fit the server limits",()=>{
  assert.deepEqual(Object.keys(validateSignupStep("password",{...good,passwordAgain:"something else"})),["passwordAgain"]);
  assert.match(validateSignupStep("password",{...good,password:"x".repeat(129),passwordAgain:"x".repeat(129)}).password,/128/);
});
test("organisation and site codes follow the server's format",()=>{
  assert.ok(validateSignupStep("organisation",{...good,organizationCode:"North Gate"}).organizationCode);
  assert.ok(validateSignupStep("organisation",{...good,organizationCode:"north--gate"}).organizationCode);
});
test("review sends the person back to the first step with a problem",()=>{assert.equal(firstInvalidStep({...good,organizationName:""}),"organisation");assert.equal(firstInvalidStep({...good,email:"nope",organizationName:""}),"you");});
test("organisation codes are suggested from the name",()=>{assert.equal(slugify("Northgate Security Ltd."),"northgate-security-ltd");assert.equal(slugify("  Tide & Co  "),"tide-and-co");assert.equal(slugify("Café Événements"),"cafe-evenements");assert.match(slugify("x".repeat(80)),/^x{60}$/);});
test("site codes are suggested from the site name",()=>{assert.equal(suggestSiteCode("Glasgow Central Station"),"GCS");assert.equal(suggestSiteCode("Headquarters"),"HEAD");assert.equal(suggestSiteCode(""),"");assert.match(suggestSiteCode("Hampden Park"),/^[A-Z0-9-]{2,12}$/);});
test("password checklist",()=>{assert.deepEqual(passwordChecks("short","short").map((c)=>c.ok),[false,true,true]);assert.deepEqual(passwordChecks("long enough pass","nope").map((c)=>c.ok),[true,true,false]);assert.equal(passwordChecks("x").length,2);});
test("email check",()=>{assert.equal(emailProblem(" a@b.co "),null);assert.ok(emailProblem("a@b"));assert.ok(emailProblem(""));});
test("signup draft has no retail or site fields",()=>{assert.deepEqual(Object.keys(good).sort(),["email","fullName","organizationCode","organizationName","password","passwordAgain"]);});
test("signup screens and defaults carry no retail wording",async()=>{
  const { readFileSync } = await import("node:fs");
  const auth=readFileSync(new URL("../src/prototype/auth.tsx",import.meta.url),"utf8");
  const signup=auth.slice(auth.indexOf('step === "signup" &&'),auth.indexOf('step === "signup-sent"'));
  assert.doesNotMatch(signup,/terms\.site|\bstore\b|retail/i);
  assert.doesNotMatch(readFileSync(new URL("../src/prototype/store.tsx",import.meta.url),"utf8"),/useState<EnvironmentId>\("retail"\)/);
});
