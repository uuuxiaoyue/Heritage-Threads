import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

const folder = new URL("../src/pages/explore/", import.meta.url).href;
const hook = registerHooks({
  resolve(specifier, context, next) {
    return next(context.parentURL?.startsWith(folder) && /^\.[/][\w-]+$/.test(specifier) ? specifier + ".ts" : specifier, context);
  },
});
const { adaptSamples } = await import("../src/pages/explore/records.ts");
const { available, attributes } = await import("../src/pages/explore/dimensions.ts");
const { fullMotif } = await import("../src/pages/explore/full-layout.ts");
const { fullMaterialScene, fullCategoryScene } = await import("../src/pages/explore/view-layouts.ts");
hook.deregister();
const release = adaptSamples(JSON.parse(readFileSync(new URL("../../data/sample/data.json", import.meta.url), "utf8")));
const epsilon = 1e-6;

function verifyGeometry({ bounds, tiles }, items) {
  assert.deepEqual(tiles.map(t => t.artifact.id).sort(), items.map(t => t.id).sort());
  const edges = tiles.map(() => []);
  for (const [i, a] of tiles.entries()) {
    assert(a.width > 0 && a.height > 0);
    assert(a.x >= bounds.x - epsilon && a.x + a.width <= bounds.x + bounds.width + epsilon);
    assert(a.y >= bounds.y - epsilon && a.y + a.height <= bounds.y + bounds.height + epsilon);
    for (const [j, b] of tiles.entries()) {
      if (j <= i) continue;
      const ox = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      assert(ox <= epsilon || oy <= epsilon, `${a.artifact.id} overlaps ${b.artifact.id}`);
      if ((Math.abs(ox) <= epsilon && oy > epsilon) || (Math.abs(oy) <= epsilon && ox > epsilon)) {
        edges[i].push(j);
        edges[j].push(i);
      }
    }
  }
  return edges;
}

test("mosaic silhouette is reproducible, area-preserving and connected by seams", () => {
  const items = release.filter(r => available(r, "motif"));
  const scene = fullMotif(items);
  assert.deepEqual(scene, fullMotif([...items].reverse()));
  const edges = verifyGeometry(scene, items);
  const connected = new Set([0]);
  for (const i of connected) for (const j of edges[i]) connected.add(j);
  assert.equal(connected.size, items.length);
  assert.equal(new Set(scene.tiles.map(t => t.width * t.height)).size, 1);
  const { width, height } = scene.bounds;
  const occupancy = scene.tiles.reduce((total, t) => total + t.width * t.height, 0) / (width * height);
  assert(occupancy > .55);
});

test("compact blocks preserve the complete combination, including singleton groups", () => {
  for (const [dim, layout] of [["material", fullMaterialScene], ["category", fullCategoryScene]]) {
    const items = release.filter(r => available(r, dim));
    const scene = layout(items);
    assert.deepEqual(scene, layout([...items].reverse()));
    verifyGeometry(scene, items);
    const expected = new Map();
    for (const r of items) {
      const term = attributes(r, dim).join(" + ");
      expected.set(term, (expected.get(term) ?? 0) + 1);
    }
    assert.deepEqual(new Map(scene.zones.filter(z => z.level === "group").map(z => [z.title, z.count])), expected);
  }
});
