<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, reactive, watch } from "vue"
import ResourceImage from "../../components/ResourceImage.vue"
import { arrange, matches, type Exhibit, type Selection } from "./gallery"
import { groups } from "./orbit"

const props=defineProps<{items:Exhibit[],filter:Selection}>()
defineEmits<{inspect:[id:string], locate:[id:string]}>()
const host=ref<HTMLElement>(), entered=ref(false), page=ref(0), columns=ref(4)
const rejected=reactive(new Set<string>())
const ordered=computed(()=>arrange(props.items))
const selection=computed(()=>[props.filter.museum,props.filter.material,props.filter.era].join("/"))
const available=computed(()=>{
  const records=ordered.value.filter(r=>matches(r,props.filter) && !rejected.has(r.image!))
  return selection.value==="-1/-1/-1" ? records.slice(0,12) : records
})
const pages=computed(()=>Math.ceil(available.value.length/columns.value))
const visible=computed(()=>available.value.slice(page.value*columns.value,(page.value+1)*columns.value))
const label=computed(()=>{
  const {museum,material,era}=props.filter
  const year=(v:number)=>v<=0?"前"+(1-v):String(v)
  return [props.items.find(r=>r.museum===museum)?.institution,groups[material],
    era>=0?year(era*200-3600)+" – "+year(era*200-3401)+" 年":""].filter(Boolean).join(" · ")
})
const pad=(v:number)=>String(v).padStart(2,"0")
watch(selection,()=>page.value=0)
watch(pages,n=>page.value=Math.max(0,Math.min(page.value,n-1)))
function turn(step:number) {
  if(pages.value>1) page.value=(page.value+step+pages.value)%pages.value
}
let resize:ResizeObserver, observer:IntersectionObserver
onMounted(()=>{
  resize=new ResizeObserver(([entry])=>{
    const w=entry.contentRect.width
    const count=w>=1040?4:w>=720?3:2
    page.value=Math.floor(page.value*columns.value/count)
    columns.value=count
  })
  resize.observe(host.value!)
  observer=new IntersectionObserver(([entry])=>{
    if(entry.isIntersecting){entered.value=true;observer.disconnect()}
  },{threshold:.1})
  observer.observe(host.value!)
})
onUnmounted(()=>{resize.disconnect();observer.disconnect()})
</script>

<template>
  <div ref="host" id="collection" :class="{entered}">
    <div class="gallery-top">
      <h2>藏品拾遗</h2>
      <span class="context">{{ label || "馆藏精选" }}</span>
      <div v-if="pages" class="folio-controls">
        <span aria-live="polite"><b>{{ pad(page+1) }}</b>　/　{{ pad(pages) }}</span>
        <button aria-label="上一页藏品" :disabled="pages<2" @click="turn(-1)">←</button>
        <button aria-label="下一页藏品" :disabled="pages<2" @click="turn(1)">→</button>
      </div>
    </div>
    <Transition name="turn" mode="out-in">
      <div v-if="visible.length" :key="selection+'-'+page" class="shelf" :style="{'--columns':columns}">
        <article v-for="(item,i) in visible" :key="item.id" :style="{'--delay':i*100+'ms'}">
          <button class="object" :aria-label="'查看'+item.name+'详情'" @click="$emit('inspect',item.id)">
            <ResourceImage eager :src="item.image!" :alt="item.name" @failed="rejected.add(item.image!)"/>
            <strong>{{ item.name }}</strong>
          </button>
          <p :title="item.material">{{ item.material.replace(/（据.+）$/, "") }}</p>
          <p>{{ item.institution }}</p>
          <button class="locate" @click="$emit('locate',item.id)">在图中定位　↑</button>
        </article>
      </div>
      <p v-else class="empty">当前筛选范围内暂无可展示的图片，可通过「查阅记录」查看藏品。</p>
    </Transition>
    <small>候选配图待核验　·　仅供本地研究</small>
  </div>
</template>

<style scoped>
#collection{padding:clamp(38px,7vh,88px) 0 48px;min-height:80svh;color:#e5d6b9}
.gallery-top,.folio-controls{display:flex;align-items:center;gap:20px}
#collection h2{margin:0;font:clamp(25px,2.3vw,40px) SimSun,serif;letter-spacing:.16em}
.context,#collection small{color:#a9afa7;font-size:13px}
.folio-controls{margin-left:auto;font:16px Georgia;color:#ada699;gap:12px}
.folio-controls b{font:23px Georgia;color:#e7c58f}
.folio-controls button{font:26px SimSun,serif;color:#d5b889;padding:6px}
.folio-controls button:disabled{opacity:.35}
.shelf{display:grid;grid-template-columns:repeat(var(--columns),minmax(0,1fr));gap:36px clamp(18px,3vw,62px);margin:clamp(48px,9vh,110px) 0 55px}
#collection article{border:0;padding:0;text-align:center;min-width:0;opacity:0;transform:translateY(16px)}
#collection.entered article{animation:arrive .65s ease-out var(--delay) forwards}
@keyframes arrive{to{opacity:1;transform:none}}
.turn-leave-active{transition:opacity .22s}
.turn-leave-to{opacity:0}
#collection .object{display:block;padding:0;width:100%}
.object .resource-image{height:clamp(205px,min(24vw,38vh),430px);margin-bottom:28px}
.object :deep(img){object-fit:contain;object-position:bottom center;transform-origin:bottom center;transition:transform .65s ease}
.object:hover :deep(img){transform:scale(1.04)}
.object strong{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font:clamp(17px,1.36vw,24px)/1.5 SimSun,serif;letter-spacing:.05em}
#collection p{font:14px/1.65 SimSun,serif;color:#bac1ba;margin:5px 0;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
#collection .locate{color:#cfb587;font:14px SimSun,serif;padding:14px 0}
#collection .locate:hover{color:#ffe2ab}
#collection .empty{margin:14vh 0;white-space:normal}
@media(max-width:780px){
  .gallery-top{flex-wrap:wrap;gap:8px}
  .context{order:3;width:100%}
  .folio-controls{gap:4px;font-size:13px}
  .folio-controls button{padding:3px;font-size:20px}
  .object .resource-image{height:40vw}
}
@media(prefers-reduced-motion:reduce){
  #collection.entered article{animation:none;opacity:1;transform:none}
  .turn-leave-active,.object :deep(img){transition:none}
}
</style>
