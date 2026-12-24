import type { Artifact } from "./records";
import type { Tile } from "./layout";
import { attributes, midpoint, years, type AttributeDimension } from "./dimensions";

export interface Box { x: number; y: number; width: number; height: number }
export interface Zone extends Box { title: string; count: number; level: "group" | "section" }
export interface Plot { start: number; end: number; step: number; binWidth: number; axisY: number;
  bins: { start: number; count: number; top: number }[] }
export interface DimensionScene { tiles: Tile[]; bounds: Box; zones?: Zone[]; plot?: Plot }
interface Group { terms: string[]; items: Artifact[]; key: string }

const natural = (a: Artifact, b: Artifact) => a.id.localeCompare(b.id, "en");
const empty = (): DimensionScene => ({ tiles: [], bounds: { x: 0, y: 0, width: 1, height: 1 } });

export function missingScene(items: readonly Artifact[]): DimensionScene {
  if (!items.length) return empty();
  const columns = Math.ceil(Math.sqrt(items.length * 1.65));
  const tiles = [...items].sort(natural).map((artifact, i) => ({
    artifact, x: i % columns * 100, y: Math.floor(i / columns) * 88, width: 100, height: 88,
  }));
  return { tiles, bounds: { x: 0, y: 0, width: Math.min(columns, items.length) * 100,
    height: Math.ceil(items.length / columns) * 88 } };
}

function combinations(items: readonly Artifact[], dim: AttributeDimension) {
  const groups = new Map<string, Group>();
  for (const artifact of [...items].sort(natural)) {
    const terms = attributes(artifact, dim), key = JSON.stringify(terms);
    let group = groups.get(key);
    if (!group) { group = { terms, items: [], key }; groups.set(key, group); }
    group.items.push(artifact);
  }
  return [...groups.values()].sort((a, b) => b.items.length - a.items.length || a.key.localeCompare(b.key, "zh"));
}

function shared(a: string[], b: string[]) {
  const overlap = a.filter(t => b.includes(t)).length;
  return overlap / Math.max(1, a.length + b.length - overlap);
}

// Materials are ordered by complete-set overlap. An intermediate combination
// can sit between both of its related blocks without inheriting a primary tag.
function nearby(groups: Group[]) {
  const remaining = [...groups], ordered: Group[] = [];
  while (remaining.length) {
    const tail = ordered.at(-1);
    let best = 0;
    if (tail) for (let i = 1; i < remaining.length; i++)
      if (shared(tail.terms, remaining[i].terms) > shared(tail.terms, remaining[best].terms)) best = i;
    ordered.push(remaining.splice(best, 1)[0]);
  }
  return ordered;
}

function partition<T>(items: readonly T[], rect: Box, weight: (item: T) => number, leaf: (item: T, box: Box) => void) {
  if (items.length === 1) { leaf(items[0], rect); return; }
  const capacity = items.reduce((sum, item) => sum + weight(item), 0);
  let first = 0;
  let best: { i: number; a: Box; b: Box; score: number } | undefined;
  for (let i = 1; i < items.length; i++) {
    first += weight(items[i - 1]);
    const proportion = first / capacity;
    for (const vertical of [true, false]) {
      const span = (vertical ? rect.width : rect.height) * proportion;
      const a = vertical ? { ...rect, width: span } : { ...rect, height: span };
      const b = vertical ? { ...rect, x: rect.x + span, width: rect.width - span }
        : { ...rect, y: rect.y + span, height: rect.height - span };
      const cost = (box: Box, n: number) => Math.log(box.width / box.height) ** 2 / Math.sqrt(n)
        + Math.max(0, (62 - Math.min(box.width, box.height)) / 30) ** 2;
      const score = cost(a, i) + cost(b, items.length - i) + Math.abs(proportion - 0.5) * 1.1;
      if (!best || score < best.score) best = { i, a, b, score };
    }
  }
  const { i, a, b } = best!;
  partition(items.slice(0, i), a, weight, leaf);
  partition(items.slice(i), b, weight, leaf);
}
const title = (g: Group) => g.terms.join(" + ");

export function materialScene(items: readonly Artifact[], ratios: ReadonlyMap<string, number>): DimensionScene {
  if (!items.length) return empty();
  const groups = nearby(combinations(items, "material"));
  const width = Math.sqrt(items.length * 13_000 * 1.55), height = items.length * 13_000 / width;
  const bounds = { x: 0, y: 0, width, height };
  const tiles: Tile[] = [], zones: Zone[] = [];
  partition(groups, bounds, g => g.items.length + 0.65, (group, box) => {
    const gap = 3, header = 21;
    const draw = { x: box.x + gap, y: box.y + header, width: box.width - 2 * gap, height: box.height - header - gap };
    zones.push({ ...box, title: title(group), count: group.items.length, level: "group" });
    const ordered = [...group.items].sort((a, b) => (ratios.get(b.id) ?? 1) - (ratios.get(a.id) ?? 1) || natural(a, b));
    partition(ordered, draw, () => 1, (artifact, cell) => tiles.push({ ...cell, artifact }));
  });
  return { tiles, bounds, zones };
}

