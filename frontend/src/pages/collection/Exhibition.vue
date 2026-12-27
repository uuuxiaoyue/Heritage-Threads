<script setup lang="ts">
import { ref, watch, onUnmounted, nextTick } from "vue";
import { getCollection, getCollectionFacets, type CollectionItem, type CollectionFacets } from "../../api";
import { defaultScope, type CollectionScope } from "../../data/source";
import ResourceImage from "../../components/ResourceImage.vue";
import CandidatePictures from "../../components/CandidatePictures.vue";

const scope = ref<CollectionScope>(defaultScope);
const q = ref(""), museum = ref(""), motif = ref(""), offset = ref(0), size = 48;
const items = ref<CollectionItem[]>([]), total = ref(0), loading = ref(false), error = ref("");
const facets = ref<CollectionFacets>({ museums: [], motifs: [], evidenceSources: { AAT: 0, Metadata: 0, 描述: 0, 描述推断: 0, 视觉API: 0 } });
const layout = ref<"motif" | "place" | "time">("motif");
const selected = ref<CollectionItem | null>(null);
const detail = ref<HTMLDialogElement | null>(null);
let request: AbortController | undefined, timer: ReturnType<typeof setTimeout> | undefined;
async function load() {
  request?.abort();
  const c = request = new AbortController();
  loading.value = true; error.value = "";
  const params = new URLSearchParams({ scope: scope.value, offset: String(offset.value), limit: String(size), order: layout.value });
  if (q.value.trim()) params.set("q", q.value.trim());
  if (museum.value) params.set("museum", museum.value);
  if (motif.value) params.set("motif", motif.value);
  try {
    const result = await getCollection(params, c.signal);
    if (!c.signal.aborted) { items.value = result.items; total.value = result.total; }
  } catch (e) { if (!c.signal.aborted) error.value = e instanceof Error ? e.message : "加载失败"; }
  finally { if (!c.signal.aborted) loading.value = false; }
}
watch([q, museum, motif, scope, layout], () => {
  offset.value = 0; request?.abort(); clearTimeout(timer);
  loading.value = true; timer = setTimeout(() => void load(), 220);
}, { immediate: true });
watch(scope, () => { museum.value = ""; motif.value = ""; });
watch(offset, () => { clearTimeout(timer); void load(); });
let facetRequest: AbortController | undefined;
facetRequest = new AbortController();
void getCollectionFacets(facetRequest.signal).then(v => facets.value = v).catch(() => {});
onUnmounted(() => { request?.abort(); facetRequest?.abort(); clearTimeout(timer); });
function page(d: number) { offset.value = Math.max(0, offset.value + d * size); window.scrollTo({ top: 0, behavior: "smooth" }); }
async function inspect(item: CollectionItem) { selected.value = item; await nextTick(); detail.value?.showModal(); }
function tone(item: CollectionItem) {
  const s = item.纹样[0] || item.博物馆;
  return ["#c89c69", "#80b9ad", "#bf8278", "#8ca6c7", "#b49cc3", "#a6af83"][Array.from(s).reduce((n, c) => n + c.charCodeAt(0), 0) % 6];
}
function label(item: CollectionItem) {
  if (layout.value === "place") return item.来源地.map(x => x.地点 + " · " + x.角色).join(" / ") || "来源地未知";
  if (layout.value === "time") return item.起始年 == null ? "年代未知" : item.起始年 + "–" + (item.终止年 ?? "？");
  return item.纹样.join(" · ") || "纹样未识别";
}
</script>
<template>
  <main class="hall">
    <header>
      <RouterLink class="brand" to="/overview">器物有声 <small>HERITAGE IN THREADS</small></RouterLink>
      <nav><RouterLink to="/overview">馆藏总览</RouterLink><RouterLink to="/explore">万象互鉴</RouterLink></nav>
    </header>
    <section class="heading">
      <small>PATTERN ATLAS · 馆藏研究</small>
      <h1>万象互鉴</h1>
      <p>沿纹样、来源地与年代浏览器物。每件器物保留多标签和来源证据。</p>
      <RouterLink to="/curated/explore">查看原版精选专题</RouterLink>
    </section>
    <section class="filters">
      <label>数据范围<select v-model="scope"><option value="full">全量清洗记录</option><option value="sample">sample 样本</option></select></label>
      <label>搜索<input v-model="q" type="search" placeholder="名称、编号、纹样" /></label>
      <label>博物馆<select v-model="museum"><option value="">全部</option><option v-for="v in facets.museums" :key="v">{{ v }}</option></select></label>
      <label>纹样<select v-model="motif"><option value="">全部</option><option v-for="v in facets.motifs" :key="v">{{ v }}</option></select></label>
    </section>
    <div class="toolbar">
      <button v-for="[key, name] in ([['motif','观纹'],['place','观域'],['time','观时']] as const)" :key="key" :aria-pressed="layout === key" @click="layout = key">{{ name }}</button>
      <span role="status">{{ loading ? "加载中…" : "共 " + total.toLocaleString() + " 件" }}</span>
    </div>
    <p v-if="error" role="alert">{{ error }} <button @click="load">重试</button></p>
    <div class="tiles" :aria-busy="loading">
      <article v-for="item in items" :key="item.Main_ID" :style="{ '--tone': tone(item) }">
        <button class="tile" @click="inspect(item)">
          <span class="disc"><ResourceImage v-if="item.候选缩略图" :src="item.候选缩略图" :alt="item.名称 + '待核验候选'" /><span v-else>器物</span></span>
          <strong>{{ item.名称 || "未知" }}</strong><small>{{ label(item) }}</small>
        </button>
      </article>
    </div>
    <footer><button :disabled="!offset || loading" @click="page(-1)">上一页</button><span>{{ Math.floor(offset / size) + 1 }} / {{ Math.max(1, Math.ceil(total / size)) }}</span><button :disabled="offset + size >= total || loading" @click="page(1)">下一页</button></footer>
    <small>图片为待核验候选。缺少图片的记录仍保留。每页 {{ size }} 件。</small>
    <dialog ref="detail">
      <template v-if="selected">
        <button class="close" @click="detail?.close()">关闭</button>
        <h2>{{ selected.名称 }}</h2><small>{{ selected.博物馆 }} · {{ selected.Main_ID }}</small>
        <CandidatePictures :main-id="String(selected.Main_ID)" />
        <p>纹样 {{ selected.纹样.join("、") || "未知" }} · 材质 {{ selected.材质.join("、") || "未知" }}</p>
        <p>年代 {{ selected.年代原文 || "未知" }} · 来源 {{ selected.来源地原文 || "未知" }}</p>
      </template>
    </dialog>
  </main>
