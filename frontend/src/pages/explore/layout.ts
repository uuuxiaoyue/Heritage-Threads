import { byTerm, families } from "./motifs";
import type { Artifact } from "./records";

interface Point { x: number; y: number }
interface Rect extends Point { width: number; height: number }
interface Entry { artifact: Artifact; target: Point; ratio: number }
export interface Tile extends Rect { artifact: Artifact }

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
const center = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
const dist = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const identity = (a: Artifact, b: Artifact) => a.id.localeCompare(b.id, "en");
function average(points: Point[], fallback: Point): Point {
  if (!points.length) return fallback;
  return {
    x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
    y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
  };
}

// Five anchors can be assigned exhaustively. Common combinations pull their
// members towards neighboring anchors; the empty family in a sample takes no space.
function anchors(items: Artifact[], width: number, height: number) {
  const active = families.filter(f => items.some(a => a.families.includes(f.key)));
  const spots = active.map((_, i) => {
    const theta = (i / active.length - 0.41) * 2 * Math.PI;
    return { x: width * (0.5 + 0.39 * Math.cos(theta)), y: height * (0.5 + 0.43 * Math.sin(theta)) };
  });
  const frequencies = active.map(a => active.map(b => items.filter(r =>
    r.families.includes(a.key) && r.families.includes(b.key)).length));
  let selected: number[] = [], best = Infinity;
  function assign(order: number[], score: number) {
    if (order.length === active.length) {
      if (score < best) { best = score; selected = order; }
      return;
    }
    for (let i = 0; i < spots.length; i++) {
      if (order.includes(i)) continue;
      const cost = order.reduce((sum, j, k) => sum + frequencies[order.length][k] * dist(spots[i], spots[j]), 0);
      if (score + cost <= best) assign([...order, i], score + cost);
    }
  }
  assign([], 0);
  return new Map(active.map((f, i) => [f.key, spots[selected[i]]]));
}

export function motifTargets(items: Artifact[], width: number, height: number) {
  const roots = anchors(items, width, height);
  const terms = new Map<string, Point>();
  const mid = { x: width / 2, y: height / 2 };
  for (const f of families) {
    const root = roots.get(f.key);
    if (!root) continue;
    const present = f.terms.filter(t => items.some(r => r.terms.includes(t)));
    present.forEach((term, i) => {
      // Within a family, term positions lean toward the families they co-occur with.
      const peers = items.filter(r => r.terms.includes(term)).flatMap(r => r.families)
        .filter(k => k !== f.key).map(k => roots.get(k)!);
      const peer = average(peers, root);
      const angle = i * 2 * Math.PI / present.length;
      terms.set(term, {
        x: root.x + Math.cos(angle) * width * 0.135 + (peer.x - root.x) * 0.12,
        y: root.y + Math.sin(angle) * height * 0.14 + (peer.y - root.y) * 0.12,
      });
    });
  }
  return items.map(artifact => {
    const groupTargets = artifact.families.map(key => average(
      artifact.terms.filter(term => byTerm.get(term)?.family.key === key).map(term => terms.get(term)!),
      roots.get(key) ?? mid,
    ));
    return { artifact, target: average(groupTargets, mid) };
  });
}

const unit = 5 / 3;
const cellArea = 3600;
// Equal-area orientations on an integer lattice, used only to snap shared edges.
const sides = [40, 45, 48, 50, 60, 72, 75, 80, 90];
const right = (a: Rect) => a.x + a.width;
const bottom = (a: Rect) => a.y + a.height;

function overlaps(a: Rect, b: Rect) {
  return Math.min(right(a), right(b)) > Math.max(a.x, b.x)
    && Math.min(bottom(a), bottom(b)) > Math.max(a.y, b.y);
}

function sharedEdge(a: Rect, b: Rect) {
  const dx = Math.min(right(a), right(b)) - Math.max(a.x, b.x);
  const dy = Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y);
  if (Math.abs(dx) < 1e-6) return Math.max(0, dy);
  if (Math.abs(dy) < 1e-6) return Math.max(0, dx);
  return 0;
}

