import test from "node:test";
import assert from "node:assert/strict";
import { normaliseCode, routeCheckpoints, matchScan, finishOutcome, scanLine } from "../src/domain/patrol.ts";

const cps=[
  {id:"a",name:"Loading bay",route:"RTE-0001",order:2,method:"QR code",code:"lb-01"},
  {id:"b",name:"Front door",route:"Night route",order:1,method:"NFC tag",code:"FD 01"},
  {id:"c",name:"Roof",route:"rte-0001",order:3,method:"Manual entry",code:null},
  {id:"d",name:"Car park",route:"Day route",order:1,method:"QR code",code:"CP-01"},
];
const route=routeCheckpoints(cps,{reference:"RTE-0001",name:"Night route"});
test("codes ignore case, spaces and URL wrapping",()=>{assert.equal(normaliseCode(" fd 01 "),"FD01");assert.equal(normaliseCode("https://vardren.app/p?c=lb-01"),"LB-01");assert.equal(normaliseCode("https://vardren.app/tag/lb-01"),"LB-01");});
test("route checkpoints match by reference or name, in order",()=>assert.deepEqual(route.map((cp)=>cp.id),["b","a","c"]));
test("a scan matches its checkpoint",()=>{const r=matchScan("LB-01",route,cps,[]);assert.equal(r.ok&&r.checkpoint.id,"a");});
test("duplicate, foreign and unknown codes are refused",()=>{
  assert.deepEqual(matchScan("lb-01",route,cps,[{checkpointId:"a"}]),{ok:false,reason:"duplicate"});
  assert.deepEqual(matchScan("CP-01",route,cps,[]),{ok:false,reason:"other-route"});
  assert.deepEqual(matchScan("nope",route,cps,[]),{ok:false,reason:"unknown"});
  assert.deepEqual(matchScan("  ",route,cps,[]),{ok:false,reason:"unknown"});
});
test("finishing reports missed checkpoints",()=>{
  assert.deepEqual(finishOutcome(route,[{checkpointId:"a"},{checkpointId:"b"},{checkpointId:"c"}]),{status:"completed",missed:[]});
  const out=finishOutcome(route,[{checkpointId:"b"}]);assert.equal(out.status,"exceptions");assert.deepEqual(out.missed.map((cp)=>cp.id),["a","c"]);
});
test("scan lines are readable",()=>assert.equal(scanLine({checkpointId:"a",checkpoint:"Loading bay",method:"QR code",at:"2026-12-01T22:00:00.000Z",lat:55.86421,lng:-4.25181,accuracy:8.4}),"Loading bay | QR code | 2026-12-01T22:00:00.000Z | 55.86421,-4.25181 ±8m"));
