<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef } from "vue";
import { useRoute, useRouter } from "vue-router";
import { overviewData } from "../pages/overview/data";
import { useAtlas } from "../data/useAtlas";
import { useCatalog } from "../stores/catalog";
import { mountExhibition } from "../exhibition/controller";
import "../exhibition/exhibition.css";
import "../pages/overview/octet/octet.css";

import Gallery from "../pages/overview/Gallery.vue";
import type { Exhibit } from "../pages/overview/gallery";
const collection = shallowRef<Exhibit[]>([]);
const filter = ref({museum:-1,material:-1,era:-1});
async function inspect(id:string) {
  await catalog.select(id);
  await catalog.load();
  catalog.open = true;
}
function scrollToArea(selector:string) {
  root.value?.querySelector(selector)?.scrollIntoView({
    behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
  });
}
function locate(id:string) {
  controller?.locate(id);
  scrollToArea("#overview");
}
import MaterialOrbit from "../pages/overview/MaterialOrbit.vue";
import type { Bucket } from "../pages/overview/orbit";
const orbit = ref<InstanceType<typeof MaterialOrbit>>();
const buckets = ref<Bucket[]>([]);
const orbitVisible = ref(false), running = ref(false);
const props = defineProps<{ section: "overview" | "explore" | "exchange" }>();
const root = ref<HTMLElement>();
const atlas = useAtlas(), catalog = useCatalog(), route = useRoute(), router = useRouter();
const failure = ref("");
const ready = ref(false);
let controller: ReturnType<typeof mountExhibition> | undefined;
let mounted = true;
const museumCount = computed(() => new Set(atlas.records.value.map(r => r.博物馆)).size);
async function initialize() {
  controller?.dispose();
  controller = undefined;
  ready.value = false;
  failure.value = "";
  await atlas.load();
  if (!mounted) return;
  if (atlas.error.value) { failure.value = atlas.error.value; return; }
  if (!atlas.records.value.length) { failure.value = "暂无馆藏记录"; return; }
  await nextTick();
  if (!root.value || !mounted) return;
  try {
    controller = mountExhibition(root.value, {
      section: props.section,
      overviewData,
      onMaterials: data => { buckets.value = data; },
      onOrbit: (mode, play) => { orbitVisible.value = mode === 0; running.value = play; },
      toggleMaterial: i => orbit.value?.toggle(i),
      resetOrbit: () => orbit.value?.reset(),
      view: Number(route.query.view) || 0,
      object: typeof route.query.object === "string" ? route.query.object : undefined,
      inspect,
      onCollection: items => { collection.value = items; },
      onFilter: (museum,material,era) => { filter.value = {museum,material,era}; },
      navigate: (section, view, id) => {
        void router.push({ path: "/" + section, query: { view: String(view), ...(id ? { object: String(id) } : {}) } });
      },
    });
    ready.value = true;
    await nextTick();
    controller.start(atlas.records.value);
  } catch (error) {
    controller?.dispose();
    failure.value = error instanceof Error ? error.message : "展厅初始化失败";
    ready.value = false;
  }
}
onMounted(initialize);
onUnmounted(() => { mounted = false; controller?.dispose(); });
</script>

