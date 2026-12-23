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
import {
  criteriaText, emptyCriteria, evidenceOptions, findArtifacts, hasConditions, indexCounts, matches, predicateKey,
  type Criteria, type Evidence, type Predicate,
} from "./research";
import MosaicTile from "./MosaicTile.vue";
import ObserveDialog from "./ObserveDialog.vue";

const catalog = useCatalog();
const layers = ref<InstanceType<typeof VisualLayers> | null>(null);
const records = shallowRef<Artifact[]>([]);
const photos = shallowRef(new Map<string, TilePicture>());
const status = ref("正在读取馆藏样本…");
const failed = ref(false);
const scope = ref<"matched" | "unmatched">("matched");
const selected = shallowRef<Artifact>();
const detailOpen = ref(false), observing = ref(false), previewFailed = ref(false);
const inspectedFamily = ref("");
const draft = shallowRef<Criteria>(emptyCriteria());
const applied = shallowRef<Criteria | null>(null);
const highlighted = computed(() => hasConditions(draft.value));
const matched = computed(() => records.value.filter(r => r.terms.length));
const unmatched = computed(() => records.value.filter(r => !r.terms.length));
const base = computed(() => scope.value === "matched" ? matched.value : unmatched.value);
const visible = computed(() => applied.value ? base.value.filter(r => matches(r, applied.value!)) : base.value);
const visibleIds = computed(() => new Set(visible.value.map(r => r.id)));
const visibleKey = computed(() => visible.value.map(r => r.id).join(","));
const emphasis = computed(() => new Set(highlighted.value ? visible.value.filter(r => matches(r, draft.value)).map(r => r.id) : []));
const counts = computed(() => indexCounts(visible.value, draft.value.evidence));
const combinations = computed(() => summarize(visible.value).combinations.size);
const ratios = computed(() => new Map([...photos.value].map(([id, pic]) => [id, pic.ratio ?? 1])));
const scene = computed(() => layoutMosaic(visible.value, ratios.value));
const regions = computed(() => scope.value === "matched" ? annotateRegions(scene.value.tiles) : []);
const regionBounds = computed(() => annotationBounds(scene.value.bounds, regions.value));
const currentPicture = computed(() => selected.value && photos.value.get(selected.value.id));
const selectedTile = computed(() => scene.value.tiles.find(t => t.artifact.id === selected.value?.id));
const scaleOptions = { minZoom: 0.12, maxZoom: 3.8 };
const scale = computed(() => layers.value?.camera.k ?? 1);
const home = shallowRef({ x: 0, y: 0, k: 1 });
const zoomed = computed(() => {
  const c = layers.value?.camera;
  return c && (Math.abs(c.k - home.value.k) > 0.03 || Math.hypot(c.x - home.value.x, c.y - home.value.y) > 10);
});
const nearView = computed(() => scene.value.tiles.some(t =>
  inView(t) && Math.min(t.width, t.height) * scale.value >= 104));
const minimap = computed(() => {
  const view = layers.value;
  if (!view) return;
  return { x: -view.camera.x / view.camera.k, y: -view.camera.y / view.camera.k,
    width: view.size.width / view.camera.k, height: view.size.height / view.camera.k };
});
const panelLeft = computed(() => {
  const view = layers.value, tile = selectedTile.value;
  return !!(view && tile && view.camera.x + (tile.x + tile.width / 2) * view.camera.k > view.size.width / 2);
});

const query = ref("");
const searchOpen = ref(false);
const blocked = shallowRef<Artifact>();
const results = computed(() => findArtifacts(records.value, query.value));
const exclude = (item: Artifact) => !!applied.value && !matches(item, applied.value);
const compareReady = computed(() => catalog.compare.length === 2 && catalog.compare.every(id => catalog.index.get(id)?.image_id));

function chosen(p: Predicate) {
  return draft.value.predicates.some(q => predicateKey(q) === predicateKey(p));
}
function toggle(p: Predicate) {
  draft.value = { ...draft.value, predicates: chosen(p)
    ? draft.value.predicates.filter(q => predicateKey(q) !== predicateKey(p))
    : [...draft.value.predicates, p] };
}
function evidence(key: Evidence) {
  const selected = draft.value.evidence;
  draft.value = { ...draft.value, evidence: selected.includes(key) ? selected.filter(s => s !== key) : [...selected, key] };
}
function apply() {
  if (highlighted.value) applied.value = draft.value;
}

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
  } catch (error) {
    if (controller.signal.aborted) return;
    failed.value = true;
    status.value = error instanceof Error ? error.message : "无法读取馆藏样本";
  }
}