</template>
<style scoped>
.hall { min-height: 100dvh; padding: 0 clamp(18px,5vw,90px) 40px; background: radial-gradient(ellipse at 50% 0,#30372e,transparent 55%),#181c1b; color: #e7e2d6; }
header, nav, .toolbar, .filters, footer { display: flex; align-items: center; flex-wrap: wrap; gap: 16px; }
header { justify-content: space-between; min-height: 72px; border-bottom: 1px solid #485047; }
a { color: #a9b2a8; text-decoration: none; } a.router-link-active, a:hover, .brand { color: #d9bd87; }
.brand, h1, h2, strong { font-family: var(--serif); } .brand { font-size: 23px; } small { color: #a9b2a8; } .brand small { font: 10px sans-serif; }
.heading { padding: 28px 0 12px; } h1 { font-size: clamp(38px,5vw,68px); letter-spacing: .15em; margin: 0; } p { color: #b8c1b5; }
label { display: grid; gap: 4px; color: #b8c1b5; }
input, select, button { font: inherit; color: inherit; background: #252b29; border: 1px solid #485047; padding: 7px 12px; }
button { cursor: pointer; } button:disabled { opacity: .45; cursor: default; } button[aria-pressed="true"], button:hover { color: #e4c58c; border-color: #c4ae83; }
.toolbar { margin: 22px 0; } .toolbar span { color: #a9b2a8; }
.tiles { display: grid; grid-template-columns: repeat(auto-fill,minmax(125px,1fr)); gap: 12px; }
article { min-width: 0; } .tile { display: grid; justify-items: center; gap: 6px; width: 100%; height: 100%; padding: 12px 6px; overflow-wrap: anywhere; }
.disc { display: grid; place-items: center; width: min(100%,125px); aspect-ratio: 1; border-radius: 50%; border: 2px solid var(--tone); background: #19211e; padding: 5px; overflow: hidden; }
strong { font-size: 16px; } footer { justify-content: center; margin: 24px 0 10px; }
dialog { width: min(850px,94vw); max-height: 90dvh; background: #252b29; color: #e7e2d6; border: 1px solid #485047; } .close { float: right; }
</style>
