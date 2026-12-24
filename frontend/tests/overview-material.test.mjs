import test from "node:test";
import assert from "node:assert/strict";
import { overviewMaterial, materialCounts } from "../src/pages/overview/material.ts";

test("材质依次采用标准字段、明确原词、可确定材质的分类", () => {
  const classify = (材质, raw, 分类 = []) => overviewMaterial({ 材质, 未映射词: { 材质: raw }, 分类 });
  assert.equal(classify(["金", "丝绸"], []).group, 0);
  assert.equal(classify(["炻器"], ["silk"]).group, 2);
  assert.equal(classify([], ["flax"]).group, 1);
  assert.equal(classify([], ["wood"]).group, 6);
  assert.equal(classify([], [], ["陶片"]).group, 2);
  assert.equal(classify([], ["vase"], ["碗"]), null);
  assert.equal(classify([], []), null);
});
test("其他材质逐项去重，组合顺序不影响总数", () => {
  const sets = [["漆","木","木"],["木","漆"],["木"]].map(材质 => overviewMaterial({材质}).tags);
  assert.deepEqual(materialCounts(sets), [["木",3],["漆",2]]);
  assert.deepEqual(materialCounts(sets,true).map(x => x[1]), [2,1]);
});
