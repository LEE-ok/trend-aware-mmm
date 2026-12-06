import assert from "node:assert/strict";
import { test } from "node:test";
import { balanceAllocation, amountToUnits } from "../lib/allocation-balance.ts";
import { allocateCents, evaluateAllocation } from "../lib/simulator.ts";
import { allocationCsv, csvCell, decimalCents } from "../lib/export-csv.ts";
import { compatiblePlan, decodePlans } from "../lib/scenario-storage.ts";
const bounds = [{minUnits:500,maxUnits:6000},{minUnits:0,maxUnits:6000},{minUnits:0,maxUnits:6000},{minUnits:0,maxUnits:830},{minUnits:0,maxUnits:6000}];
const current = [2582,1321,961,108,5028], unlocked = [false,false,false,false,false];
const config = { datasetId:"demo", datasetName:"Demo", currency:"USD", weeks:13, budget:"16200000.00", channels:bounds.map((b,i)=>({id:["DM","SO","VIDTR","VIDDIG","SEM"][i],s0:(current[i]/100).toString(),bounded:["5.1","4.1","31.1","8.2","51.4"][i],...b})) };
const plan = { version:1,id:"a",name:"A",datasetId:"demo",currency:"USD",weeks:13,channelIds:config.channels.map(c=>c.id),budget:"100.01",shares:["5.1","4.1","31.1","8.2","51.5"],locked:[true,false,false,false,false],autoBalance:true,savedAt:"2026-11-29T12:00:00Z" };
const sum = a => a.reduce((s,v)=>s+v,0);

