<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAtlas } from "../data/useAtlas";
import { useCatalog } from "../stores/catalog";
import { mountExhibition } from "../exhibition/controller";
import "../exhibition/exhibition.css";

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
      view: Number(route.query.view) || 0,
      object: typeof route.query.object === "string" ? route.query.object : undefined,
      inspect: async id => {
        await catalog.select(id);
        await catalog.load();
        catalog.open = true;
      },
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
          <span><em>{{ museumCount }}</em>馆名标签</span>
          <span><em>7</em>材质分组</span>
        </div>
      </div>
      <main>
        <section>
          <div id="views">
            <button>❖　八瓣团花</button><button>≋　文明织锦</button><button>∿　岁月长河</button>
          </div>
          <div class="row">
            <span class="sub">收藏机构　/　件数</span><button class="outline" id="reset">全部显示</button>
            <span class="sub">材质分组　/　件数</span>
          </div>
          <div id="chart"><canvas></canvas><canvas id="motion"></canvas><div hidden id="hint"></div></div>
          <div class="summary">
            <div id="summary"></div><button class="outline" id="open">查阅记录</button>
          </div>
        </section>
        <aside>
          <div class="row"><span class="gold">藏品拾遗</span><div id="dots"></div></div>
          <figure><img id="pic" alt="" /><button id="next">换一件　⟳</button></figure>
          <h2 id="name"></h2><div id="meta" class="sub"></div><p id="note"></p>
          <button id="locate" class="outline">在图中定位</button>
        </aside>
      </main>
      <div class="exhibit-audio"><button id="pause"></button><button id="audio">♬　听纹谱</button></div>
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
      <input id="search" placeholder="搜索名称、材质或 Main_ID" />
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
.exhibit { margin: 0 3vw 0 max(105px, 9vw); padding: 0 1vw 28px; max-width: none; min-height: 100vh; }
.exhibit.is-loading { display: none; }
.exhibition-status { margin: 8vh 5vw 0 max(105px, 9vw); color: var(--color-text-secondary); }
.exhibition-status button { margin-left: 12px; color: var(--color-accent); cursor: pointer; }
.exhibit-audio { display: flex; justify-content: flex-end; gap: 14px; color: #e6bd82; }
@media (max-width: 600px) {
  .exhibit { margin: 0 8px 0 62px; padding: 0 5px 20px; }
}
</style>