function fit() {
  const view = layers.value;
  if (!view || !view.size.width) return;
  const compact = view.size.width < 500;
  view.fit(compact ? scene.value.bounds : regionBounds.value, compact ? 12 : 14);
  home.value = { ...view.camera };
}
function inView(tile: Tile, padding = 35) {
  const view = layers.value;
  if (!view) return false;
  const { x, y, k } = view.camera;
  return x + (tile.x + tile.width) * k > -padding && y + (tile.y + tile.height) * k > -padding
    && x + tile.x * k < view.size.width + padding && y + tile.y * k < view.size.height + padding;
}
function zoom(factor: number) {
  const view = layers.value;
  if (view) view.setCamera(zoomAt(view.camera, factor, view.size.width / 2, view.size.height / 2, view.size, scaleOptions));
}
function focusTile(tile: Tile, enlarge: boolean) {
  const view = layers.value;
  if (!view) return;
  const k = enlarge ? Math.max(view.camera.k, Math.min(2.6, 147 / Math.min(tile.width, tile.height))) : view.camera.k;
  view.setCamera({ k, x: view.size.width * 0.48 - (tile.x + tile.width / 2) * k, y: view.size.height / 2 - (tile.y + tile.height / 2) * k });
}
function keyboardFocus(tile: Tile, e: FocusEvent) {
  if ((e.currentTarget as HTMLElement)?.matches(":focus-visible") && !inView(tile, 0)) focusTile(tile, false);
}
function select(item: Artifact) {
  if (selected.value?.id !== item.id) previewFailed.value = false;
  selected.value = item;
  detailOpen.value = true;
}
async function locate(item: Artifact, restore = false) {
  if (exclude(item) && !restore) {
    blocked.value = item;
    return;
  }
  if (restore) applied.value = null;
  blocked.value = undefined;
  searchOpen.value = false;
  scope.value = item.terms.length ? "matched" : "unmatched";
  select(item);
  await nextTick();
  const tile = selectedTile.value;
  if (tile?.artifact.id === item.id) focusTile(tile, true);
}
function submitSearch() {
  if (results.value[0]) void locate(results.value[0]);
  else searchOpen.value = true;
}
function closeDetail(returnFocus = false) {
  detailOpen.value = false;
  if (returnFocus && selectedTile.value && inView(selectedTile.value, 0)) {
    const tile = layers.value?.host?.querySelector<HTMLButtonElement>('[data-main-id="' + CSS.escape(selectedTile.value.artifact.id) + '"]');
    tile?.focus({ preventScroll: true });
  }
}
function escape() {
  if (observing.value || catalog.open || catalog.comparing) return;
  if (searchOpen.value) { searchOpen.value = false; blocked.value = undefined; }
  else closeDetail(true);
}
function openArchive() {
  if (!selected.value) return;
  void catalog.select(selected.value.id).then(() => { catalog.open = true; });
}
function keyboardPan(event: KeyboardEvent) {
  if (event.target !== layers.value?.host && !(event.target as HTMLElement)?.matches(".artifact-tile")) return;
  const view = layers.value;
  if (!view) return;
  const dx = event.key === "ArrowLeft" ? 70 : event.key === "ArrowRight" ? -70 : 0;
  const dy = event.key === "ArrowUp" ? 70 : event.key === "ArrowDown" ? -70 : 0;
  if (dx || dy) view.setCamera({ ...view.camera, x: view.camera.x + dx, y: view.camera.y + dy });
  else if (event.key === "Home") fit();
  else if (event.key === "+" || event.key === "=") zoom(1.3);
  else if (event.key === "-") zoom(1 / 1.3);
  else return;
  event.preventDefault();
}