export const touching = (a: Rect, b: Rect) => sharedEdge(a, b) > 1e-6;

function adjacency(items: Artifact[]) {
  const familyPairs = new Map<string, number>();
  const memberships = new Map<string, number>();
  const pair = (a: string, b: string) => [a, b].sort().join("|");
  for (const r of items) {
    for (const a of r.families) {
      memberships.set(a, (memberships.get(a) ?? 0) + 1);
      for (const b of r.families) {
        if (a >= b) continue;
        const key = pair(a, b);
        familyPairs.set(key, (familyPairs.get(key) ?? 0) + 1);
      }
    }
  }
  const similarity = new Map<string, number>();
  function measure(a: Artifact, b: Artifact) {
    if (!a.terms.length || !b.terms.length) return 0;
    const id = pair(a.id, b.id);
    const cached = similarity.get(id);
    if (cached !== undefined) return cached;
    const terms = a.terms.filter(t => b.terms.includes(t)).length;
    const families = a.families.filter(f => b.families.includes(f)).length;
    let cooccurrence = 0;
    for (const f of a.families) {
      for (const g of b.families) {
        if (f !== g) cooccurrence += (familyPairs.get(pair(f, g)) ?? 0)
          / Math.sqrt(memberships.get(f)! * memberships.get(g)!);
      }
    }
    const value = 0.68 * terms / (a.terms.length + b.terms.length - terms)
      + 0.24 * families / Math.max(1, a.families.length + b.families.length - families)
      + 0.08 * cooccurrence / Math.max(1, a.families.length * b.families.length)
      + (a.combination === b.combination ? 0.18 : 0);
    similarity.set(id, value);
    return value;
  }
  return measure;
}

function expand(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(right(a), right(b)) - x, height: Math.max(bottom(a), bottom(b)) - y };
}

// An unfilled slit narrower than the smallest tile is expensive. This favors
// filling a recess or continuing a shared seam over opening a thin channel.
function slit(a: Rect, b: Rect) {
  const dx = Math.min(right(a), right(b)) - Math.max(a.x, b.x);
  const dy = Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y);
  const gap = dx < 0 ? -dx : -dy;
  const contact = dx < 0 ? dy : dx;
  return contact > 0 && gap > 0 && gap < 27 ? contact * (1 - gap / 27) : 0;
}

type Score = ReturnType<typeof adjacency>;

function grow(entries: Entry[], affinity: Score) {
  const first = entries[0];
  const firstWidth = sides.reduce((a, b) =>
    Math.abs(Math.log(a * a / cellArea / first.ratio)) <= Math.abs(Math.log(b * b / cellArea / first.ratio)) ? a : b);
  let bounds: Rect = { x: Math.round(first.target.x - firstWidth / 2),
    y: Math.round(first.target.y - cellArea / firstWidth / 2), width: firstWidth, height: cellArea / firstWidth };
  const tiles: Tile[] = [{ ...bounds, artifact: first.artifact }];

  for (const entry of entries.slice(1)) {
    let best: Rect | undefined, bestCost = Infinity;
    const seen = new Set<string>();
    const links = tiles.map(t => affinity(entry.artifact, t.artifact));
    const shapes = sides.map(width => {
      const height = cellArea / width;
      return { width, height, error: Math.abs(Math.log(width / height / entry.ratio)) };
    }).sort((a, b) => a.error - b.error).slice(0, 6);
    for (const { width, height, error } of shapes) {
      function consider(x: number, y: number) {
        const key = x + "/" + y + "/" + width;
        if (seen.has(key)) return;
        seen.add(key);
        const candidate = { x, y, width, height };
        const envelope = expand(bounds, candidate);
        const extension = (envelope.width * envelope.height - bounds.width * bounds.height) / cellArea;
        const position = dist(center(candidate), entry.target) / cellArea;
        const cost = 0.23 * position + 0.88 * error ** 2 + extension * 0.34;
        let seam = 0, relation = 0, gaps = 0;
        for (let i = 0; i < tiles.length; i++) {
          const t = tiles[i];
          if (overlaps(candidate, t)) return;
          const shared = sharedEdge(candidate, t);
          seam += shared;
          relation += shared * links[i];
          gaps += slit(candidate, t);
        }
        if (seam < 8) return;
        const score = cost + (width + height - seam) / 47 - relation / 28 + gaps / 72;
        if (score < bestCost) { bestCost = score; best = candidate; }
      }
      function align(start: number, old: number, size: number, target: number) {
        return [start, start + old - size, Math.round(start + (old - size) / 2),
          clamp(Math.round(target - size / 2), start - size + 13, start + old - 13)];
      }
      for (const t of tiles) {
        for (const y of align(t.y, t.height, height, entry.target.y)) {
          consider(t.x - width, y);
          consider(right(t), y);
        }
        for (const x of align(t.x, t.width, width, entry.target.x)) {
          consider(x, t.y - height);
          consider(x, bottom(t));
        }
      }
    }
    if (!best) throw Error("无法在连续边缘安放纹片");
    tiles.push({ ...best, artifact: entry.artifact });
    bounds = expand(bounds, best);
  }
  return tiles;
}

