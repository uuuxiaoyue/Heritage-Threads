import test from "node:test";
import assert from "node:assert/strict";
import {splitMaterials, orbitRadius} from "../src/pages/overview/orbit.js";

test("丝织细分保留原词，重复证据只算一件，织法单列",()=>{
  const first = {Main_ID:"1",group:0,tags:["丝绸","丝绸","金线"],技法:["织锦"]};
  const [silk] = splitMaterials([first,first,{Main_ID:2,group:0,tags:["丝线"]},
    {Main_ID:3,group:-1,tags:[]}],{"1":{"缎":"材质_EN","织锦":"技法_EN"}});
  assert.equal(silk.total,2);
  assert.deepEqual(silk.terms.map(t=>t.name),["丝绸","缎","丝线","织锦"]);
  assert.ok(silk.terms.every(t=>t.count===1));
  assert.equal(silk.terms.at(-1).kind,"织法");
});

test("八大类与细分标签分别计数，材料圈留出外边距",()=>{
  const rows = [{Main_ID:1,group:7,tags:["蛇皮","马皮"]},{Main_ID:2,group:2,tags:["瓷","金"]}];
  const all=splitMaterials(rows);
  assert.equal(all.length,8);
  assert.equal(all[7].terms.length,2);
  assert.deepEqual(all[2].terms.map(t=>t.name),["瓷"]);
  for(const [w,h] of [[300,360],[530,480],[880,550]]){
    assert.ok(orbitRadius(w,h)+40<=Math.min(w,h)/2);
  }
});

import {FlowerMotion, petalsFor, crownLayout} from "../src/pages/overview/orbit.js";

test("alignment precedes bloom and paging preserves orientation",()=>{
  const m=new FlowerMotion();
  m.choose(7);
  m.tick(580);
  assert.ok(Math.abs(m.rotationAngle-Math.PI/4)<1e-8);
  assert.equal(m.open,-1);
  m.tick(85);
  assert.equal(m.open,7);
  m.tick(930);
  const angle=m.rotationAngle;
  m.request(7,1);
  assert.equal(m.phase,"folding");
  m.tick(600);
  assert.equal(m.page,1);
  m.tick(930);
  assert.equal(m.rotationAngle,angle);
  m.choose(2);
  m.choose(5);
  m.tick(600);
  assert.equal(m.selected,5);
  assert.equal(m.open,-1);
  m.beginDrag();
  m.dragBy(.1,20);
  m.endDrag(true);
  m.tick(16,true,true,false);
  assert.ok(m.velocity>0 && m.velocity<.004);
  m.reset();
  assert.equal(m.phase,"idle");
  assert.equal(m.rotationAngle,0);
});
test("responsive petals keep counts and distinct angular slots",()=>{
  for(const width of [310,420,640]){
    for(let n=1;n<=crownLayout(width).capacity;n++){
      const terms=Array.from({length:n},(_,i)=>({name:String(i),count:i+1}));
      const petals=petalsFor(terms,width);
      assert.equal(new Set(petals.map(p=>p.deg)).size,n);
      assert.equal(Math.abs(petals.find(p=>p.count===n).deg),Math.min(...petals.map(p=>Math.abs(p.deg))));
      assert.ok(petals.every(p=>Math.abs(p.deg)<=69 && p.count===Number(p.name)+1));
    }
  }
});

import {sectors} from "../src/pages/overview/veins.js";

test("稀有材质也有丝线，零件数与未分组不占弧长，端点始终在对应弧内",()=>{
  const rows=[...Array.from({length:500},()=>[0,0]),[0,4],[1,-1],[2,6]];
  const parts=sectors(rows);
  assert.deepEqual(parts[0].map(x=>x.k),[0,4]);
  assert.equal(parts[1].length,0);
  assert.equal(parts[0][0].hi,parts[0][1].lo);
  assert.ok(Math.abs((parts[0][1].hi-parts[0][1].lo)/(Math.PI/4-.04)-1/501)<1e-10);
  for(const {lo,hi,tips} of parts.flat()){
    assert.ok(tips.length);
    assert.ok(tips.every(a=>a>lo && a<hi));
  }
});

test("首次绽放与打断后的快速切换使用不同节奏",()=>{
  const m=new FlowerMotion();
  m.choose(0);
  for(let i=0;i<100;i++)m.tick(16,true,false,false);
  assert.equal(m.phase,"expanded");
  m.choose(3);
  for(let i=0;i<12;i++)m.tick(16,true,false,false);
  const angle=m.rotationAngle;
  m.choose(6);
  assert.equal(m.rotationAngle,angle);
  for(let i=0;i<48;i++)m.tick(16,true,false,false);
  assert.equal(m.phase,"expanded");
  assert.equal(m.open,6);
});
