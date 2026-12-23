import { families } from "./motifs";
import type { Tile } from "./layout";

type Side = "top" | "right" | "bottom" | "left";
type Box = { x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };
const width = 104, height = 23;
const sides: Side[] = ["top", "right", "bottom", "left"];
const gap = 16;
const overlap = (a: Box, b: Box, clearance = 0) =>
  a.x < b.x + b.width + clearance && a.x + a.width + clearance > b.x
  && a.y < b.y + b.height + clearance && a.y + a.height + clearance > b.y;

function position(tile: Tile, side: Side): { box: Box; start: Point; end: Point } {
  const x = tile.x + tile.width / 2, y = tile.y + tile.height / 2;
  if (side === "top") return {
    box: { x: x - width / 2, y: tile.y - gap - height, width, height },
    start: { x, y: tile.y - 4 }, end: { x, y: tile.y - gap },
  };
  if (side === "bottom") return {
    box: { x: x - width / 2, y: tile.y + tile.height + gap, width, height },
    start: { x, y: tile.y + tile.height + 4 }, end: { x, y: tile.y + tile.height + gap },
  };
  if (side === "left") return {
    box: { x: tile.x - gap - width, y: y - height / 2, width, height },
    start: { x: tile.x - 4, y }, end: { x: tile.x - gap, y },
  };
  return {
    box: { x: tile.x + tile.width + gap, y: y - height / 2, width, height },
    start: { x: tile.x + tile.width + 4, y }, end: { x: tile.x + tile.width + gap, y },
  };
}

function outward(tile: Tile, side: Side, all: Tile[]) {
  const x = tile.x + tile.width / 2, y = tile.y + tile.height / 2;
  return !all.some(other => {
    if (other === tile) return false;
    if (side === "left" || side === "right") {
      return other.y < y && y < other.y + other.height && (side === "left" ? other.x < tile.x : other.x > tile.x);
    }
    return other.x < x && x < other.x + other.width && (side === "top" ? other.y < tile.y : other.y > tile.y);
  });
}

export function annotateRegions(tiles: Tile[]) {
  const marks: (ReturnType<typeof position> & { key: string; name: string; color: string; side: Side })[] = [];
  const active = families.map(family => ({ family, members: tiles.filter(t => t.artifact.families.includes(family.key)) }))
    .filter(r => r.members.length).sort((a, b) => a.members.length - b.members.length);
  for (const { family, members } of active) {
    let x = 0, y = 0, total = 0;
    for (const tile of members) {
      const weight = 1 / tile.artifact.families.length;
      x += weight * (tile.x + tile.width / 2);
      y += weight * (tile.y + tile.height / 2);
      total += weight;
    }
    const candidates = members.flatMap(tile => sides.filter(side => outward(tile, side, tiles)).map(side => {
      const p = position(tile, side);
      const d = Math.hypot(p.start.x - x / total, p.start.y - y / total);
      const score = d + 38 * (tile.artifact.families.length - 1) + (side === "left" || side === "right" ? 13 : 0);
      return { ...p, side, score };
    })).sort((a, b) => a.score - b.score);
    const best = candidates.find(c => !tiles.some(t => overlap(c.box, t, 5))
      && !marks.some(m => overlap(c.box, m.box, 10)));
    if (best) marks.push({ ...best, key: family.key, name: family.name, color: family.color });
  }
  return marks;
}

export function annotationBounds(bounds: Box, labels: ReturnType<typeof annotateRegions>) {
  const left = Math.min(bounds.x, ...labels.map(l => l.box.x));
  const top = Math.min(bounds.y, ...labels.map(l => l.box.y));
  const right = Math.max(bounds.x + bounds.width, ...labels.map(l => l.box.x + l.box.width));
  const bottom = Math.max(bounds.y + bounds.height, ...labels.map(l => l.box.y + l.box.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}
