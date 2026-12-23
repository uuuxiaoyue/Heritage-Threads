<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";
import { get } from "../../api";
import { useCatalog } from "../../stores/catalog";
import { zoomAt } from "../../visualization/viewport";
import VisualLayers from "../../components/VisualLayers.vue";
import ResourceImage from "../../components/ResourceImage.vue";
import { adaptSamples, objectName, summarize, type Artifact, type SampleRow } from "./records";
import { layoutMosaic, type Tile } from "./layout";
import { byTerm, families } from "./motifs";
import { annotateRegions, annotationBounds } from "./regions";
import { pictureLabels, pictureLibrary, type TilePicture } from "./pictures";

const catalog = useCatalog();
const layers = ref<InstanceType<typeof VisualLayers> | null>(null);
const records = shallowRef<Artifact[]>([]);
const photos = shallowRef(new Map<string, TilePicture>());
const status = ref("正在读取馆藏样本…");
const failed = ref(false);
const scope = ref<"matched" | "unmatched">("matched");
const selected = shallowRef<Artifact>();
const previewFailed = ref(false);
const inspectedFamily = ref("");
const matched = computed(() => records.value.filter(r => r.terms.length));
const unmatched = computed(() => records.value.filter(r => !r.terms.length));
const stats = computed(() => summarize(matched.value));
const ratios = computed(() => new Map([...photos.value].map(([id, pic]) => [id, pic.ratio ?? 1])));
const scenes = computed(() => ({
  matched: layoutMosaic(matched.value, ratios.value),
  unmatched: layoutMosaic(unmatched.value, ratios.value),
}));
const scene = computed(() => scenes.value[scope.value]);
const scaleOptions = { minZoom: 0.12, maxZoom: 3.8 };
const currentPicture = computed(() => selected.value && photos.value.get(selected.value.id));

const regionLabels = computed(() => scope.value === "matched" ? annotateRegions(scene.value.tiles) : []);

let request: AbortController | undefined;
async function load() {
  request?.abort();
  const controller = new AbortController();
  request = controller;
  failed.value = false;
  status.value = "正在读取馆藏样本…";
  try {
    const items = adaptSamples(await get<SampleRow[]>("collection/atlas?source=sample", controller.signal));
    status.value = "正在核对候选图和图像比例…";
    const readPicture = pictureLibrary(controller.signal);
    const resolved = await Promise.all(items.map(async item => [item.id, await readPicture(item)] as const));
    controller.signal.throwIfAborted();
    photos.value = new Map(resolved);
    records.value = items;
    status.value = items.length ? "" : "当前样本集合为空";
    await nextTick();
    fit();
  } catch (error) {
    if (controller.signal.aborted) return;
    failed.value = true;
    status.value = error instanceof Error ? error.message : "无法读取馆藏样本";
  }
}
function fit() {
  const view = layers.value;
  if (!view) return;
  const compact = view.size.width < 500;
  const bounds = compact ? scene.value.bounds : annotationBounds(scene.value.bounds, regionLabels.value);
  view.fit(bounds, compact ? 12 : 14);
}
function zoom(factor: number, tile?: Tile) {
  const view = layers.value;
  if (!view) return;
  const { width, height } = view.size;
  if (tile) {
    const k = Math.min(2.5, Math.max(1.2, view.camera.k * factor));
    view.setCamera({ k, x: width * 0.47 - (tile.x + tile.width / 2) * k, y: height / 2 - (tile.y + tile.height / 2) * k });
  } else {
    view.setCamera(zoomAt(view.camera, factor, width / 2, height / 2, view.size, scaleOptions));
  }
}
function select(item: Artifact) {
  selected.value = item;
  previewFailed.value = false;
}
function switchScope(next: typeof scope.value) {
  if (next === scope.value) return;
  scope.value = next;
  selected.value = undefined;
  inspectedFamily.value = "";
}
function statusText(item: Artifact) {
  return pictureLabels[photos.value.get(item.id)?.state ?? "unknown"];
}
function patternColor(term: string) {
  const group = byTerm.get(term);
  return group ? `color-mix(in srgb, ${group.family.color}, #343b38 ${group.shade / 2}%)` : "#929a92";
}
function openArchive() {
  if (!selected.value) return;
  void catalog.select(selected.value.id).then(() => { catalog.open = true; });
}
watch(scope, async () => { await nextTick(); fit(); });
const size = computed(() => layers.value?.size);
watch(size, (now, old) => {
  if (now?.width && (now.width !== old?.width || now.height !== old?.height)) fit();
});
onMounted(load);
onUnmounted(() => request?.abort());
</script>