test("edited channel and locks remain exact, bounds and 100% hold",()=>{
  const locked=[false,true,false,false,false];
  const r=balanceAllocation(current,bounds,locked,{index:0,units:3000});
  assert.ok(r.ok); assert.equal(r.units[0],3000); assert.equal(r.units[1],1321); assert.equal(sum(r.units),10000);
  r.units.forEach((v,i)=>assert.ok(v>=bounds[i].minUnits && v<=bounds[i].maxUnits));
  assert.deepEqual(current,[2582,1321,961,108,5028]);
});
test("all locks, an impossible edit, and locked out-of-range values fail without mutation",()=>{
  assert.ok(balanceAllocation(current,bounds,current.map(()=>true)).ok);
  assert.equal(balanceAllocation([2000,2000,2000,2000,1000],bounds,current.map(()=>true)).ok,false);
  assert.equal(balanceAllocation(current,bounds,unlocked,{index:3,units:831}).ok,false);
  assert.equal(balanceAllocation(current,bounds,[true,false,false,false,false],{index:0,units:3000}).ok,false);
  assert.equal(balanceAllocation(current,bounds,[false,true,true,true,true],{index:0,units:6000}).ok,false);
  assert.equal(balanceAllocation([500,0,0,1000,8500],bounds,[false,false,false,true,false]).ok,false);
});
test("water filling handles zero weights, simultaneous caps and exact fixed bounds",()=>{
  const r=balanceAllocation([0,0,0],Array.from({length:3},()=>({minUnits:0,maxUnits:10000})),[false,false,false]);
  assert.deepEqual(r,{ok:true,units:[3334,3333,3333]});
  const capped=balanceAllocation([9000,900,100],[{minUnits:0,maxUnits:1000},{minUnits:0,maxUnits:1000},{minUnits:0,maxUnits:10000}],[false,false,false]);
  assert.deepEqual(capped,{ok:true,units:[1000,1000,8000]});
  const exact=balanceAllocation([0,0], [{minUnits:5000,maxUnits:5000},{minUnits:5000,maxUnits:5000}],[false,false]);
  assert.deepEqual(exact,{ok:true,units:[5000,5000]});
});
test("bounded Demo remains unchanged until explicit balancing",()=>{
  const demo=[510,410,3110,820,5140];
  assert.equal(sum(demo),9990);
  const r=balanceAllocation(demo,bounds,unlocked); assert.ok(r.ok); assert.equal(sum(r.units),10000);
  assert.deepEqual(demo,[510,410,3110,820,5140]);
});
test("balancing an already valid allocation is stable and does not move budgets",()=>{
  const r=balanceAllocation(current,bounds,unlocked); assert.deepEqual(r,{ok:true,units:current}); assert.notEqual(r.units,current);
  assert.deepEqual(balanceAllocation(r.units,bounds,unlocked),r);
  assert.deepEqual(balanceAllocation(current,bounds,unlocked,{index:0,units:current[0]}),r);
});
test("invalid arrays, units, bounds, infeasible minima and caps are rejected",()=>{
  for(const [values,bs,locks] of [[[],[],[]],[[NaN], [{minUnits:0,maxUnits:10000}],[false]],[[1.5],[{minUnits:0,maxUnits:10000}],[false]],[[10000],[{minUnits:5000,maxUnits:4000}],[false]],[[5000,5000],[{minUnits:6000,maxUnits:10000},{minUnits:6000,maxUnits:10000}],[false,false]],[[0],[{minUnits:0,maxUnits:9999}],[false]]]) assert.equal(balanceAllocation(values,bs,locks).ok,false);
  assert.equal(balanceAllocation(current,bounds,unlocked,{index:99,units:10}).ok,false);
});
test("1000 feasible random edits preserve locks, total, bounds and exact cent sums",()=>{
  let seed=13;
  const next=()=> { seed=(seed*1664525+1013904223)>>>0; return seed; };
  let accepted=0;
  for(let n=0;n<1000;n++){
    const locked=current.map(()=>next()%4===0),index=next()%5;
    const value=bounds[index].minUnits + next()%(bounds[index].maxUnits-bounds[index].minUnits+1);
    const r=balanceAllocation(current,bounds,locked,{index,units:value});
    if(!r.ok) continue;
    accepted++; assert.equal(sum(r.units),10000); assert.equal(r.units[index],value);
    r.units.forEach((v,i)=>{assert.ok(Number.isInteger(v));assert.ok(v>=bounds[i].minUnits&&v<=bounds[i].maxUnits);if(locked[i])assert.equal(v,current[i]);});
    for(const budget of [1n,101n,1620000000n,99999999999999n]) assert.equal(allocateCents(budget,r.units).reduce((a,b)=>a+b,0n),budget);
  }
  assert.ok(accepted>100);
});
test("amount conversion uses integer cents at minimum and maximum budgets",()=>{
  assert.equal(amountToUnits(0n,1n),0);assert.equal(amountToUnits(1n,1n),10000);
  assert.equal(amountToUnits(2500n,10000n),2500);
  assert.equal(amountToUnits(1n,20000n),1);
  assert.equal(amountToUnits(99999999999999n,99999999999999n),10000);
  assert.equal(amountToUnits(2n,1n),null); assert.equal(amountToUnits(-1n,100n),null); assert.equal(amountToUnits(0n,0n),null);
});
test("generic allocations support another channel count, currency and planning period",()=>{
  const other={...config,datasetId:"other",currency:"EUR",weeks:4,channels:[{id:"Search",s0:"50",bounded:"50",minUnits:0,maxUnits:10000},{id:"Social",s0:"50",bounded:"50",minUnits:0,maxUnits:10000}]};
  assert.deepEqual(allocateCents(1n,[5000,5000]),[1n,0n]);
  assert.equal(evaluateAllocation(other,"100.01",["60","40"]).allocated,10001n);
  assert.ok(allocationCsv(other,"Other","100.01",["60","40"],[false,false]).includes('"EUR","4"'));
});
test("storage roundtrip preserves budget, shares, locks, auto mode and dataset",()=>{
  const restored=decodePlans(JSON.stringify([plan]));assert.deepEqual(restored,[plan]);assert.ok(compatiblePlan(restored[0],config));
  for(const change of [{datasetId:"other"},{currency:"KRW"},{weeks:4},{channelIds:["X"]}]) assert.equal(compatiblePlan({...plan,...change},config),false);
  assert.deepEqual(decodePlans(null),[]);
});
test("storage schema rejects malformed JSON and unsupported entries",()=>{
  assert.throws(()=>decodePlans("{"));
  assert.throws(()=>decodePlans("{}"));
  assert.throws(()=>decodePlans(JSON.stringify(Array(101).fill(plan))));
  for(const change of [{version:2},{locked:[true]},{shares:["10"]},{budget:42},{savedAt:"bad"},{name:"x".repeat(81)}]) assert.throws(()=>decodePlans(JSON.stringify([{...plan,...change}])));
  assert.throws(()=>decodePlans(JSON.stringify([plan,plan])));
});
test("CSV preserves exact cents, numeric negative deltas and current inputs only",()=>{
  const csv=allocationCsv(config,'A, "B"',"100.01",plan.shares,plan.locked);
  assert.ok(csv.startsWith("\uFEFF"));assert.equal(csv.split("\r\n").length,6);
  assert.ok(csv.includes('"A, ""B"""'));assert.ok(csv.includes('"100.01"'));assert.ok(csv.includes('"Valid allocation"'));
  for(const forbidden of ["paired_increment","probability_positive","18.28","sales_mean"]) assert.equal(csv.includes(forbidden),false);
  assert.equal(decimalCents(99999999999999n),"999999999999.99");assert.equal(decimalCents(-1n),"-0.01");assert.equal(csvCell("-12.34"),'"-12.34"');
  assert.ok(allocationCsv(config,"Draft","100",["5.1","4.1","31.1","8.2","51.4"],unlocked).includes('"Draft"'));
  assert.throws(()=>allocationCsv(config,"Bad","0",plan.shares,plan.locked));
});
test("CSV neutralizes user formulas and quotes embedded commas, quotes and newlines",()=>{
  for(const value of ["=HYPERLINK(A1)","+cmd","@SUM(A1)","-cmd"," \t=2+2"]) assert.ok(csvCell(value).startsWith('"\''));
  assert.equal(csvCell('a,"b"\nc'),'"a,""b""\nc"');
});
