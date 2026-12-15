import test from "node:test";
import assert from "node:assert/strict";
import { workedMinutes, clockOutProblem, summariseAttendance, periodWeeks, distanceMetres } from "../src/domain/attendance.ts";

test("worked minutes subtract the break",()=>assert.equal(workedMinutes({clockIn:"2026-12-01T07:00:00Z",clockOut:"2026-12-01T19:00:00Z",breakMinutes:60}),660));
test("overnight shifts count across midnight",()=>assert.equal(workedMinutes({clockIn:"2026-12-01T19:00:00Z",clockOut:"2026-12-02T07:00:00Z"}),720));
test("incomplete, reversed or over-long attendance is not counted",()=>{
  assert.equal(workedMinutes({clockIn:"2026-12-01T07:00:00Z"}),null);
  assert.equal(workedMinutes({clockIn:"2026-12-01T07:00:00Z",clockOut:"2026-12-01T06:00:00Z"}),null);
  assert.equal(workedMinutes({clockIn:"2026-12-01T07:00:00Z",clockOut:"2026-12-02T08:00:00Z"}),null);
});
test("clock-out checks",()=>{
  assert.equal(clockOutProblem("2026-12-01T07:00:00Z","2026-12-01T15:00:00Z",30),null);
  assert.match(clockOutProblem("2026-12-01T07:00:00Z","2026-12-01T06:00:00Z",0),/after clock-in/);
  assert.match(clockOutProblem("2026-12-01T07:00:00Z","2026-12-01T08:00:00Z",90),/break/);
  assert.match(clockOutProblem("2026-12-01T07:00:00Z","2026-12-02T08:00:00Z",0),/24 hours/);
});
test("period weeks round up",()=>{assert.equal(periodWeeks("2026-12-01","2026-12-07"),1);assert.equal(periodWeeks("2026-12-01","2026-12-14"),2);assert.equal(periodWeeks("2026-12-01","2026-12-31"),5);});
test("timesheet totals and overtime above contracted hours",()=>{
  const entries=[1,2,3,4].map((d)=>({date:`2026-12-0${d}`,clockIn:`2026-12-0${d}T07:00:00Z`,clockOut:`2026-12-0${d}T19:00:00Z`,breakMinutes:60}));
  const out=summariseAttendance([...entries,{date:"2026-12-09",clockIn:"2026-12-09T07:00:00Z",clockOut:"2026-12-09T08:00:00Z"},{date:"2026-12-05",clockIn:"2026-12-05T07:00:00Z"}],{contractedHoursPerWeek:40,periodStart:"2026-12-01",periodEnd:"2026-12-07"});
  assert.deepEqual(out,{hours:44,overtimeHours:4,entries:4,skipped:1});
});
test("no contracted hours means no automatic overtime",()=>assert.equal(summariseAttendance([{date:"2026-12-01",clockIn:"2026-12-01T00:00:00Z",clockOut:"2026-12-01T23:00:00Z"}],{contractedHoursPerWeek:null,periodStart:"2026-12-01",periodEnd:"2026-12-07"}).overtimeHours,0));
test("distance between two points",()=>{assert.equal(distanceMetres({lat:55.8642,lng:-4.2518},{lat:55.8642,lng:-4.2518}),0);const d=distanceMetres({lat:55.8642,lng:-4.2518},{lat:55.9533,lng:-3.1883});assert.ok(d>66000&&d<68000);});