// Refine labels on the fixed geometry. All shared edges participate, so an
// overlap of specific terms can outweigh a broad family match.
function refine(tiles: Tile[], entries: Entry[], affinity: Score) {
  const inputs = new Map(entries.map(e => [e.artifact.id, e]));
  const neighbors = tiles.map((a, i) => tiles.flatMap((b, j) => {
    const length = i === j ? 0 : sharedEdge(a, b);
    return length ? [{ j, weight: length / 60 }] : [];
  }));
  function cost(i: number) {
    const t = tiles[i], e = inputs.get(t.artifact.id)!;
    return 0.28 * dist(center(t), e.target) / cellArea
      + 1.6 * Math.log(t.width / t.height / e.ratio) ** 2
      - neighbors[i].reduce((sum, n) => sum + n.weight * affinity(t.artifact, tiles[n.j].artifact), 0);
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < tiles.length; i++) {
      for (let j = i + 1; j < tiles.length; j++) {
        const a = tiles[i], b = tiles[j];
        if (dist(center(a), center(b)) > cellArea * 13) continue;
        const affected = [i, j, ...neighbors[i].map(n => n.j), ...neighbors[j].map(n => n.j)];
        const indices = new Set(affected);
        let initial = 0, revised = 0;
        for (const k of indices) initial += cost(k);
        [a.artifact, b.artifact] = [b.artifact, a.artifact];
        for (const k of indices) revised += cost(k);
        if (revised >= initial - 1e-8) [a.artifact, b.artifact] = [b.artifact, a.artifact];
      }
    }
  }
}

export function layoutMosaic(artifacts: readonly Artifact[], ratios: ReadonlyMap<string, number>) {
  const items = [...artifacts].sort(identity);
  if (!items.length) return { tiles: [] as Tile[], bounds: { x: 0, y: 0, width: 1, height: 1 } };
  const width = Math.sqrt(items.length * cellArea * 1.64), height = items.length * cellArea / width;
  const middle = { x: width / 2, y: height / 2 };
  const entries = motifTargets(items, width, height).map(e => ({
    ...e, ratio: clamp(ratios.get(e.artifact.id) || 1, 0.49, 2.04),
  })).sort((a, b) => dist(a.target, middle) - dist(b.target, middle)
    || a.artifact.combination.localeCompare(b.artifact.combination, "zh") || identity(a.artifact, b.artifact));
  const affinity = adjacency(items);
  const placed = grow(entries, affinity);
  refine(placed, entries, affinity);
  const tiles = placed.map(t => ({ artifact: t.artifact, x: t.x * unit, y: t.y * unit, width: t.width * unit, height: t.height * unit }));
  const { x, y, width: tileWidth, height: tileHeight } = tiles[0];
  return { tiles, bounds: tiles.reduce<Rect>(expand, { x, y, width: tileWidth, height: tileHeight }) };
}
