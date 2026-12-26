export const palette = ["#C49A62","#AC7068","#548B76","#B7AA72","#527D98","#817C9A","#98785A","#87928B"];
export const groups = ["丝织","纤维与织物","陶瓷","金属","玉石玻璃","纸墨","木竹漆器","其他"];
const relevant = [
  /^(丝绸|丝|丝线|绒丝|绢|绸|锦|缎|缎纹织|纱织|织锦)$/,
  /麻|毛|棉|纤维|织物|纶|布|线|锦|绫|缎|绣品|丝|草|毡/,
  /陶|瓷|釉|炻|钴|化妆土|瓦/,
  /金|银|铜|钢|锡|铁|铝|钴|珐琅/,
  /玉|石|玻璃|琥珀|玛瑙/,
  /纸|墨|铅笔|水彩|颜料/,
  /漆|竹|木/,
  /./,
];

const silkOrder = ["丝", "绢", "丝绸", "锦", "缎", "丝线", "绒丝"];
export function splitMaterials(rows, extra = {}) {
  const buckets = groups.map((name,i) => ({name, color: palette[i], total:0, terms:new Map()}));
  const seen = new Set();
  for (const row of rows) {
    const id = String(row.Main_ID);
    if (row.group < 0 || seen.has(id)) continue;
    seen.add(id);
    const bucket = buckets[row.group];
    bucket.total++;
    const terms = new Set(row.tags);
    if (row.group === 0) {
      Object.keys(extra[id] ?? {}).forEach(t => terms.add(t));
      for (const t of row.技法 ?? []) if (["缎纹织","织锦"].includes(t)) terms.add(t);
    }
    for (const term of terms) {
      if (!relevant[row.group].test(term)) continue;
      bucket.terms.set(term, (bucket.terms.get(term) ?? 0) + 1);
    }
  }
  return buckets.map(({terms,...bucket},index) => ({
    ...bucket, terms: [...terms].map(([name,count])=>({name,count,
      kind: ["织锦","缎纹织","纱织"].includes(name) ? "织法" : "材质"}))
      .sort((a,b)=> {
        if(index === 0 && a.kind === "材质" && b.kind === "材质") return silkOrder.indexOf(a.name)-silkOrder.indexOf(b.name);
        return a.kind.localeCompare(b.kind,"zh") || b.count-a.count || a.name.localeCompare(b.name,"zh");
      })
  }));
}

// The canvas and interactive ring share a centre and the same radius calculation.
export function orbitRadius(w,h) {
  if(w>=880) return Math.max(75,Math.min(.46*h-36,w/2-275));
  return Math.max(75, Math.min(h/2-44, w/2-(w>565 ? 148 : 40)));
}

export const TAU = Math.PI * 2;
export const shortest = radians => Math.atan2(Math.sin(radians), Math.cos(radians));
export const clamp01 = value => Math.max(0,Math.min(1,value));
export const ease = t => t*t*(3-2*t);

// A single, reversible timeline. During folding only the latest intent survives.
export const timing={first:665,short:345,fold:90,bloom:370}
export class FlowerMotion {
  quick=false;
  phase = "idle";
  rotationAngle = 0;
  velocity = 0;
  selected = -1;
  open = -1;
  page = 0;
  elapsed = 0;
  growth = 0;
  pending = null;

  reset() {
    Object.assign(this, new FlowerMotion());
  }
  choose(index) {
    const target = this.phase === "folding" ? this.pending?.index : this.selected;
    this.request(index === target ? -1 : index, 0);
  }
  request(index,page) {
    this.quick=index>=0 && this.selected>=0 && index!==this.selected;
    this.foldTime=this.open>=0 && this.quick ? timing.fold*this.growth/930 : 0;
    this.velocity = 0;
    if (this.open >= 0) {
      this.pending = {index,page};
      this.phase = "folding";
    } else this.align(index,page);
  }
  align(index,page) {
    this.pending = null;
    this.selected = index;
    this.page = page;
    this.open = -1;
    this.growth = this.elapsed = 0;
    this.phase = index < 0 ? "idle" : "aligning";
    this.from = this.rotationAngle;
    this.delta = shortest(-index*TAU/8 - this.from);
  }
  beginDrag() {
    const current = this.rotationAngle;
    this.reset();
    this.phase = "dragging";
    this.rotationAngle = current;
  }
  dragBy(delta,ms) {
    if(this.phase !== "dragging") return;
    this.rotationAngle += delta;
    this.velocity = Math.max(-0.004,Math.min(0.004,delta/Math.max(8,ms)));
  }
  endDrag(inertia) {
    if(this.phase !== "dragging") return;
    this.phase = "idle";
    if(!inertia) this.velocity = 0;
  }
  tick(ms,running,keyboardFocused,reduced) {
    if (this.phase === "idle") {
      const target = running && !keyboardFocused && !reduced ? TAU/90000 : 0;
      const decay = keyboardFocused ? 80 : 235;
      this.velocity += (target-this.velocity)*(1-Math.exp(-ms/decay));
      if (Math.abs(this.velocity)<1e-7 || reduced) this.velocity=0;
      this.rotationAngle = shortest(this.rotationAngle + ms*this.velocity);
    } else if(this.phase === "aligning") {
      this.elapsed += ms;
      this.rotationAngle = this.from + this.delta * ease(reduced ? 1 : clamp01(this.elapsed/(this.quick?timing.short-this.foldTime:580)));
      const delay=this.quick?timing.short-this.foldTime:timing.first;
      if(reduced || this.elapsed >= delay) {
        this.growth=reduced?930:Math.min(930,(this.elapsed-delay)*(this.quick?930/timing.bloom:1));
        this.open = this.selected;
        this.phase = this.growth>=930?"expanded":"blooming";
      }
    } else if(this.phase === "blooming") {
      this.growth = reduced ? 930 : Math.min(930,this.growth+ms*(this.quick?930/timing.bloom:1));
      if(this.growth >= 930) this.phase="expanded";
    } else if(this.phase === "folding") {
      this.growth = reduced ? 0 : Math.max(0,this.growth-ms*(this.quick?930/timing.fold:1.65));
      if(this.growth===0) {
        const {index,page}=this.pending;
        if(index===this.open) {
          this.page=page;
          this.pending=null;
          this.phase="blooming";
        } else this.align(index,page);
      }
    }
  }
}

export function crownLayout(width) {
  const capacity=width>=510 ? 7 : width>=390 ? 5 : 3;
  const length=Math.min(242, Math.max(124,(width-32)/(capacity===3?1.56:1.98)));
  return {capacity,length};
}

export function petalsFor(terms,width) {
  const {length,capacity}=crownLayout(width);
  const n=terms.length;
  const step=Math.min(138/Math.max(1,n-1),capacity===7?28:capacity===5?33:40);
  const max=Math.max(...terms.map(t=>t.count),1);
  return [...terms].sort((a,b)=>b.count-a.count).map((term,i)=>{
    const slot=(i%2 ? -1 : 1)*(Math.floor(i/2)+ (n%2 ? (i%2) : .5));
    const len=length*(.83+.17*Math.sqrt(term.count/max));
    const breadth=Math.min(90,Math.max(54,len*step*Math.PI/180*.76));
    const lines=term.name.length>3 ? [term.name.slice(0,2),term.name.slice(2)] : [term.name];
    return {...term,slot,deg:slot*step,len,breadth,lines,delay:Math.abs(slot)*55};
  }).sort((a,b)=>Math.abs(b.slot)-Math.abs(a.slot));
}
