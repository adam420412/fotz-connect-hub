import assert from "node:assert/strict";
import {hundredths,floorNet,withVat,evaluateBid} from "../src/lib/bidSimulation";
for (const raw of ["", " ", "2 3", "-5", "1.5.0","9,456","99999999999","0x20","NaN"]) assert.equal(hundredths(raw),null);
assert.equal(hundredths("14 000,00"),1400000);
assert.equal(hundredths("0,5"),50);
assert.equal(hundredths("100",9999),null);
assert.equal(floorNet(1400000,3000),2000000);
assert.equal(floorNet(100,3000),143);
assert.equal(floorNet(100,10000),null);
assert.equal(floorNet(0,2000),null);
assert.equal(withVat(2000000,2300),2460000);
assert.equal(withVat(50,2300),62);
for(const cost of [1,2,100,9999999,11012000,33000001]){
 for(const m of [0,1,3000,3500,4000,9999]){
  const n=floorNet(cost,m)!;
  assert.ok((n-1)*(10000-m)<cost*10000 && n*(10000-m)>=cost*10000);
 }
}
const bid=evaluateBid(2000000,1400000,2300,2214000,6000,500);
assert.equal(bid.profit,600000);
assert.equal(bid.margin,30);
assert.deepEqual(bid.score,{ours:54,theirs:60,gap:6,cap:40,total:-1});
assert.equal(evaluateBid(2000000,1400000,2300,2214000,6000,600).score?.total,0);
assert.equal(evaluateBid(2000000,1400000,2300,2214000,6000,4100).score?.total,null);
assert.equal(evaluateBid(100,130,0,200,10000,0).score?.total,50);
assert.equal(evaluateBid(100,130,0,200,0,-300).score?.total,-3);
assert.equal(evaluateBid(100,130,0,200,null,0).score,null);
assert.equal(evaluateBid(100,130,0,null,5000,null).profit,-30);
console.log("Bid simulation: OK");
