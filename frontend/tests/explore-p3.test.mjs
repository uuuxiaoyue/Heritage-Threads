import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

const folder = new URL("../src/pages/explore/", import.meta.url).href;
const hook = registerHooks({
  resolve(specifier, context, next) {
    return next(context.parentURL?.startsWith(folder) && /^\.[/]\w+$/.test(specifier) ? specifier + ".ts" : specifier, context);
  },
});
const { adaptSamples } = await import("../src/pages/explore/records.ts");
const { attributes, available, dateKind, formatYear, intersects, isLowConfidence, matchesAttributes, midpoint, parseYear, years } =
  await import("../src/pages/explore/dimensions.ts");
const { materialScene, categoryScene, missingScene, timeScene, timeX, timelineDomain, timeStep } =
  await import("../src/pages/explore/view-layouts.ts");
hook.deregister();
const sample = JSON.parse(readFileSync(new URL("../../data/sample/data.json", import.meta.url), "utf8"));
const items = adaptSamples(sample);
const select = (dim, exists) => items.filter(r => available(r, dim) === exists);
const identity = rows => rows.map(r => r.id).sort();

function verifyScene(scene, expected) {
  assert.deepEqual(identity(scene.tiles.map(t => t.artifact)), identity(expected));
  const { bounds, tiles } = scene;
  for (const [i,a] of tiles.entries()) {
    assert([a.x, a.y, a.width, a.height].every(Number.isFinite));
    assert(a.width > 0 && a.height > 0);
    assert(a.x >= bounds.x - 1e-6 && a.x + a.width <= bounds.x + bounds.width + 1e-6);
    assert(a.y >= bounds.y - 1e-6 && a.y + a.height <= bounds.y + bounds.height + 1e-6);
    for (const b of tiles.slice(i + 1)) {
      const ox = Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x);
      const oy = Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y);
      assert(ox < 1e-6 || oy < 1e-6);
    }
  }
}
test("four dimension scopes partition the released sample without losing identity", () => {
  const hasValue = {
    motif: row => row.纹样.length > 0,
    material: row => row.材质.length > 0,
    category: row => row.分类.length > 0,
    time: row => Number.isInteger(row.起始年) && Number.isInteger(row.终止年) && row.起始年 <= row.终止年,
  };
  for (const [d, present] of Object.entries(hasValue)) {
    const valid = select(d,true), missing = select(d,false);
    assert.deepEqual(identity(valid), sample.filter(present).map(r => String(r.Main_ID)).sort());
    assert.deepEqual(identity([...valid,...missing]),identity(items));
    verifyScene(missingScene(missing),missing);
  }
});
test("material blocks and category levels keep complete combinations with distinct geometries", () => {
  const materials=select("material",true), categories=select("category",true);
  const material=materialScene(materials,new Map()), category=categoryScene(categories);
  assert.deepEqual(material, materialScene([...materials].reverse(), new Map()));
  assert.deepEqual(category, categoryScene([...categories].reverse()));
  verifyScene(material,materials); verifyScene(category,categories);
  for (const [dim,scene] of [["material",material],["category",category]]) {
    const complete=new Map();
    for (const t of scene.tiles) {
      const key=attributes(t.artifact,dim).join(" + ");
      complete.set(key,(complete.get(key)??0)+1);
    }
    assert.deepEqual(new Map(scene.zones.filter(z=>z.level==="group").map(z=>[z.title,z.count])),complete);
  }
  assert.deepEqual(category.zones.filter(z=>z.level==="section").map(z=>z.title),["单一分类","复合分类"]);
  const r=items.find(x=>x.id==="5238");
  assert(matchesAttributes(r,"material",{mode:"all",terms:["金","银"]}));
  assert(!matchesAttributes(r,"category",{mode:"any",terms:["银"]}));
});
test("timeline bins place each valid interval once on a stable linear scale", () => {
  const valid=select("time",true), domain=timelineDomain(items), scene=timeScene(valid,domain);
  verifyScene(scene,valid);
  assert.equal(scene.plot.bins.reduce((n,b)=>n+b.count,0),valid.length);
  const width=scene.plot.binWidth;
  for (const t of scene.tiles) {
    const n=Math.floor((midpoint(years(t.artifact))-domain.start)/timeStep);
    assert(t.x>=n*width && t.x+t.width<=(n+1)*width);
  }
  assert.equal(timeX(scene.plot,0)-timeX(scene.plot,-timeStep),width);
  const first=valid.slice(0,4), changed=timeScene(first,domain);
  assert.equal(changed.plot.start,scene.plot.start);
  assert.equal(changed.plot.end,scene.plot.end);
  verifyScene(changed,first);
});
test("astronomical years round trip and closed intersection never puts an unknown record at zero", () => {
  assert.equal(formatYear(0),"公元前1年");
  assert.equal(parseYear("公元前1年"),0);
  assert.equal(parseYear("0"),0);
  assert.equal(parseYear("公元前２年"),-1);
  assert.equal(parseYear("公元0年"),null);
  assert.equal(parseYear(""),null);
  assert.equal(parseYear("12.5"),null);
  assert(intersects({start:-399,end:0},{start:0,end:0}));
  assert(!intersects({start:-399,end:0},{start:1,end:1}));
  assert(!intersects(null,{start:0,end:0}));
  assert(intersects(null,null));
  const [unknown] = adaptSamples([{ ...sample[0], 起始年: null, 终止年: null }]);
  assert.equal(dateKind(unknown),"unknown");
  assert(!intersects(years(unknown), { start: 0, end: 0 }));
});

test("low confidence marks only supplied fields and leaves independent candidates out of the main data", () => {
  const [record] = adaptSamples([{
    ...sample[0], 纹样: [], 分类: [], 材质: ["织物"], 起始年: 0, 终止年: 0, 年代依据: "描述推断",
    AI补充: {
      纹样AI候选_20261225: { value: ["无纹样"] },
      分类AI候选_20261225: { value: ["服饰"] },
      AI推断_20261225: { 年代: { confidence: "低" }, 材质: { confidence: "低" } },
    },
  }]);
  assert(!available(record, "motif"));
  assert(!available(record, "category"));
  assert.deepEqual(record.terms, []);
  assert.deepEqual(attributes(record, "category"), []);
  assert.deepEqual(attributes(record, "material"), ["织物"]);
  assert(intersects(years(record), { start: 0, end: 0 }));
  assert.equal(dateKind(record), "lowConfidence");
  assert(isLowConfidence(record, "材质"));
  const [materialOnly] = adaptSamples([{
    ...record.row, AI补充: { AI推断_20261225: { 材质: { confidence: "低" } } },
  }]);
  assert.equal(dateKind(materialOnly), "interval");
  assert(!isLowConfidence(materialOnly, "年代"));
});
