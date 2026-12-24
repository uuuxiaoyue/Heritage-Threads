import test from "node:test";
import assert from "node:assert/strict";
import { mountExhibition } from "../src/exhibition/controller.js";

// Exercise the drawing controller without requesting the local museum data package.
class Element {
  constructor() {
    this.style = { setProperty() {} };
    this.dataset = {};
    this.children = [];
    this.clientWidth = 900;
    this.clientHeight = 500;
    this.lastChild = { textContent: "" };
    this.listeners = {};
  }
  querySelector(s) { return (this.nodes ??= new Map()).get(s) ?? this.add(s); }
  add(s) { const el = new Element(); this.nodes.set(s, el); return el; }
  querySelectorAll() { return []; }
  getContext() { return new Proxy({}, { get: (o, k) => o[k] ?? (() => {}), set: (o,k,v) => (o[k] = v, true) }); }
  append(...els) { this.children.push(...els); }
  replaceChildren(...els) { this.children = els; }
  insertAdjacentHTML() {}
  addEventListener(k, fn) { this.listeners[k] = fn; }
  removeEventListener(k) { delete this.listeners[k]; }
  contains() { return true; }
  animate() {}
  scrollIntoView() {}
  setAttribute() {}
  removeAttribute() {}
}
globalThis.document = { createElement: () => new Element() };
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.matchMedia = () => ({ matches: true });
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
globalThis.MutationObserver = class { observe() {} disconnect() {} };
const rows = Array.from({ length: 150 }, (_, i) => ({
  Main_ID: i + 1, 博物馆: "the V&A", 索引号: "O" + i, 名称: "器物" + i,
  分类: [], 材质: ["丝绸"], 技法: ["织造"], 纹样: ["花卉"],
  起始年: 1200 + i, 终止年: 1300 + i, 年代原文: "年代",
  来源地: [{ 地点: "中国", 角色: "制作" }], 来源地原文: "China",
  缩略图: null, 预览图: null,
}));

test("all three exhibition sections initialize and dispose", () => {
  for (const section of ["overview", "explore", "exchange"]) {
    const root = new Element();
    const controller = mountExhibition(root, { section, view: 0,
      overviewData: { material_groups: Object.fromEntries(rows.map(r => [r.Main_ID, "丝织"])), display_names: {} },
      inspect() {}, navigate() {} });
    assert.doesNotThrow(() => controller.start(rows), section);
    controller.dispose();
  }
});

test("each subview and cross-section navigation can be opened", () => {
  for (const [section, views] of [["explore", [0, 1, 2]], ["exchange", [3, 4, 5, 6]]]) {
    for (const view of views) {
      const root = new Element();
      const navigations = [];
      const controller = mountExhibition(root, { section, view, inspect() {}, navigate: (...args) => navigations.push(args) });
      assert.doesNotThrow(() => controller.start(rows), section + "/" + view);
      const target = { dataset: { click: "switchExplore(" + (section === "explore" ? 3 : 0) + ")" }, closest(s) { return s === "[data-close]" ? null : this; } };
      root.listeners.click({ type: "click", target, preventDefault() {} });
      assert.equal(navigations.length, 1);
      controller.dispose();
    }
  }
});