<template>
  <main class="explore-view" @keydown.esc="selected = undefined">
    <header class="explore-head">
      <div class="explore-title">
        <h1>文明嵌合</h1>
        <span class="view-mode">观纹</span>
      </div>
      <div class="scope-meta">
        <span>开发样本 <b v-if="records.length">{{ records.length }} 件</b></span>
        <span>cleaned-v1</span>
      </div>
    </header>

    <div class="gallery">
      <aside class="motif-index" aria-label="纹样索引">
        <div class="index-heading"><h2>纹样索引</h2><span>按器物去重</span></div>
        <div class="index-groups">
          <div v-for="family in families" :key="family.key" class="index-group" :style="{ '--family': family.color }">
            <button type="button" class="family-button" :aria-expanded="inspectedFamily === family.key"
              :aria-controls="'terms-' + family.key" @click="inspectedFamily = inspectedFamily === family.key ? '' : family.key">
              <span class="family-mark" aria-hidden="true"></span>
              <span>{{ family.name }}</span>
              <strong>{{ stats.groups.get(family.key) ?? 0 }}</strong>
              <span class="family-open" aria-hidden="true">{{ inspectedFamily === family.key ? "−" : "+" }}</span>
            </button>
            <div class="family-bar" aria-hidden="true"><i :style="{ width: (100 * (stats.groups.get(family.key) ?? 0) / Math.max(1, matched.length)) + '%' }"></i></div>
            <ul v-if="inspectedFamily === family.key" :id="'terms-' + family.key" class="term-list">
              <li v-for="term in family.terms" :key="term"><span>{{ term }}</span><span>{{ stats.terms.get(term) ?? 0 }}</span></li>
            </ul>
          </div>
        </div>
        <div class="index-legend">
          <div class="sample-strip" aria-hidden="true"><i></i><i></i><i></i></div>
          <p>每段对应一个纹样词，颜色表示家族。</p>
          <ul class="picture-key" aria-label="图像状态图例">
            <li><i class="candidate-mark" aria-hidden="true"></i>候选图待核验</li>
            <li><i class="state-mark ambiguous" aria-hidden="true"></i>歧义候选</li>
            <li><i class="state-mark" aria-hidden="true"></i>图像不可用</li>
          </ul>
        </div>
      </aside>

      <section class="stage" aria-label="文明嵌合画布">
        <div class="stage-head">
          <div class="scope-switch" role="group" aria-label="研究集合">
            <button type="button" :disabled="!records.length" :aria-pressed="scope === 'matched'" @click="switchScope('matched')">
              纹样候选 <b>{{ matched.length }}</b>
            </button>
            <button type="button" :disabled="!records.length" :aria-pressed="scope === 'unmatched'" @click="switchScope('unmatched')">
              未命中 <b>{{ unmatched.length }}</b>
            </button>
          </div>
          <span v-if="scope === 'matched' && records.length" class="stage-caption">{{ stats.combinations.size }} 种词项组合</span>
          <span v-else-if="scope === 'unmatched'" class="stage-caption">本轮规则未识别到纹样词</span>
        </div>

        <div v-if="status" class="stage-status" role="status">{{ status }} <button v-if="failed" @click="load">重试</button></div>
        <div v-else-if="!scene.tiles.length" class="stage-status">当前范围无器物。</div>
        <VisualLayers v-else ref="layers" class="mosaic" :options="scaleOptions">
          <template #svg>
            <line v-for="label in regionLabels" :key="label.key" class="region-leader"
              :x1="label.start.x" :y1="label.start.y" :x2="label.end.x" :y2="label.end.y"
              :stroke="label.color" />
          </template>
          <template #world>
            <button v-for="tile in scene.tiles" :key="tile.artifact.id" class="artifact-tile"
              :class="{ chosen: selected?.id === tile.artifact.id, bridge: tile.artifact.families.length > 1 }"
              :style="{ left: tile.x + 'px', top: tile.y + 'px', width: tile.width + 'px', height: tile.height + 'px' }"
              :data-main-id="tile.artifact.id" :data-picture-state="photos.get(tile.artifact.id)?.state"
              :data-families="tile.artifact.families.join(',')" :data-terms="tile.artifact.terms.join('、')"
              :aria-label="objectName(tile.artifact) + ' · ' + (tile.artifact.terms.join('、') || '纹样未命中') + ' · ' + statusText(tile.artifact)"
              :title="objectName(tile.artifact) + ' · ' + (tile.artifact.terms.join('、') || '纹样未命中')"
              @click="select(tile.artifact)" @dblclick="zoom(1.8, tile)">
              <span class="tile-window">
                <img v-if="photos.get(tile.artifact.id)?.url" :src="photos.get(tile.artifact.id)?.url" alt="" draggable="false">
                <span v-else class="tile-placeholder" aria-hidden="true">
                  <i class="state-mark" :class="photos.get(tile.artifact.id)?.state"></i>
                </span>
              </span>
              <i v-if="photos.get(tile.artifact.id)?.url" class="image-sign candidate-mark" aria-hidden="true"
                :class="photos.get(tile.artifact.id)?.state"></i>
              <span v-if="tile.artifact.terms.length" class="tile-terms" aria-hidden="true">
                <i v-for="term in tile.artifact.terms" :key="term" :data-term="term" :style="{ background: patternColor(term) }"></i>
              </span>
            </button>
            <span v-for="label in regionLabels" :key="label.key" class="region-note" aria-hidden="true" :class="label.side"
              :style="{ left: label.box.x + 'px', top: label.box.y + 'px', width: label.box.width + 'px', height: label.box.height + 'px', '--family': label.color }">{{ label.name }}</span>
          </template>
          <template #ui="{ camera }">
            <div class="zoom-controls" role="group" aria-label="画布缩放">
              <button type="button" aria-label="缩小" @click="zoom(1 / 1.3)">−</button>
              <output>{{ Math.round(camera.k * 100) }}%</output>
              <button type="button" aria-label="放大" @click="zoom(1.3)">+</button>
              <button type="button" @click="fit">全景</button>
            </div>
          </template>
        </VisualLayers>

        <section v-if="selected" class="object-note" aria-label="当前器物">
          <header>
            <div><div class="object-id">Main_ID {{ selected.id }}</div><h2>{{ objectName(selected) }}</h2></div>
            <button type="button" aria-label="关闭器物信息" @click="selected = undefined">×</button>
          </header>
          <div v-if="currentPicture?.url" class="object-image">
            <ResourceImage v-if="currentPicture.preview && !previewFailed" :key="selected.id" :src="currentPicture.preview"
              :alt="objectName(selected)" eager @failed="previewFailed = true"/>
            <img v-else :src="currentPicture.url" :alt="objectName(selected)">
          </div>
          <p class="object-status">{{ statusText(selected) }}<span v-if="selected.row.博物馆"> · {{ selected.row.博物馆 }}</span></p>
          <p v-if="selected.terms.length > 1" class="object-combination">
            {{ selected.terms.length }} 个纹样词 · {{ selected.families.length }} 个家族
          </p>
          <ul v-if="selected.terms.length" class="object-terms">
            <li v-for="term in selected.terms" :key="term">
              <i :style="{ background: patternColor(term) }"></i>
              <span>{{ term }}<small>{{ byTerm.get(term)?.family.name ?? "未映射" }}</small></span>
              <small>{{ selected.row.纹样证据字段[term]?.join(" / ") || "无证据字段" }}</small>
            </li>
          </ul>
          <p v-else class="object-status">本轮纹样识别未命中。</p>
          <button class="archive-link" type="button" @click="openArchive">查看器物档案 ↗</button>
        </section>
      </section>
    </div>

    <footer class="explore-foot">
      <span v-if="records.length">按样本 Main_ID 计数 · 一器一片</span>
      <span>布局依据标签共现 · 滚轮缩放 · 双击纹片近看</span>
    </footer>
  </main>
</template>

<style scoped src="./explore.css"></style>