let drag: { id: number; x: number; y: number; active: boolean } | undefined;
let swallowClick = false;
let clickTimer: ReturnType<typeof setTimeout> | undefined;
function startDrag(e: PointerEvent) {
  swallowClick = false;
  if (e.button === 0 && (e.target as Element).closest(".artifact-tile"))
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, active: false };
}
function moveDrag(e: PointerEvent) {
  const view = layers.value;
  if (!view || !drag || e.pointerId !== drag.id || !e.buttons && e.pointerType === "mouse") return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.active && Math.hypot(dx, dy) < 6) return;
  if (!drag.active) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.active = true;
  }
  view.setCamera({ ...view.camera, x: view.camera.x + dx, y: view.camera.y + dy });
  drag.x = e.clientX; drag.y = e.clientY;
}
function stopDrag(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return;
  swallowClick = drag.active;
  drag = undefined;
  clearTimeout(clickTimer);
  clickTimer = setTimeout(() => { swallowClick = false; }, 0);
}
function guardClick(e: MouseEvent) {
  if (swallowClick && e.detail > 0) { e.preventDefault(); e.stopPropagation(); }
}

watch(visibleKey, fit, { flush: "post" });
const size = computed(() => layers.value?.size);
watch(size, (now, old) => {
  if (now?.width && (!old?.width || now.width !== old.width && !zoomed.value)) fit();
});
onMounted(load);
onUnmounted(() => { request?.abort(); clearTimeout(clickTimer); });
</script>

