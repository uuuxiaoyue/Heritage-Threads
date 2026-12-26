<script setup lang="ts">
import {computed, onMounted, onUnmounted, ref, shallowReactive, watch, useId} from "vue";
import {FlowerMotion, shortest, orbitRadius, crownLayout, petalsFor, ease, clamp01,
  type Bucket, type Term} from "./orbit";

const props=defineProps<{buckets:Bucket[],running:boolean,material:number}>();
const emit=defineEmits<{rotate:[angle:number];pick:[index:number]}>();
const id="corolla-"+useId();
const root=ref<HTMLElement>();
const w=ref(0), h=ref(0);
const motion=shallowReactive(new FlowerMotion());
const radius=computed(()=>orbitRadius(w.value,h.value));
const layout=computed(()=>crownLayout(w.value));
const total=computed(()=>props.buckets.reduce((n,b)=>n+b.total,0));
const largest=computed(()=>Math.max(1,...props.buckets.map(b=>b.total)));
const group=computed(()=>props.buckets[motion.open]);
const sheets=computed(()=>{
  const list:Term[][]=[];
  const {capacity}=layout.value;
  for(const kind of ["材质","织法"]){
    const terms=(group.value?.terms ?? []).filter(t=>t.kind===kind).sort((a,b)=>b.count-a.count);
    for(let i=0;i<terms.length;i+=capacity) list.push(terms.slice(i,i+capacity));
  }
  return list;
});
const petals=computed(()=>petalsFor(sheets.value[motion.page] ?? [],w.value));
const tip=ref(""), pinned=ref("");
const showCrown=computed(()=>motion.selected>=0);
const holdSpace=ref(false);
const groupLabel=(b:Bucket)=>b.name+" · "+b.total.toLocaleString()+" 件 · 占已分组 "+(100*b.total/Math.max(1,total.value)).toFixed(1)+"%";
const termLabel=(t:Term)=>t.name+" · "+t.kind+" · "+t.count.toLocaleString()+" 件 · 组内 "+(100*t.count/group.value.total).toFixed(1)+"%";
const diameter=(b:Bucket)=> Math.min(57,w.value/6.6)+Math.sqrt(b.total/largest.value)*(w.value<400?10:18);
const stroke="M0 0 C-6 -19 -23 -30 -40 -51 C-56 -69 -46 -81 -24 -88 C-12 -92 -7 -94 0 -100 C7 -94 12 -92 24 -88 C46 -81 56 -69 40 -51 C23 -30 6 -19 0 0Z";
function progress(delay:number,start:number,end:number){
  return ease(clamp01((motion.growth-delay-start)/(end-start)));
}
const layers=computed(()=>petals.value.map(p=>{
  const grow=progress(p.delay,120,500);
  return {...p,outline:progress(p.delay,0,180), glaze:progress(p.delay,350,650),
    letters:progress(p.delay,500,750), sx:p.breadth/100*(.45+.55*grow),sy:p.len/100*(.48+.52*grow)};
}));
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
let observer:ResizeObserver;
let repaintUntil=0;
watch(()=>props.material,()=>{repaintUntil=performance.now()+1750});
let focused=false,last=0,frame=0;
let drag:{id:number;x:number;y:number;start:number;time:number;target:Element;moved:boolean}|null=null;
function paint(){
  const angle=motion.rotationAngle;
  root.value?.style.setProperty("--turn",angle+"rad");
  emit("rotate",angle);
}
function tick(now:number){
  const dt=Math.min(64,Math.max(0,now-last));
  last=now;
  const before=motion.rotationAngle;
  if(!document.hidden && !drag) motion.tick(dt,props.running,focused,reduced.matches);
  if(before!==motion.rotationAngle || (!reduced.matches && (now<repaintUntil || (props.material>=0 && props.running)))) paint();
  frame=requestAnimationFrame(tick);
}
function release(){
  const held=drag;
  drag=null;holdSpace.value=false;
  if(held?.target.hasPointerCapture(held.id)) held.target.releasePointerCapture(held.id);
  motion.endDrag(false);
}
function clearInfo(){tip.value=pinned.value="";}
function close(){
  release();clearInfo();
  if(motion.selected>=0)motion.request(-1,0);
}
function reset(){
  release();clearInfo();motion.reset();paint();
}
defineExpose({reset,toggle});
function toggle(i:number){
  release();clearInfo();motion.choose(i);
  emit("pick",motion.phase==="folding" ? (motion.pending?.index ?? -1) : motion.selected);
}
function pageBy(step:number){
  if(!group.value || sheets.value.length<2)return;
  clearInfo();
  const n=sheets.value.length;
  motion.request(motion.open,((motion.pending?.page ?? motion.page)+step+n)%n);
}
function polar(e:PointerEvent){
  const rect=root.value!.getBoundingClientRect();
  return Math.atan2(e.clientY-rect.top-rect.height/2,e.clientX-rect.left-rect.width/2);
}
function down(e:PointerEvent){
  if(e.button!==0 || drag)return;
  const target=e.currentTarget as Element;
  target.setPointerCapture(e.pointerId);
  drag={target,id:e.pointerId,x:e.clientX,y:e.clientY,start:polar(e),time:e.timeStamp,moved:false};
}
function move(e:PointerEvent){
  if(!drag || drag.id!==e.pointerId)return;
  if(!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;
  if(!drag.moved){holdSpace.value=showCrown.value;motion.beginDrag();clearInfo();drag.moved=true;}
  const next=polar(e);
  motion.dragBy(shortest(next-drag.start),e.timeStamp-drag.time);
  paint();drag.start=next;drag.time=e.timeStamp;
}
function up(e:PointerEvent,i:number){
  if(!drag || drag.id!==e.pointerId)return;
  const held=drag;
  drag=null;holdSpace.value=false;
  if(held.moved)motion.endDrag(!reduced.matches && e.timeStamp-held.time<90);
  else if(i>=0)toggle(i);
  else close();
}
function outside(e:PointerEvent){
  if((e.target as Element).closest('#chart[data-mode="0"] .node.right'))return;
  if(!root.value?.contains(e.target as Node))close();
}
function key(e:KeyboardEvent){
  if(e.key==="Escape")close();
}
function enter(i:number){
  if(!drag && motion.phase==="idle")tip.value=groupLabel(props.buckets[i]);
}
function leave(){tip.value="";}
function focus(e:FocusEvent,i:number){
  focused=(e.target as Element).matches(":focus-visible");
  if(focused)enter(i);
}
watch(()=>layout.value.capacity,()=>{
  motion.page=0;
  if(motion.pending)motion.pending={...motion.pending,page:0};
  clearInfo();
});
onMounted(()=>{
  const el=root.value!;
  const chart=el.parentElement!;
  cleanupChart=()=>{
    chart.style.removeProperty("--crown-space");
  };
  observer=new ResizeObserver(([entry])=>{
    w.value=entry.contentRect.width;h.value=entry.contentRect.height;
    chart.style.setProperty("--crown-space",Math.ceil(Math.max(12,layout.value.length+54-radiusGap()))+"px");
  });
  observer.observe(el);
  document.addEventListener("pointerdown",outside,true);
  document.addEventListener("keydown",key);
  window.addEventListener("blur",release);
  paint();frame=requestAnimationFrame(tick);
});
let cleanupChart=()=>{};
function radiusGap(){return h.value/2-radius.value;}
onUnmounted(()=>{
  release();cancelAnimationFrame(frame);observer.disconnect();cleanupChart();
  document.removeEventListener("pointerdown",outside,true);
  document.removeEventListener("keydown",key);
  window.removeEventListener("blur",release);
});
</script>

<template>
  <div ref="root" class="orbit" role="group" aria-label="全馆材质细分"
    :data-phase="motion.phase" :class="{'reserve-crown':showCrown || holdSpace}"
    :style="{'--length':layout.length+'px','--radius':radius+'px','--tone':group?.color ?? '#b69a65'}">
    <svg v-if="w" :viewBox="[-w/2,-h/2,w,h].join(' ')" class="wheel" aria-label="材质花冠">
      <defs>
        <linearGradient class="corolla" :class="{jade:motion.open===2}" :id="id+'-enamel'" x1="0" y1="1" x2=".15" y2="0">
          <stop stop-color="#151e1c"/>
          <stop offset=".55" stop-color="currentColor" stop-opacity=".62"/>
          <stop offset=".87" stop-color="currentColor"/>
          <stop offset="1" stop-color="#293a32"/>
        </linearGradient>
        <pattern :id="id+'-weave'" width="4" height="3" patternUnits="userSpaceOnUse">
          <path d="M0 0H4 M0 1.5H4 M1 0V3" stroke="#f4dfaf" stroke-width=".19" opacity=".52"/>
        </pattern>
      </defs>
      <g class="rim" aria-hidden="true">
        <circle :r="radius-4" stroke="#a68a575e"/>
        <circle :r="radius" stroke="#b69a6599"/>
        <circle :r="radius+4" stroke="#ddc1878c" stroke-dasharray="1 5"/>
        <g v-for="i in 8" :key="i" :transform="'rotate('+(i*45+22.5)+') translate(0 '+(-radius)+')'">
          <path d="M-24 0 Q-8 0 0 -7 Q8 0 24 0 Q8 0 0 7 Q-8 0 -24 0Z" fill="#202723" stroke="#b69a65"/>
          <path d="M-5 0 0 -3 5 0 0 3Z" fill="#c8a66b"/>
        </g>
      </g>
      <circle :r="radius" class="rail" @pointerdown="down" @pointermove="move" @pointerup="up($event,-1)" @pointercancel="release"/>
      <g v-if="group" :transform="'translate(0 '+(-radius)+')'" class="corolla" :class="{jade:motion.open===2}">
        <g v-for="p in layers" :key="motion.open+'-'+motion.page+p.name"
          class="petal" :transform="'rotate('+p.deg+')'" role="button"
          :tabindex="motion.phase==='expanded'?0:-1" :aria-label="termLabel(p)"
          :class="{live:motion.phase==='expanded'}" @pointerenter="tip=termLabel(p)" @pointerleave="leave"
          @focus="tip=termLabel(p)" @blur="leave" @click="pinned=termLabel(p)"
          @keydown.enter.prevent="pinned=termLabel(p)" @keydown.space.prevent="pinned=termLabel(p)">
          <g :transform="'scale('+p.sx+' '+p.sy+')'">
            <path :d="stroke" fill="#18201e" :opacity="p.glaze"/>
            <path :d="stroke" :fill="'url(#'+id+'-enamel)'" :opacity="p.glaze"/>
            <path :d="stroke" :fill="'url(#'+id+'-weave)'" :opacity="p.glaze"/>
            <path v-for="side in [-1,1]" :key="side" :transform="'scale('+side+' 1)'"
              d="M0 0 C-6 -19 -23 -30 -40 -51 C-56 -69 -46 -81 -24 -88 C-12 -92 -7 -94 0 -100"
              class="gold" pathLength="1" stroke-dasharray="1" :stroke-dashoffset="1-p.outline"/>
            <path :d="stroke" class="gold inner" transform="translate(0 -3) scale(.875 .93)" :opacity="p.glaze"/>
            <g :opacity="p.glaze" class="veins">
              <path d="M0 -10 Q-3 -27 0 -51 Q3 -27 0 -10 M-13 -40 Q-4 -37 0 -26 Q4 -37 13 -40 M0 -95 Q-7 -88 0 -85 Q7 -88 0 -95"/>
              <path v-for="j in 4" :key="j" :d="'M0 -17 Q-'+(j*3)+' -36 -'+(13+j*4)+' -52 M0 -17 Q'+(j*3)+' -36 '+(13+j*4)+' -52'"/>
            </g>
          </g>
          <g :transform="'translate(0 '+(-p.len*.694)+') rotate('+(-p.deg)+')'" :opacity="p.letters" class="inscription">
            <text v-for="(line,i) in p.lines" :key="i" :y="(i-p.lines.length+1)*13-2">{{line}}</text>
            <text y="15" class="number">{{p.count.toLocaleString()}}</text>
          </g>
        </g>
      </g>
    </svg>
    <button v-for="(b,i) in buckets" :key="b.name" class="medal" type="button"
      :style="{'--tone':b.color,'--index':i,'--d':diameter(b)+'px'}"
      :class="{picked:i===motion.selected}" :aria-expanded="motion.open===i"
      :aria-label="(motion.selected===i?'收起':'展开')+'全馆 '+groupLabel(b)"
      @pointerdown="down" @pointermove="move" @pointerup="up($event,i)" @pointercancel="release"
      @click="$event.detail===0 && toggle(i)" @pointerenter="enter(i)" @pointerleave="leave"
      @focus="focus($event,i)" @blur="focused=false;leave()">
      <span>{{b.name}}</span><strong>{{b.total.toLocaleString()}}</strong>
    </button>
    <div v-if="group" class="folio" title="全馆细分 · 同件可含多种材质">
      <button v-if="sheets.length>1" aria-label="上一页细分" @click="pageBy(-1)">‹</button>
      <span>{{group.name}} · {{petals[0]?.kind}}　{{motion.page+1}} / {{sheets.length}}</span>
      <button v-if="sheets.length>1" aria-label="下一页细分" @click="pageBy(1)">›</button>
    </div>
    <output v-if="tip || pinned" aria-live="polite">{{tip || pinned}}</output>
  </div>
</template>

<style scoped>
.orbit{position:absolute;inset:0;height:var(--flower-height);pointer-events:none;z-index:2;--turn:0rad;font-family:"Noto Serif SC",SimSun,serif;color:#e3d3b4}
.wheel{display:block;width:100%;height:100%;overflow:visible;fill:none}
.rim{transform-box:fill-box;transform-origin:center;transform:rotate(var(--turn))}
.rail{pointer-events:stroke;stroke:transparent;stroke-width:26;cursor:grab;touch-action:none}
.orbit button{pointer-events:auto;padding:0;line-height:1.2;user-select:none;color:inherit;font-family:inherit}
.medal{position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;
  border-radius:50%;width:var(--d);height:var(--d);top:50%;left:50%;margin:calc(var(--d)/-2);
  background:radial-gradient(circle,color-mix(in srgb,var(--tone) 16%,#181e1c),#151e1c 72%);
  border:1px solid #b69a65;box-shadow:inset 0 0 0 3px #151c19,inset 0 0 0 4px color-mix(in srgb,var(--tone) 65%,#9d8458);
  --a:calc(var(--turn) + var(--index)*45deg);
  transform:rotate(var(--a)) translateY(calc(-1 * var(--radius))) rotate(calc(-1 * var(--a)));
  cursor:grab;touch-action:none;font-size:13px}
.medal span{max-width:88%;text-wrap:balance}
.medal strong{font:16px/1 Georgia;color:var(--tone)}
.medal:active,.rail:active{cursor:grabbing}
.medal:is(:hover,:focus-visible,.picked){outline:1px solid #d6b674;outline-offset:3px;color:#fff1c8;background:color-mix(in srgb,var(--tone) 22%,#181e1c)}
.corolla{color:color-mix(in srgb,var(--tone) 38%,#29332e)}
.corolla.jade{color:#547d70}
.gold,.veins path{vector-effect:non-scaling-stroke;stroke:#c8a768;stroke-width:1.2}
.inner{stroke:#e3c38d;stroke-width:.65}
.veins path{stroke:#d4b781;stroke-width:.55;opacity:.77}
.petal.live{pointer-events:visiblePainted;cursor:pointer}
.petal{outline:none;-webkit-tap-highlight-color:transparent}
.petal:is(:hover,:focus-visible){color:color-mix(in srgb,var(--tone) 54%,#29332e)}
.petal:is(:hover,:focus-visible) .gold{stroke:#ffe4a9;stroke-width:1.65}
.inscription{fill:#fff2d4;font-size:14px;text-anchor:middle;pointer-events:none;text-shadow:0 1px 3px #131e1c}
.inscription .number{font:16px Georgia}
.folio{position:absolute;left:50%;transform:translate(-50%,-100%);top:calc(50% - var(--radius) - var(--length) - 6px);display:flex;align-items:center;gap:14px;font-size:14px;white-space:nowrap;letter-spacing:1px}
.folio button{width:34px;height:34px;font:24px Georgia;color:#d8b77e;border-bottom:1px solid #b69a656b}
.folio button:hover{color:#fff4d0}
.orbit output{position:absolute;left:50%;top:calc(50% + 38px);transform:translateX(-50%);width:max-content;max-width:96%;text-align:center;font-size:13px;background:#161d1bf5;color:#fae5bd;border-block:1px solid #bb986a77;padding:5px 12px}
@media(max-width:500px){.medal{font-size:11px}.medal strong{font-size:13px}.inscription{font-size:12px}.inscription .number{font-size:14px}}
</style>