<template>
  <div v-if="!ready" class="exhibition-status" role="status">
    {{ failure || "正在读取馆藏…" }}
    <button v-if="failure" @click="initialize">重试</button>
  </div>
  <div ref="root" class="exhibit" :class="{ 'is-loading': !ready }">
    <div id="overview" hidden>
      <div class="row lead">
        <div><h1>八馆藏珍，共绽一花</h1><p></p></div>
        <div class="stats">
          <span><em>{{ atlas.records.value.length.toLocaleString() }}</em>藏品记录</span>
          <span><em>{{ museumCount }}</em>收藏机构</span>
          <span><em>8</em>材质分组</span>
        </div>
      </div>
      <main class="overview-stage">
        <section>
          <div id="views">
            <button>❖　万物生花</button><button>≋　八馆织珍</button><button>∿　千年流转</button>
          </div>
          <div id="chart">
            <span class="list-title">收藏机构　/　件数</span>
            <span class="list-title materials">材质分组　/　件数</span>
            <canvas></canvas><canvas id="motion"></canvas><div hidden id="hint" aria-live="polite"></div>
            <div class="moon-title" aria-hidden="true">千年流转<i>观时</i></div>
            <button type="button" id="redrawScroll">↻　重绘</button>
            <MaterialOrbit v-if="orbitVisible && buckets.length" ref="orbit" :buckets="buckets" :material="filter.material" :running="running" @rotate="controller?.setRotation($event)" @pick="controller?.pickMaterial($event)" />
          </div>
          <div class="summary">
            <div id="summary"></div>
            <button class="outline" id="reset" hidden>全部显示</button>
            <div class="exhibit-audio"><button id="pause"></button><button id="audio">♬　听纹谱</button></div>
            <button class="outline" id="otherDetails">其他材质明细</button><button class="outline" id="open">查阅记录</button>
          </div>
          <div class="material-scope"><span id="materialScope"></span></div>
          <dialog id="materialDialog" aria-labelledby="otherTitle">
            <div class="row"><h2 id="otherTitle"></h2><form method="dialog"><button class="outline">关闭</button></form></div>
            <p>按当前选馆统计。仅列出未归入前七组且有材质记录的藏品。材质资料不足的藏品不计入此组。</p>
            <h3>材质涉及件数</h3>
            <p>同一件藏品可含多种材质，各项不可直接相加。</p>
            <div id="otherTags" class="material-grid"></div>
            <h3>按材质组合计件</h3>
            <p>每件藏品只计一次，合计与其他组一致。</p>
            <div id="otherSets" class="material-grid"></div>
          </dialog>
        </section>
        <button class="descend" @click="scrollToArea('#collection')"><span>下观藏品</span></button>
      </main>
      <Gallery v-if="section==='overview'" :items="collection" :filter="filter" @inspect="inspect" @locate="locate"/>
    </div>
    <div id="explore" hidden>
      <div class="expHead"><h2 id="atlasTitle"></h2><small id="allcount"></small>
        <button class="outline" data-click="viewObject()">观物 · 放大</button>
      </div>
      <div id="switcher"></div><p id="guidance"></p>
      <div id="recordPager"></div>
      <div id="lab" hidden>
        <div class="labBody">
          <div><div id="labscene"></div><div id="caseRail"></div></div>
          <div id="labside"></div>
        </div>
      </div>
      <div id="atlas">
        <div id="loom">
          <div>
            <div id="swatches"></div>
            <div id="glyphHint" hidden>花瓣数表示材质组，外圈分段表示纹样。白针表示起始年。</div>
            <div id="board"><div id="gridlines"></div></div>
            <div class="under"><span id="readout"></span>
              <button data-click="showLegend()">图例与选样</button>
            </div>
          </div>
          <div id="previewBox"></div>
        </div>
      </div>
    </div>
    <dialog id="records">
      <div class="row"><h2 id="total"></h2><button data-close="records">关闭</button></div>
      <input id="search" placeholder="搜索名称、材质、索引号或 Main_ID" />
      <div id="list"></div><button id="more" class="outline">加载更多</button>
    </dialog>
    <dialog id="legendInfo">
      <div class="row"><h2>读纹谱</h2><button data-close="legendInfo">关闭</button></div>
      <p>每格一器，底色表示主题，圆点表示同件器物的其他纹样。点击图块查看记录。</p>
      <p>观域按明确标注的制作地分组。观时以起始年定位，线段表示断代范围。未知年代单列。</p>
      <p>分组和连线仅供比较，不能独立证明文化传播。分页浏览全部馆藏。</p>
    </dialog>
    <footer><span>器物有声　/　文明相遇，器物新生</span><span>候选配图待核验 · 纹样相似不代表传播关系</span></footer>
  </div>
</template>

