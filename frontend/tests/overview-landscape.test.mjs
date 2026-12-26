import test from "node:test";
import assert from "node:assert/strict";
import {chronology,profiles,sample,period} from "../src/pages/overview/landscape.js";

const record=(museum,group,date)=>[museum,group,null,null,null,null,date];
const records=[record(0,2,-3600),record(0,2,-3401),record(1,-1,-3400),
  record(0,3,0),record(0,3,2199),record(0,-1,null)];
test("chronology keeps interval endpoints, date gaps and ungrouped objects separate",()=>{
  const data=chronology(records,-1);
  assert.equal(data.rows.length,29);
  assert.equal(data.rows[0][2],2);
  assert.equal(data.rows[1][8],1);
  assert.equal(data.rows[28][3],1);
  assert.equal(data.dated,5);
  assert.equal(data.unknown,1);
  assert.equal(data.missing,1);
  assert.equal(chronology(records,0).dated,4);
  assert.equal(period(18),"前1 – 199 年");
});
test("all layers stay ordered and heights remain within adjacent observations",()=>{
  const data=chronology(records,-1);
  const lines=profiles(data,100);
  for(let j=0;j<28;j++){
    for(let t=0;t<=20;t++){
      let previous=0;
      for(let k=0;k<lines[j].length;k++){
        const v=sample(lines,j+t/20,k);
        assert.ok(v>=previous);
        assert.ok(v>=Math.min(lines[j][k],lines[j+1][k])-1e-8);
        assert.ok(v<=Math.max(lines[j][k],lines[j+1][k])+1e-8);
        previous=v;
      }
    }
  }
  assert.equal(profiles(chronology([],0),100).flat().some(Boolean),false);
});
import {progress} from "../src/pages/overview/landscape.js";

test("Moonrise staggers pigment and outline without changing the V6 palette",async()=>{
  const {tones}=await import("../src/pages/overview/landscape.js");
  assert.deepEqual(tones,["#b9aa83","#829eaa","#547e73","#a4b4a0","#42617b","#777d98","#a28d80","#708b91","#555e68"]);
  for(let k=0;k<tones.length;k++){
    const start=192*k;
    assert.deepEqual(progress(start,k),{pigment:0,contour:0});
    assert.ok(progress(start+90,k).pigment>0);
    assert.equal(progress(start+90,k).contour,0);
    assert.equal(progress(start+1680,k).pigment,1);
    assert.deepEqual(progress(3740,k),{pigment:1,contour:1});
    if(k)assert.ok(progress(start,k-1).contour>0);
  }
});
