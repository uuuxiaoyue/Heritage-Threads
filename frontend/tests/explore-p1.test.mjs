import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

// Match the app's extensionless TypeScript imports in the native test runner.
const explore = new URL("../src/pages/explore/", import.meta.url).href;
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(explore) && /^\.[/]\w+$/.test(specifier)) return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
const { adaptSamples, summarize } = await import("../src/pages/explore/records.ts");
const { families, byTerm } = await import("../src/pages/explore/motifs.ts");
const { layoutMosaic, touching } = await import("../src/pages/explore/layout.ts");
const { annotateRegions } = await import("../src/pages/explore/regions.ts");
hook.deregister();

const sample = JSON.parse(readFileSync(fileURLToPath(new URL("../../data/sample/data.json", import.meta.url)), "utf8"));
const artifacts = adaptSamples(sample);
const matched = artifacts.filter(r => r.terms.length);
const unmatched = artifacts.filter(r => !r.terms.length);
const eps = 1e-6;

test("released motif vocabulary is a partition of 26 terms", () => {
  const docs = readFileSync(new URL("../../docs/数据清洗说明.md", import.meta.url), "utf8");
  const maps = [...docs.matchAll(/^\| (植物|动物|几何\/结构|天象\/自然|人物) \| ([^|]+) \|/gm)];
  assert.equal(maps.length, 5);
  assert.equal(byTerm.size, 26);
  maps.forEach(([, name, terms]) => {
    assert.deepEqual(families.find(f => f.name.replaceAll(" ", "") === name)?.terms, terms.trim().split("、"));
  });
});

test("sample identities, full combinations and per-artifact counts", () => {
  assert.equal(new Set(artifacts.map(r => r.id)).size, sample.length);
  assert.ok(artifacts.every(r => typeof r.id === "string"));
  assert.throws(() => adaptSamples([sample[0], { ...sample[0], Main_ID: String(sample[0].Main_ID) }]), /重复/);
  assert.ok(unmatched.length && matched.length);
  assert.ok(matched.every(r => !r.unmapped.length));
  const stats = summarize(matched);
  for (const [term, count] of stats.terms)
    assert.equal(count, sample.filter(r => r.纹样.includes(term)).length);
  for (const family of families)
    assert.equal(stats.groups.get(family.key) ?? 0, sample.filter(r => r.纹样.some(t => family.terms.includes(t))).length);
  assert.equal([...stats.combinations.values()].reduce((a, b) => a + b), matched.length);
  assert.ok(matched.some(r => r.terms.length > 1 && r.families.length === 1));
  assert.ok(matched.some(r => r.families.length > 2));
});

test("both mosaics are stable, connected, non-overlapping and near equal in area", () => {
  for (const collection of [matched, unmatched]) {
    const ratios = new Map(collection.map((r, i) => [r.id, 0.68 + (i % 10) / 10]));
    const scene = layoutMosaic(collection, ratios);
    assert.deepEqual(layoutMosaic([...collection].reverse(), ratios), scene);
    assert.deepEqual(scene.tiles.map(t => t.artifact.id).sort(), collection.map(r => r.id).sort());
    const { bounds, tiles } = scene;
    for (const [i, a] of tiles.entries()) {
      assert.ok([a.x, a.y, a.width, a.height].every(Number.isFinite));
      assert.ok(a.width > 0 && a.height > 0);
      assert.ok(Math.max(a.width / a.height, a.height / a.width) <= 2.35 + eps);
      assert.ok(Math.abs(a.width * a.height - 10_000) < eps);
      assert.ok(a.x >= bounds.x - eps && a.x + a.width <= bounds.x + bounds.width + eps);
      assert.ok(a.y >= bounds.y - eps && a.y + a.height <= bounds.y + bounds.height + eps);
      for (const b of tiles.slice(i + 1)) {
        const ox = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
        assert.ok(ox <= eps || oy <= eps);
      }
    }
    const visited = new Set([tiles[0]]);
    for (const a of visited) for (const b of tiles) if (touching(a, b)) visited.add(b);
    assert.equal(visited.size, tiles.length);
  }
});

test("the motif mosaic has no full-width internal seam and annotations are outside the tiles", () => {
  const { tiles, bounds } = layoutMosaic(matched, new Map());
  const starts = new Set(tiles.map(t => t.y).filter(y => y > bounds.y + eps));
  for (const y of starts) assert.ok(tiles.some(t => t.y < y - eps && t.y + t.height > y + eps));
  const labels = annotateRegions(tiles);
  assert.deepEqual(new Set(labels.map(l => l.key)), new Set(matched.flatMap(a => a.families)));
  for (const { box } of labels) {
    for (const t of tiles) {
      const ox = Math.min(box.x + box.width, t.x + t.width) - Math.max(box.x, t.x);
      const oy = Math.min(box.y + box.height, t.y + t.height) - Math.max(box.y, t.y);
      assert.ok(ox <= 0 || oy <= 0);
    }
  }
});