// The release has a flat vocabulary. These are explicit display sections by
// cardinality, with full nominal combinations below; no inferred parenthood.
export function categoryScene(items: readonly Artifact[]): DimensionScene {
  if (!items.length) return empty();
  const groups = combinations(items, "category");
  const targetWidth = Math.max(520, Math.sqrt(items.length * 15_000 * 1.9));
  const tiles: Tile[] = [], zones: Zone[] = [];
  let top = 0, usedWidth = 0;
  for (const single of [true, false]) {
    const section = groups.filter(g => (g.terms.length === 1) === single);
    if (!section.length) continue;
    let x = 0, y = top + 35, rowHeight = 0;
    const sectionLabel: Zone = { x: 0, y: top, width: targetWidth, height: 28, level: "section",
      title: single ? "单一分类" : "复合分类", count: section.reduce((n, g) => n + g.items.length, 0) };
    zones.push(sectionLabel);
    for (const group of section) {
      const n = group.items.length;
      let columns = 1, best = Infinity;
      for (let c = 1; c <= Math.min(n, Math.ceil(Math.sqrt(n * 2))); c++) {
        const rows = Math.ceil(n / c);
        const cost = Math.abs(Math.log(c / rows / 1.5)) + (c * rows - n) / n;
        if (cost < best) { best = cost; columns = c; }
      }
      const rows = Math.ceil(n / columns);
      const w = columns * 100, h = rows * 88 + 23;
      if (x > 0 && x + w > targetWidth) { x = 0; y += rowHeight + 12; rowHeight = 0; }
      zones.push({ x, y, width: w, height: h, title: title(group), count: n, level: "group" });
      group.items.forEach((artifact, i) => {
        const row = Math.floor(i / columns);
        const tileWidth = w / Math.min(columns, n - row * columns);
        tiles.push({ artifact, x: x + i % columns * tileWidth, y: y + 23 + row * 88, width: tileWidth, height: 88 });
      });
      rowHeight = Math.max(rowHeight, h);
      usedWidth = Math.max(usedWidth, x + w);
      x += w + 12;
    }
    top = y + rowHeight + 22;
  }
  return { tiles, bounds: { x: 0, y: 0, width: usedWidth, height: top - 15 }, zones };
}

export const timeStep = 250;
export function timelineDomain(all: readonly Artifact[]) {
  const ranges = all.flatMap(r => { const span = years(r); return span ? [span] : []; });
  if (!ranges.length) return { start: 0, end: timeStep };
  const start = Math.floor(Math.min(...ranges.map(r => r.start)) / timeStep) * timeStep;
  const end = (Math.floor(Math.max(...ranges.map(r => r.end)) / timeStep) + 1) * timeStep;
  return { start, end };
}
export const timeX = (plot: Plot, year: number) => (year - plot.start) / plot.step * plot.binWidth;

export function timeScene(items: readonly Artifact[], domain: { start: number; end: number }): DimensionScene {
  const bins = Array.from({ length: (domain.end - domain.start) / timeStep }, (_, i) => ({
    start: domain.start + i * timeStep,
    records: [] as Artifact[],
  }));
  for (const r of items) {
    const span = years(r);
    if (span) bins[Math.floor((midpoint(span) - domain.start) / timeStep)].records.push(r);
  }
  const binWidth = 168, lanes = 3, tileHeight = 59, tileWidth = 53;
  const max = Math.max(1, ...bins.map(b => Math.ceil(b.records.length / lanes)));
  const axisY = max * tileHeight + 36;
  const tiles = bins.flatMap((bin, i) => [...bin.records].sort((a, b) =>
    midpoint(years(a)!) - midpoint(years(b)!) || natural(a, b)).map((artifact, j) => ({
    artifact, x: i * binWidth + 4 + j % lanes * tileWidth,
    y: axisY - 14 - (Math.floor(j / lanes) + 1) * tileHeight, width: tileWidth, height: tileHeight,
  })));
  const plot: Plot = { ...domain, axisY, binWidth, step: timeStep,
    bins: bins.map(b => ({ start: b.start, count: b.records.length, top: axisY - 14 - Math.ceil(b.records.length / lanes) * tileHeight })) };
  return { tiles, bounds: { x: -26, y: 0, width: binWidth * bins.length + 55, height: axisY + 76 }, plot };
}
