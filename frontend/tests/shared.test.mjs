import test from "node:test";
import assert from "node:assert/strict";
import { world, screen, constrain, zoomAt, fitBounds } from "../src/visualization/viewport.ts";
import { contains, hitTest } from "../src/visualization/interaction.ts";
import { countValues, overlaps, splitRaw } from "../src/data/tools.ts";
import { ImageResources } from "../src/resources/images.ts";

test("camera transforms and bounded zoom", () => {
  const c = { x: 15, y: -8, k: 2 };
  const [x, y] = screen(4, 7, c);
  assert.deepEqual(world(x, y, c), [4, 7]);
  const size = { width: 100, height: 100 };
  const options = { bounds: { x: 0, y: 0, width: 200, height: 200 } };
  assert.deepEqual(constrain({ x: 90, y: -400, k: 1 }, size, options), { x: 0, y: -100, k: 1 });
  assert.equal(zoomAt(c, 100, 0, 0, size).k, 8);
  assert.equal(fitBounds(options.bounds, size, {}, 0).k, 0.5);
});
test("shape order and multi-value counts", () => {
  const circle = { kind: "circle", x: 2, y: 2, radius: 2 };
  assert.ok(contains(circle, 3, 2));
  assert.equal(hitTest([{ shape: circle, id: 1 }, { shape: circle, id: 2 }], 2, 2).id, 2);
  assert.deepEqual([...countValues([{ id: "a", v: ["x", "x"] }, { id: "b", v: ["x"] }], x => x.id, x => x.v)], [["x", 2]]);
  assert.ok(overlaps({ start: 1, end: 3 }, { start: 3, end: 4 }));
  assert.deepEqual(splitRaw("vase (a, b); vase=thing, bowl"), ["vase", "bowl"]);
});
test("image requests deduplicate and cache", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response("image"); };
  try {
    const images = new ImageResources(1, 1);
    await Promise.all([images.load("a"), images.load("a")]);
    await images.load("a");
    assert.equal(calls, 1);
    await images.load("b"); await images.load("a");
    assert.equal(calls, 3);
  } finally { globalThis.fetch = original; }
});