<template>
  <main class="explore-view" @keydown.esc="escape">
    <header class="explore-head">
      <div class="explore-title"><h1>文明嵌合</h1><span class="view-mode">观纹</span></div>
      <div class="scope-meta"><span>开发样本 <b v-if="records.length">{{ records.length }} 件</b></span><span>cleaned-v1</span></div>
      <form class="sample-search" role="search" @submit.prevent="submitSearch"
        @focusout="e => { if (!(e.currentTarget as HTMLElement | null)?.contains(e.relatedTarget as Node | null)) searchOpen = false; }">
        <label for="sample-query" class="sr-only">搜索开发样本</label>
        <input id="sample-query" v-model="query" type="search" autocomplete="off" placeholder="名称 / Main_ID"
          @focus="searchOpen = true" @input="searchOpen = true; blocked = undefined">
        <button type="submit">定位</button>
        <section v-if="searchOpen && query.trim()" class="search-results" aria-label="样本搜索结果">
          <p v-if="!results.length" role="status">没有匹配器物</p>
          <p v-else class="search-count">{{ results.length }} 件匹配开发样本</p>
          <div v-if="blocked" class="search-blocked" role="status">
            <p>{{ objectName(blocked) }} 已被当前筛选排除。</p>
            <button type="button" @click="locate(blocked, true)">撤销筛选并定位</button>
            <button type="button" @click="searchOpen = false; blocked = undefined">保留筛选</button>
          </div>
          <ul v-if="results.length">
            <li v-for="item in results" :key="item.id"><button type="button" @click="locate(item)">
              <span>{{ objectName(item) }}</span>
              <small>{{ item.id }} · {{ exclude(item) ? "已被筛除" : item.terms.length ? item.row.博物馆 : "纹样未命中" }}</small>
            </button></li>
          </ul>
        </section>
      </form>
    </header>

    <div class="gallery">
      <aside class="motif-index" aria-label="纹样索引">
        <div class="index-heading"><h2>纹样索引</h2><span>当前集合 · 按器物去重</span></div>
        <div class="index-groups">
          <div v-for="family in families" :key="family.key" class="index-group" :style="{ '--family': family.color }">
            <div class="family-row">
              <button type="button" class="family-button" :aria-pressed="chosen({ kind: 'family', value: family.key })"
                @click="toggle({ kind: 'family', value: family.key })">
                <span class="family-mark" aria-hidden="true"></span>
                <span>{{ family.name }}</span><strong>{{ counts.groups.get(family.key) ?? 0 }}</strong>
              </button>
              <button type="button" class="family-open" :aria-label="'展开 ' + family.name + ' 纹样词'"
                :aria-expanded="inspectedFamily === family.key" :aria-controls="'terms-' + family.key"
                @click="inspectedFamily = inspectedFamily === family.key ? '' : family.key">
                {{ inspectedFamily === family.key ? "−" : "+" }}
              </button>
            </div>
            <div class="family-bar" aria-hidden="true"><i :style="{ width: (100 * (counts.groups.get(family.key) ?? 0) / Math.max(1, visible.length)) + '%' }"></i></div>
            <ul v-if="inspectedFamily === family.key" :id="'terms-' + family.key" class="term-list">
              <li v-for="term in family.terms" :key="term"><button type="button"
                :aria-pressed="chosen({ kind: 'term', value: term })" @click="toggle({ kind: 'term', value: term })">
                <span>{{ term }}</span><span>{{ counts.terms.get(term) ?? 0 }}</span>
              </button></li>
            </ul>
          </div>
        </div>
        <div class="research-controls">
          <label for="match-mode">多选方式</label>
          <select id="match-mode" :value="draft.mode" @change="draft = { ...draft, mode: ($event.target as HTMLSelectElement).value === 'all' ? 'all' : 'any' }">
            <option value="any">包含任一（并集）</option><option value="all">同时包含（交集）</option>
          </select>
          <fieldset><legend>证据来源</legend>
            <label v-for="source in evidenceOptions" :key="source.key">
              <input type="checkbox" :checked="draft.evidence.includes(source.key)" @change="evidence(source.key)">{{ source.name }}
            </label>
          </fieldset>
          <p v-if="draft.evidence.length" class="evidence-caption">词项计数按所选证据更新</p>
          <div class="research-actions">
            <button type="button" :disabled="!highlighted" title="用待选条件替换已应用筛选" @click="apply">应用筛选</button>
            <button type="button" :disabled="!highlighted" @click="draft = emptyCriteria()">清除待选</button>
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
        <div class="stage-tools">
          <div class="stage-head">
            <div class="scope-switch" role="group" aria-label="研究集合">
              <button type="button" :disabled="!records.length" :aria-pressed="scope === 'matched'" @click="scope = 'matched'">
                纹样候选 <b>{{ matched.length }}</b>
              </button>
              <button type="button" :disabled="!records.length" :aria-pressed="scope === 'unmatched'" @click="scope = 'unmatched'">
                未命中 <b>{{ unmatched.length }}</b>
              </button>
            </div>
            <span v-if="records.length" class="stage-caption" role="status">
              当前 {{ visible.length }} 件<span v-if="scope === 'matched'"> · {{ combinations }} 种组合</span>
            </span>
          </div>
          <div v-if="applied || highlighted" class="conditions" aria-label="研究条件">
            <p v-if="applied" class="applied-condition"><b>已筛选</b> {{ criteriaText(applied) }} <button type="button" @click="applied = null">撤销筛选</button></p>
            <p v-if="highlighted" class="draft-condition"><b>高亮 {{ emphasis.size }} 件</b> {{ criteriaText(draft) }}</p>
          </div>
        </div>
        <div v-if="status" class="stage-status" role="status">{{ status }} <button v-if="failed" type="button" @click="load">重试</button></div>
        <div v-else-if="!scene.tiles.length" class="stage-status" role="status">
          <span>当前集合 0 件</span><span v-if="applied">没有符合已应用条件的器物</span>
          <button v-if="applied" type="button" @click="applied = null">恢复当前集合</button>
        </div>
        <VisualLayers v-else ref="layers" class="mosaic" :class="{ 'near-view': nearView }" :options="scaleOptions"
          tabindex="0" aria-label="纹片画布，方向键平移，加减键缩放，Home 恢复全景"
          @pointerdown="startDrag" @pointermove="moveDrag" @pointerup="stopDrag" @pointercancel="stopDrag"
          @click.capture="guardClick" @keydown="keyboardPan">
          <template #svg>
            <line v-for="label in regions" :key="label.key" class="region-leader"
              :x1="label.start.x" :y1="label.start.y" :x2="label.end.x" :y2="label.end.y" :stroke="label.color"/>
          </template>
          <template #world>
            <MosaicTile v-for="tile in scene.tiles" :key="tile.artifact.id"
              :tile="tile" :scale="scale" :in-view="inView(tile)" :picture="photos.get(tile.artifact.id)"
              :selected="selected?.id === tile.artifact.id" :compared="catalog.compare.includes(tile.artifact.id)"
              :emphasis="highlighted ? emphasis.has(tile.artifact.id) ? 'match' : 'dim' : 'none'"
              @select="select(tile.artifact)" @inspect="focusTile(tile, true)" @focus-tile="keyboardFocus(tile, $event)"/>
            <span v-for="label in regions" :key="label.key" class="region-note" aria-hidden="true" :class="label.side"
              :style="{ left: label.box.x + 'px', top: label.box.y + 'px', width: label.box.width + 'px', height: label.box.height + 'px', '--family': label.color }">{{ label.name }}</span>
          </template>
          <template #ui="{ camera }">
            <svg v-if="zoomed && minimap" class="minimap" role="img" aria-label="当前视口在全景中的位置"
              :viewBox="[scene.bounds.x, scene.bounds.y, scene.bounds.width, scene.bounds.height].join(' ')">
              <rect v-for="tile in scene.tiles" :key="tile.artifact.id" :x="tile.x" :y="tile.y" :width="tile.width" :height="tile.height"
                :fill="tile.artifact.id === selected?.id ? 'var(--color-accent)' : '#56685d'" stroke="#222b25" stroke-width="7"/>
              <rect v-bind="minimap" fill="none" stroke="#f0cf94" stroke-width="7"/>
            </svg>
            <div class="zoom-controls" role="group" aria-label="画布缩放">
              <span class="scale-name">{{ nearView ? "近察" : "远观" }}</span>
              <button type="button" aria-label="缩小" @click="zoom(1 / 1.3)">−</button>
              <output>{{ Math.round(camera.k * 100) }}%</output>
              <button type="button" aria-label="放大" @click="zoom(1.3)">+</button>
              <button type="button" @click="fit">全景</button>
            </div>
          </template>
        </VisualLayers>

        <section v-if="selected && detailOpen" class="object-note" :class="{ 'panel-left': panelLeft }" aria-label="当前器物">
          <header>
            <div><div class="object-id">Main_ID {{ selected.id }}</div><h2>{{ objectName(selected) }}</h2></div>
            <button type="button" aria-label="关闭器物信息" @click="closeDetail(true)">×</button>
          </header>
          <p v-if="!visibleIds.has(selected.id)" class="object-status outside-selection">此器物在当前集合之外。</p>
          <div v-if="currentPicture?.url" class="object-image">
            <ResourceImage v-if="currentPicture.preview && !previewFailed" :key="selected.id" :src="currentPicture.preview"
              :alt="objectName(selected)" eager @failed="previewFailed = true"/>
            <img v-else :src="currentPicture.url" :alt="objectName(selected)">
          </div>
          <p class="object-status">{{ pictureLabels[currentPicture?.state ?? "unknown"] }} · {{ selected.row.博物馆 }}</p>
          <p v-if="selected.terms.length > 1" class="object-combination">{{ selected.terms.length }} 个纹样词 · {{ selected.families.length }} 个家族</p>
          <ul v-if="selected.terms.length" class="object-terms">
            <li v-for="term in selected.terms" :key="term">
              <i :style="{ background: byTerm.get(term)?.family.color ?? '#929a92' }"></i>
              <button type="button" :aria-pressed="chosen({ kind: 'term', value: term })"
                :aria-label="'追踪纹样 ' + term" @click="toggle({ kind: 'term', value: term })">
                {{ term }}<small>{{ byTerm.get(term)?.family.name ?? "未映射" }}</small>
              </button>
              <small>{{ selected.row.纹样证据字段[term]?.join(" / ") || "无证据字段" }}</small>
            </li>
          </ul>
          <p v-else class="object-status">本轮纹样识别未命中。</p>
          <div class="object-actions">
            <button v-if="currentPicture?.url" class="archive-link" type="button" @click="observing = true">辨纹 · 图像观察</button>
            <button class="archive-link" type="button" @click="openArchive">深究 · 器物档案 ↗</button>
            <button class="archive-link" type="button" @click="catalog.toggleCompare(selected.id)">
              {{ catalog.compare.includes(selected.id) ? "移出对照" : "加入对照" }} · {{ catalog.compare.length }}/2
            </button>
            <button v-if="compareReady" class="archive-link" type="button" @click="catalog.comparing = true">打开双器对照 ↗</button>
          </div>
          <p v-if="catalog.compare.length === 2 && !compareReady" class="object-status">公共图像对照需两件均有已核验展图。</p>
        </section>
      </section>
    </div>
    <ObserveDialog v-if="observing && selected && currentPicture" :key="selected.id" :artifact="selected"
      :picture="currentPicture" @close="observing = false"/>
    <footer class="explore-foot">
      <span v-if="records.length">按样本 Main_ID 计数 · 一器一片</span>
      <span>布局依据标签共现 · 滚轮或加减键缩放 · 拖动或方向键平移</span>
    </footer>
  </main>
</template>

<style scoped src="./explore.css"></style>
