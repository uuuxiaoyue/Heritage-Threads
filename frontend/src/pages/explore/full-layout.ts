import { layoutMosaic, motifTargets, type Tile } from "./layout";
import { byTerm } from "./motifs";
import type { Artifact } from "./records";
import { fullCategoryScene, fullMaterialScene, missingScene, timeScene, type Box, type DimensionScene } from "./view-layouts";
import type { Dimension, Years } from "./dimensions";

const SIZE = 36;
const unit = 14;
const shapes = [{ w: 6, h: 6 }, { w: 4, h: 9 }, { w: 9, h: 4 }];
const step = 16_384;
const keyOf = (x: number, y: number) => (y + 8192) * step + x + 8192;
const coords = (key: number) => ({ x: key % step - 8192, y: Math.floor(key / step) - 8192 });
const sq = (x: number) => x * x;

export function fullMotif(items: readonly Artifact[]): DimensionScene {
  if (!items.length) return missingScene(items);
  const width = Math.sqrt(items.length * SIZE * 1.58), height = items.length * SIZE / width;
  const ordered = motifTargets([...items].sort((a,b) => a.id.localeCompare(b.id,"en")), width, height);
  ordered.sort((a,b) => sq(a.target.x - width / 2) + sq(a.target.y - height / 2)
    - sq(b.target.x - width / 2) - sq(b.target.y - height / 2)
    || a.artifact.combination.localeCompare(b.artifact.combination,"zh") || a.artifact.id.localeCompare(b.artifact.id,"en"));
  const occupied = new Map<number, number>(), frontier = new Set<number>();
  const columns = new Map<number, { min: number; max: number }>();
  const rows = new Map<number, { min: number; max: number }>();
  const tiles: Tile[] = [];
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const [i, entry] of ordered.entries()) {
    const r = entry.artifact;
    const preferred = /瓶|罐|塔|立像|像轴/.test(r.row.名称 + r.row.分类.join("")) ? 0.74 : 1.05;
    const aspectCost: number[] = [];
    for (const { w, h } of shapes) aspectCost[w] = Math.abs(Math.log(w / h / preferred)) * .4;
    let best = { x: Math.round(entry.target.x - 3), y: Math.round(entry.target.y - 3), w: 6, h: 6 };
    if (i) {
      const closest: { x: number; y: number; d: number }[] = [];
      for (const key of frontier) {
        const p = coords(key), d = sq(p.x - entry.target.x) + sq(p.y - entry.target.y);
        if (closest.length === 12 && d >= closest[11].d) continue;
        // Ignore deep slits that cannot hold even the short side of a tile.
        const corridor = (dx: number, dy: number) =>
          !occupied.has(keyOf(p.x + dx, p.y + dy)) &&
          !occupied.has(keyOf(p.x + dx * 2, p.y + dy * 2)) &&
          !occupied.has(keyOf(p.x + dx * 3, p.y + dy * 3));
        if (!corridor(0,1) && !corridor(0,-1) && !corridor(1,0) && !corridor(-1,0)) continue;
        const index = closest.findIndex(q => q.d > d);
        if (index < 0) closest.push({ ...p, d }); else closest.splice(index, 0, { ...p, d });
        if (closest.length > 12) closest.pop();
      }
      let bestScore = Infinity;
      const seen = new Set<string>(), links = new Map<number, number>();
      const similarity = (neighbor: number) => {
        const old = links.get(neighbor);
        if (old !== undefined) return old;
        const peer = ordered[neighbor].artifact;
        const m = r.terms.filter(t => peer.terms.includes(t)).length;
        const g = r.families.filter(t => peer.families.includes(t)).length;
        const score = m / Math.max(1, r.terms.length + peer.terms.length - m) + 0.22 * g / Math.max(1, r.families.length + peer.families.length - g);
        links.set(neighbor, score);
        return score;
      };
      function consider(x: number, y: number, w: number, h: number, exterior = false) {
        const area = (Math.max(right,x+w)-Math.min(left,x))*(Math.max(bottom,y+h)-Math.min(top,y));
        const distance = sq(x+w/2-entry.target.x)+sq(y+h/2-entry.target.y);
        const base = 0.1 * distance/SIZE + 0.46*(area-(right-left)*(bottom-top))/SIZE + aspectCost[w];
        // Even a full-length, perfectly matched seam cannot recover this cost.
        if (base + (w+h)*0.22 - 1.22*(2*w+2*h)*0.60 > bestScore) return;
        const k = x + "," + y + "," + w;
        if (seen.has(k)) return;
        seen.add(k);
        if (!exterior) for (let yy = y; yy < y+h; yy++) for (let xx = x; xx < x+w; xx++)
          if (occupied.has(keyOf(xx,yy))) return;
        let seam = 0, related = 0;
        const edge = (a: number,b: number) => {
          const n = occupied.get(keyOf(a,b));
          if (n !== undefined) { seam++; related += similarity(n); }
        };
        for (let xx=x;xx<x+w;xx++) { edge(xx,y-1); edge(xx,y+h); }
        for (let yy=y;yy<y+h;yy++) { edge(x-1,yy); edge(x+w,yy); }
        if (!seam) return;
        const cost = base + (w+h-seam)*0.22 - related*0.38;
        if (cost < bestScore) { bestScore = cost; best = {x,y,w,h}; }
      }
      for (const p of closest) for (const {w,h} of shapes) {
        for (const dx of [0, Math.floor(w/2), w-1]) {
          consider(p.x-dx,p.y,w,h); consider(p.x-dx,p.y-h+1,w,h);
        }
        for (const dy of [0, Math.floor(h/2), h-1]) {
          consider(p.x,p.y-dy,w,h); consider(p.x-w+1,p.y-dy,w,h);
        }
      }
      // Scan the silhouettes as well as nearby gaps. Sliding a footprint
      // along a silhouette guarantees a seam without growing a thin spoke.
      for (const {w,h} of shapes) {
        for (let x=left-w+2; x<=right-2; x+=2) {
          let above=Infinity, below=-Infinity;
          for (let xx=x;xx<x+w;xx++) {
            const span=columns.get(xx);
            if (span) { above=Math.min(above,span.min); below=Math.max(below,span.max); }
          }
          if (Number.isFinite(above)) { consider(x,above-h,w,h,true); consider(x,below,w,h,true); }
        }
        for (let y=top-h+2; y<=bottom-2; y+=2) {
          let before=Infinity, after=-Infinity;
          for (let yy=y;yy<y+h;yy++) {
            const span=rows.get(yy);
            if (span) { before=Math.min(before,span.min); after=Math.max(after,span.max); }
          }
          if (Number.isFinite(before)) { consider(before-w,y,w,h,true); consider(after,y,w,h,true); }
        }
      }
      if (!Number.isFinite(bestScore)) throw Error("无法在镶嵌边界安放器物");
    }
    const {x,y,w,h} = best;
    for (let yy=y;yy<y+h;yy++) for (let xx=x;xx<x+w;xx++) {
      const k = keyOf(xx,yy); occupied.set(k,i); frontier.delete(k);
    }
    const push = (a: number,b: number) => { const k=keyOf(a,b); if (!occupied.has(k)) frontier.add(k); };
    for(let xx=x;xx<x+w;xx++){push(xx,y-1);push(xx,y+h);}
    for(let yy=y;yy<y+h;yy++){push(x-1,yy);push(x+w,yy);}
    for (let xx=x;xx<x+w;xx++) {
      const span=columns.get(xx);
      columns.set(xx, { min: Math.min(y,span?.min ?? y), max: Math.max(y+h,span?.max ?? y+h) });
    }
    for (let yy=y;yy<y+h;yy++) {
      const span=rows.get(yy);
      rows.set(yy, { min: Math.min(x,span?.min ?? x), max: Math.max(x+w,span?.max ?? x+w) });
    }
    left=Math.min(left,x);right=Math.max(right,x+w);top=Math.min(top,y);bottom=Math.max(bottom,y+h);
    tiles.push({artifact:r,x:x*unit,y:y*unit,width:w*unit,height:h*unit});
  }
  return {tiles,bounds:{x:left*unit,y:top*unit,width:(right-left)*unit,height:(bottom-top)*unit}};
}

export type Job = { items: Artifact[] } & (
  | { dimension: Dimension; missing: true }
  | { dimension: Exclude<Dimension, "time">; missing: false }
  | { dimension: "time"; missing: false; domain: Years; timeLanes: number }
);
export function fullLayout(job: Job): DimensionScene {
  if (!job.items.length) return missingScene(job.items);
  if (job.missing) return missingScene(job.items);
  if (job.dimension === "motif") return job.items.length <= 100 ? layoutMosaic(job.items,new Map()) : fullMotif(job.items);
  if (job.dimension === "time") return timeScene(job.items,job.domain,job.timeLanes);
  if (job.dimension === "material") return fullMaterialScene(job.items);
  return fullCategoryScene(job.items);
}

export function fitLabel(box: Box, k: number) {
  return box.width * k >= 48;
}

// Canvas needs a resolved CSS color, so use family base colors at overview scale.
export const overviewTermColor = (term: string) => byTerm.get(term)?.family.color ?? "#87978b";

