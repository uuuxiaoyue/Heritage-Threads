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
const { matches, emptyCriteria, indexCounts, findArtifacts } = await import("../src/pages/explore/research.ts");
hook.deregister();

const sample = JSON.parse(readFileSync(new URL("../../data/sample/data.json", import.meta.url), "utf8"));
const items = adaptSamples(sample);
const leaf = { kind: "term", value: "叶纹" };
const bird = { kind: "term", value: "鸟纹" };
const condition = (predicates, evidence = [], mode = "any") => ({ predicates, evidence, mode });
const ids = xs => xs.map(x => x.id);
const hairpin = items.find(r => r.id === "5238");

test("union and intersection produce deduplicated sets from the real sample", () => {
  for (const mode of ["any", "all"]) {
    const actual = items.filter(r => matches(r, condition([leaf, bird], [], mode)));
    const expected = sample.filter(r => mode === "any" ? r.纹样.includes("叶纹") || r.纹样.includes("鸟纹")
      : r.纹样.includes("叶纹") && r.纹样.includes("鸟纹"));
    assert.deepEqual(ids(actual), expected.map(r => String(r.Main_ID)));
  }
  assert.deepEqual(ids(items.filter(r => matches(r, emptyCriteria()))), ids(items));
});

test("a term and family must match their own evidence, not evidence on another term", () => {
  assert.equal(matches(hairpin, condition([leaf], ["description"])), false);
  assert.equal(matches(hairpin, condition([bird], ["description"])), true);
  assert.equal(matches(hairpin, condition([{ kind: "family", value: "plant" }], ["description"])), false);
  assert.equal(matches(hairpin, condition([leaf, bird], ["description"], "all")), false);
  assert.equal(matches(hairpin, condition([leaf, bird], ["description"], "any")), true);
  assert.equal(matches(hairpin, condition([leaf], ["description", "aat"])), true);
  assert.equal(matches(hairpin, condition([], ["description"])), true);
  const counts = indexCounts([hairpin], ["description"]);
  assert.equal(counts.terms.get("叶纹"), undefined);
  assert.equal(counts.terms.get("鸟纹"), 1);
  assert.deepEqual([...counts.groups], [["animal", 1]]);
});

test("visual and inferred description evidence stay distinct and attached to their own terms", () => {
  const [record] = adaptSamples([{
    ...hairpin.row,
    纹样: ["叶纹", "鸟纹"],
    纹样证据字段: { 叶纹: ["视觉API"], 鸟纹: ["描述推断", "英文描述"] },
  }]);
  assert(matches(record, condition([leaf], ["vision"])));
  assert(!matches(record, condition([bird], ["vision"])));
  assert(matches(record, condition([bird], ["descriptionInference"])));
  assert(!matches(record, condition([leaf], ["descriptionInference", "description"])));
  assert(!matches(record, condition([leaf, bird], ["vision"], "all")));
  assert(matches(record, condition([leaf, bird], ["vision", "descriptionInference"], "all")));
  assert.deepEqual([...indexCounts([record], ["vision"]).groups], [["plant", 1]]);
  assert.deepEqual([...indexCounts([record], ["descriptionInference"]).groups], [["animal", 1]]);
  const [inferenceOnly] = adaptSamples([{ ...record.row, 纹样证据字段: { 鸟纹: ["描述推断"] } }]);
  assert(!matches(inferenceOnly, condition([bird], ["description"])));
});

test("search resolves normalized Main_ID, name and inventory number across both scopes", () => {
  assert.equal(findArtifacts(items, "５２３８")[0].id, "5238");
  assert.ok(findArtifacts(items, "银鎏金发簪").some(r => r.id === "5238"));
  assert.equal(findArtifacts(items, "O41227")[0].id, "5238");
  assert.ok(findArtifacts(items, "13132").some(r => r.id === "13132"));
  assert.deepEqual(findArtifacts(items, "zzz-不存在"), []);
});

test("a strict empty selection remains empty and index denominators follow the filtered set", () => {
  const [record] = adaptSamples([{ ...hairpin.row, 纹样: ["人物纹"], 纹样证据字段: { 人物纹: ["AAT"] } }]);
  const selected = [record].filter(r => matches(r, condition([{ kind: "family", value: "figure" }], ["description"], "all")));
  assert.deepEqual(selected, []);
  assert.equal(indexCounts(selected, []).groups.size, 0);
  assert.ok(indexCounts(items, []).groups.get("plant") > 0);
});