<style scoped>
.material-scope { font-size: 13px; color: #c0b8a9; margin-top: 8px; }
.material-grid { display: grid; grid-template-columns: repeat(auto-fit,minmax(155px,1fr)); gap: 10px; font-size: 15px; }
#materialDialog h3 { margin: 22px 0 0; color: #edc48e; }
#materialDialog p { font-size: 14px; line-height: 1.6; }

.exhibit { margin: 0 3vw 0 max(105px, 9vw); padding: 0 1vw 28px; max-width: none; min-height: 100vh; }
.exhibit.is-loading { display: none; }
.exhibition-status { margin: 8vh 5vw 0 max(105px, 9vw); color: var(--color-text-secondary); }
.exhibition-status button { margin-left: 12px; color: var(--color-accent); cursor: pointer; }
.exhibit-audio { display: flex; justify-content: flex-end; gap: 14px; color: #e6bd82; }
@media (max-width: 600px) {
  .exhibit { margin: 0 8px 0 62px; padding: 0 5px 20px; }
}

.exhibit #chart[data-mode="0"] { --flower-height: clamp(490px,62vh,690px);height:var(--flower-height);margin-top:12px; }
.exhibit #chart[data-mode="0"] { overflow:visible; transition:margin-top 460ms ease-in-out; }
.exhibit #chart[data-mode="0"]:has(.reserve-crown) { margin-top:var(--crown-space,235px); }
@media (prefers-reduced-motion:reduce){ .exhibit #chart[data-mode="0"] {transition:none} }
@media(max-width:700px){
  .exhibit #chart[data-mode="0"] {--flower-height:min(91vw,480px);height:auto;padding-top:calc(var(--flower-height) + 12px);}
  .exhibit #chart[data-mode="0"] canvas {height:var(--flower-height);}
}
</style>

<style>
 .exhibit .moon-title,.exhibit #redrawScroll{display:none}
.exhibit #chart[data-mode="2"] .moon-title{
  display:block;position:absolute;left:4%;top:calc(var(--scroll-height)*.08);writing-mode:vertical-rl;
  font:clamp(25px,2.65vw,43px) Georgia,"Noto Serif SC",SimSun,serif;letter-spacing:.22em;color:#eee4c9;pointer-events:none
}
.exhibit .moon-title i{display:inline-block;background:#a04632;color:#ffe3be;border:1px solid #df9071;
  font:13px SimSun,serif;letter-spacing:2px;padding:4px 2px;margin-top:10px}
.exhibit #chart[data-mode="2"] #redrawScroll{display:block;position:absolute;top:8px;right:14px;color:#e3d3b4;font-size:13px}
.exhibit #chart[data-mode="2"] #hint{color:#dae1da;background:#102329f5;line-height:1.65;font-size:clamp(12px,1vw,15px)}
.exhibit #chart[data-mode="2"] #hint::first-line{color:#ebcc90}
.exhibit #chart[data-mode="2"] {
  --scroll-height:clamp(350px,43vh,540px);
  padding-top:calc(var(--scroll-height) + 12px);
  display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:5px;height:auto;
}
.exhibit #chart[data-mode="2"] canvas {height:var(--scroll-height)}
.exhibit #chart[data-mode="2"] .node {
  text-align:center;position:static;padding:6px 0;font:13px "Noto Serif SC",SimSun,serif;
  border:0;border-top:1px solid #b69a6544;color:#e3d3b4;
}
.exhibit #chart[data-mode="2"] .node.active {background:#b69a6522;border-color:#b69a65}
.exhibit #chart[data-mode="2"] .node i {color:#cdbf9e;font-size:14px}
.exhibit #chart[data-mode="2"] .bar {width:7px;height:7px;margin-left:4px}
@media(max-width:980px){
  .exhibit #chart[data-mode="2"] #redrawScroll{top:0;left:5px;right:auto;font-size:12px;padding:3px 6px}
  .exhibit #chart[data-mode="2"] {grid-template-columns:repeat(4,minmax(0,1fr));--scroll-height:340px}
  .exhibit #chart[data-mode="2"] .node {font-size:12px}
}
</style>

<style src="../pages/overview/stage.css"></style>
