<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { get, imageUrl } from "../../api";
import { useCatalog } from "../../stores/catalog";
import { zoomAt } from "../../visualization/viewport";
import VisualLayers from "../../components/VisualLayers.vue";
import ResourceImage from "../../components/ResourceImage.vue";
import { adaptSamples, objectName, type Artifact, type SampleRow } from "./records";
import { layoutMosaic, type Tile } from "./layout";
import { byTerm, families } from "./motifs";
import { annotateRegions, annotationBounds } from "./regions";
import { atlasPicture, pictureLabels, pictureLibrary, resolveUnassigned, type TilePicture } from "./pictures";
import {
  criteriaText, emptyCriteria, evidenceOptions, findArtifacts, hasConditions, indexCounts, matches, predicateKey,
  type Criteria, type Evidence, type Predicate,
} from "./research";
import MosaicTile from "./MosaicTile.vue";
import ObserveDialog from "./ObserveDialog.vue";
import DateRange from "./DateRange.vue";
import TimeAxis from "./TimeAxis.vue";
import {
  attributeCounts, attributes, available, dateKind, dateLabels, emptyAttributes, formatYears,
  intersects, isLowConfidence, lowConfidenceLabel, matchesAttributes, views, years,
  type AttributeCriteria, type AttributeDimension, type Dimension, type Years,
} from "./dimensions";
import { categoryScene, materialScene, missingScene, suggestedTimeLanes, timelineDomain, timeScene, type DimensionScene } from "./view-layouts";
import { fitLabel, overviewTermColor, type Job } from "./full-layout";
import SpatialOverview from "./SpatialOverview.vue";
import caseSource from "../../../../data/research/cases.json?raw";

interface ResearchCase { main_id: string; type: string; zh: string; source_url: string }
const casesById = new Map((JSON.parse(caseSource) as ResearchCase[]).map(item => [item.main_id,item]));

const route = useRoute(), router = useRouter();
const stateKey = "ht-explore-session-v1";
const saved = readState();
const dataRange = ref<"all" | "sample">(route.query.scope === "sample" ? "sample" : route.query.scope === "all" ? "all" : saved?.range ?? "all");
const full = computed(() => dataRange.value === "all");
const catalog = useCatalog();
const layers = ref<InstanceType<typeof VisualLayers> | null>(null);
const records = shallowRef<Artifact[]>([]);
const candidatePhotos = shallowRef(new Map<string, TilePicture>());
const failedVerified = shallowRef(new Set<string>());
const verifiedImages = computed(() => catalog.data?.items.filter(item => item.image_id) ?? []);
const photos = computed(() => {
  if (!full.value || !verifiedImages.value.length) return candidatePhotos.value;
  const result = new Map(candidatePhotos.value);
  for (const item of verifiedImages.value) {
    if (!result.has(item.main_id) || failedVerified.value.has(item.main_id)) continue;
    const id = item.image_id!;
    result.set(item.main_id, { state: "verified", thumb: imageUrl(id,"thumb"),
      preview: imageUrl(id,"preview"), original: imageUrl(id,"original") });
  }
  return result;
});
const status = ref("正在读取馆藏样本…");
const failed = ref(false);
const dimension = ref<Dimension>(saved?.dimension ?? "motif");
type PanelScopes = Record<Dimension, "matched" | "unmatched">;
const scopes = ref<PanelScopes>(saved?.scopes ?? { motif: "matched", material: "matched", time: "matched", category: "matched" });
const scope = computed({ get: () => scopes.value[dimension.value], set: value => { scopes.value[dimension.value] = value; } });
const viewName = computed(() => views.find(v => v.key === dimension.value)!);
const selected = shallowRef<Artifact>();
const detailOpen = ref(saved?.detailOpen ?? false), observing = ref(false), previewFailed = ref(false);
const inspectedFamily = ref("");
const draft = shallowRef<Criteria>(saved?.draft ?? emptyCriteria());
const applied = shallowRef<Criteria | null>(saved?.applied ?? null);
const attributeDimensions = ["material", "category"] as const;
const attributeNames = { material: "材质", category: "分类" };
const attrDrafts = ref<Record<AttributeDimension, AttributeCriteria>>(saved?.attrDrafts ?? { material: emptyAttributes(), category: emptyAttributes() });
const attrApplied = ref<Partial<Record<AttributeDimension, AttributeCriteria>>>(saved?.attrApplied ?? {});
const dateRange = shallowRef<Years | null>(saved?.date ?? null);
const timeDomain = computed(() => timelineDomain(records.value));
const attrView = computed(() => dimension.value === "material" || dimension.value === "category" ? dimension.value : undefined);
const activeAttrDraft = computed(() => attrView.value ? attrDrafts.value[attrView.value] : undefined);
const motifHighlighted = computed(() => hasConditions(draft.value));
const highlighted = computed(() => motifHighlighted.value || attributeDimensions.some(d => attrDrafts.value[d].terms.length));
const filtersActive = computed(() => !!applied.value || !!dateRange.value || attributeDimensions.some(d => !!attrApplied.value[d]));
const matched = computed(() => records.value.filter(r => available(r, dimension.value)));
const unmatched = computed(() => records.value.filter(r => !available(r, dimension.value)));
const base = computed(() => scope.value === "matched" ? matched.value : unmatched.value);
function passes(r: Artifact, pending = false) {
  const motif = pending ? draft.value : applied.value;
  const sets = pending ? attrDrafts.value : attrApplied.value;
  return (!motif || matches(r, motif)) && attributeDimensions.every(d => !sets[d] || matchesAttributes(r, d, sets[d]!))
    && (pending || intersects(years(r), dateRange.value));
}
const visible = computed(() => filtersActive.value ? base.value.filter(r => passes(r)) : base.value);
const visibleIds = computed(() => new Set(visible.value.map(r => r.id)));
const visibleKey = computed(() => visible.value.map(r => r.id).join(","));
const emphasis = computed(() => new Set(highlighted.value ? visible.value.filter(r => passes(r, true)).map(r => r.id) : []));
const counts = computed(() => indexCounts(visible.value, draft.value.evidence));
const combinations = computed(() => new Set(visible.value.map(item => item.combination)).size);
const ratios = computed(() => new Map([...photos.value].map(([id, pic]) => [id, pic.ratio ?? 1])));
const fullScene = shallowRef<DimensionScene>(missingScene([]));
const layoutBusy = ref(false), layoutError = ref(false), layoutMs = ref(0);
const layoutCache = new Map<string, DimensionScene>();
let worker: Worker | undefined;
let restoreCamera = saved?.camera && saved.range === dataRange.value ? saved.camera : undefined;
let pendingFocus: string | undefined;
let loadStart = 0;
const initialPaint = ref(0);
const scene = computed<DimensionScene>(() => {
  if (full.value) return fullScene.value;
  if (dimension.value === "motif") return layoutMosaic(visible.value, ratios.value);
  if (scope.value === "unmatched") return missingScene(visible.value);
  if (dimension.value === "material") return materialScene(visible.value, ratios.value);
  if (dimension.value === "category") return categoryScene(visible.value);
  return timeScene(visible.value, timeDomain.value);
});
const regionScale = computed(() => full.value && scene.value.tiles.length > 100 ? 4.5 : 1);
const regions = computed(() => dimension.value === "motif" && scope.value === "matched" ? annotateRegions(scene.value.tiles, regionScale.value) : []);
const regionBounds = computed(() => annotationBounds(scene.value.bounds, regions.value));
const currentPicture = computed(() => selected.value && photos.value.get(selected.value.id));
watch(() => currentPicture.value?.preview, () => { previewFailed.value = false; });
const researchCase = computed(() => selected.value && casesById.get(selected.value.id));
const selectedTile = computed(() => scene.value.tiles.find(t => t.artifact.id === selected.value?.id));
const selectedYears = computed(() => selectedTile.value ? years(selectedTile.value.artifact) : null);
const attrVocabulary = computed(() => attrView.value ? [...attributeCounts(records.value, attrView.value).keys()].sort((a,b) => a.localeCompare(b, "zh")) : []);
const currentAttrCounts = computed(() => attrView.value ? attributeCounts(visible.value, attrView.value) : new Map<string, number>());
const attrPalette = ["#a9c3aa","#d3a28a","#aec1d4","#d5bd85","#c6a7c6","#84b5b9","#bd9fa1","#a9ad82","#ccb9a0","#a9a4d0"];
function attributeColor(index: number) {
  if (full.value) {
    const hue = Math.round((28 + index * 137.508) % 360);
    const lightness = [69, 61, 75][index % 3];
    return `hsl(${hue} 38% ${lightness}%)`;
  }
  return index < attrPalette.length ? attrPalette[index] : `color-mix(in srgb, ${attrPalette[index % attrPalette.length]}, #506a63 29%)`;
}
const paletteByView = computed(() => Object.fromEntries(attributeDimensions.map(d => [d, new Map(
  [...attributeCounts(records.value,d).keys()].sort((a,b) => a.localeCompare(b, "zh"))
    .map((term,i) => [term, attributeColor(i)]),
)])) as Record<AttributeDimension, Map<string,string>>);
function swatches(item: Artifact) {
  const d = attrView.value;
  if (d) return attributes(item,d).map(label => ({ label, color: paletteByView.value[d].get(label) ?? "#929a92" }));
  if (dimension.value === "time") {
    const marker = dateLabels[dateKind(item)];
    return [{ label: marker.name, color: marker.color }];
  }
}
const dateCounts = computed(() => {
  const mapped = { interval: 0, approximate: 0, review: 0, lowConfidence: 0, unknown: 0 };
  for (const r of visible.value) mapped[dateKind(r)]++;
  return mapped;
});
const swatchMap = computed(() => new Map(scene.value.tiles.map(t => [t.artifact.id, swatches(t.artifact)
  ?? t.artifact.terms.map(label => ({ label, color: overviewTermColor(label) }))])));
const renderTiles = computed(() => full.value
  ? scene.value.tiles.filter(t => Math.min(t.width, t.height) * scale.value >= 37 && inView(t, 16))
  : scene.value.tiles);
const drawnZones = computed(() => scene.value.zones?.filter(z => z.level === "section"
  || (fitLabel(z,scale.value) && (!z.labelHeight || z.labelHeight * scale.value >= 11))));
const layoutIndex = computed(() => new Map(visible.value.map(r => [r.id,r])));
const timeLanes = computed(() => suggestedTimeLanes(records.value,timeDomain.value));
const photoCounts = computed(() => {
  const totals: Record<string,number> = {};
  for (const r of visible.value) {
    const p = photos.value.get(r.id)?.state ?? "unknown";
    totals[p]=(totals[p]??0)+1;
  }
  return totals;
});
const photoSummary = computed(() => {
  const counts = photoCounts.value;
  const segments = ["候选 " + (counts.candidate ?? 0), "歧义 " + (counts.ambiguous ?? 0)];
  for (const [key, label] of Object.entries({ verified: "已核验", missing: "缺图", "source-placeholder": "原图占位",
    failed: "加载失败", unknown: "待确认" })) {
    if (counts[key]) segments.push(label + " " + counts[key]);
  }
  return segments.join(" · ");
});
function attrText(c: AttributeCriteria) { return c.terms.join(c.mode === "all" ? " ∩ " : " ∪ "); }
const pendingText = computed(() => [criteriaText(draft.value), ...attributeDimensions.filter(d => attrDrafts.value[d].terms.length)
  .map(d => attributeNames[d] + " " + attrText(attrDrafts.value[d]))].filter(Boolean).join("；"));
const scaleOptions = { minZoom: 0.025, maxZoom: 3.8 };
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
const exclude = (item: Artifact) => !passes(item);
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
  if (motifHighlighted.value) applied.value = draft.value;
}
function toggleAttr(d: AttributeDimension, term: string) {
  const previous = attrDrafts.value[d], list = previous.terms;
  attrDrafts.value[d] = { ...previous, terms: list.includes(term) ? list.filter(t => t !== term) : [...list, term] };
}
function setAttrMode(d: AttributeDimension, mode: string) {
  attrDrafts.value[d] = { ...attrDrafts.value[d], mode: mode === "all" ? "all" : "any" };
}
function restoreFilters() {
  applied.value = null;
  attrApplied.value = {};
  dateRange.value = null;
}

let request: AbortController | undefined;
async function load() {
  request?.abort();
  const controller = new AbortController();
  request = controller;
  failed.value = false;
  failedVerified.value = new Set();
  layoutError.value = false;
  loadStart = performance.now();
  initialPaint.value = 0;
  status.value = "正在读取馆藏样本…";
  try {
    const suffix = dataRange.value;
    status.value = suffix === "all" ? "正在读取全量馆藏…" : "正在读取馆藏样本…";
    const items = adaptSamples(await get<SampleRow[]>("collection/atlas?source=" + suffix, controller.signal));
    controller.signal.throwIfAborted();
    if (suffix === "all") {
      const list = new Map(items.map(item => [item.id, atlasPicture(item)]));
      candidatePhotos.value = new Map(list);
      records.value = items;
      selected.value = items.find(r => r.id === (selected.value?.id ?? saved?.selected));
      status.value = items.length ? "" : "当前馆藏集合为空";
      void resolveUnassigned(items,list,controller.signal).then(() => {
        if (!controller.signal.aborted) candidatePhotos.value = new Map([...list].map(([id,p]) =>
          [id, candidatePhotos.value.get(id)?.state === "failed" ? candidatePhotos.value.get(id)! : p]));
      });
      return;
    }
    status.value = "正在核对样本候选图和图像比例…";
    const readPicture = pictureLibrary(controller.signal);
    const resolved = await Promise.all(items.map(async item => [item.id, await readPicture(item)] as const));
    controller.signal.throwIfAborted();
    candidatePhotos.value = new Map(resolved);
    records.value = items;
    selected.value = items.find(r => r.id === (selected.value?.id ?? saved?.selected));
    status.value = items.length ? "" : "当前样本集合为空";
  } catch (error) {
    if (controller.signal.aborted) return;
    failed.value = true;
    status.value = error instanceof Error ? error.message : "无法读取馆藏样本";
  }
}

function readState(): SavedState | undefined {
  try {
    const raw: SavedState = JSON.parse(sessionStorage.getItem(stateKey) ?? "null");
    return raw && views.some(v => v.key === raw.dimension) ? raw : undefined;
  } catch { return undefined; }
}
interface SavedState {
  range: "all" | "sample"; dimension: Dimension; scopes: PanelScopes; selected?: string;
  draft: Criteria; applied: Criteria | null; attrDrafts: Record<AttributeDimension, AttributeCriteria>;
  attrApplied: Partial<Record<AttributeDimension, AttributeCriteria>>; date: Years | null; detailOpen: boolean;
  camera?: { x: number; y: number; k: number };
}
function saveState() {
  try {
    const data: SavedState = { range: dataRange.value, dimension: dimension.value, scopes: scopes.value, selected: selected.value?.id,
      draft: draft.value, applied: applied.value, attrDrafts: attrDrafts.value, attrApplied: attrApplied.value, date: dateRange.value,
      detailOpen: detailOpen.value, camera: layers.value?.camera };
    sessionStorage.setItem(stateKey, JSON.stringify(data));
  } catch { /* Storage is optional. */ }
}
function changeRange(next: "all" | "sample") {
  if (dataRange.value === next) return;
  worker?.terminate(); worker = undefined;
  layoutCache.clear();
  records.value = []; fullScene.value = missingScene([]);
  layoutBusy.value = false;
  scope.value = "matched";
  restoreCamera = undefined;
  dataRange.value = next;
  void router.replace({ query: { ...route.query, scope: next } });
  void load();
}
function thumbFailed(id: string) {
  const pic = photos.value.get(id);
  if (!full.value || !pic || pic.state === "failed") return;
  if (pic.state === "verified") {
    failedVerified.value = new Set(failedVerified.value).add(id);
    const candidate = candidatePhotos.value.get(id);
    if (candidate?.thumb || candidate?.preview) return;
  }
  candidatePhotos.value = new Map(candidatePhotos.value).set(id, { ...pic, thumb: undefined, state: "failed" });
}
async function showLayout(next: DimensionScene, milliseconds: number) {
  layoutBusy.value = false;
  fullScene.value = next;
  layoutMs.value = milliseconds;
  await nextTick();
  if (fullScene.value !== next || layoutBusy.value) return;
  fit();
  if (restoreCamera && layers.value) { layers.value.setCamera(restoreCamera); restoreCamera = undefined; }
  if (pendingFocus) {
    const tile = next.tiles.find(x => x.artifact.id === pendingFocus);
    pendingFocus = undefined;
    if (tile) focusTile(tile,true);
  }
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!initialPaint.value && fullScene.value === next && !layoutBusy.value)
      initialPaint.value = Math.round(performance.now() - loadStart);
  }));
}
function scheduleLayout() {
  if (!full.value) return;
  worker?.terminate(); worker = undefined;
  layoutError.value = false;
  if (!visible.value.length) { fullScene.value = missingScene([]); layoutBusy.value = false; pendingFocus = undefined; return; }
  const key = dimension.value + ":" + scope.value + ":" + visibleKey.value;
  const cached = layoutCache.get(key);
  if (cached) {
    layoutCache.delete(key);
    layoutCache.set(key,cached);
    void showLayout(cached,0);
    return;
  }
  layoutBusy.value = true;
  const task = new Worker(new URL("./layout.worker.ts", import.meta.url), { type: "module" });
  worker = task;
  const items = visible.value;
  const missing = scope.value === "unmatched";
  const view = dimension.value;
  const job: Job = missing ? { items, dimension: view, missing }
    : view === "time" ? { items, dimension: view, missing, domain: timeDomain.value, timeLanes: timeLanes.value }
    : { items, dimension: view, missing };
  const byId = layoutIndex.value;
  task.addEventListener("error", () => {
    if (worker === task) { layoutBusy.value = false; layoutError.value = true; worker = undefined; }
    task.terminate();
  }, { once: true });
  task.addEventListener("message", ({ data }) => {
    if (worker !== task) return;
    task.terminate(); worker = undefined;
    if (data.error) { layoutBusy.value = false; layoutError.value = true; return; }
    const next: DimensionScene = { ...data.scene, tiles: data.scene.tiles.map(({ id, ...tile }: Omit<Tile,"artifact"> & {id:string}) => ({
      ...tile, artifact: byId.get(id)!,
    })) };
    layoutCache.set(key,next);
    if (layoutCache.size > 6) layoutCache.delete(layoutCache.keys().next().value!);
    void showLayout(next,data.milliseconds);
  }, { once: true });
  task.postMessage(job);
}

function fit() {
  const view = layers.value;
  if (!view || !view.size.width) return;
  const compact = view.size.width < 500;
  view.fit(compact ? scene.value.bounds : regionBounds.value, compact ? 12 : 14);
  if (dimension.value !== "motif" && view.camera.k > 2.1) {
    view.setCamera(zoomAt(view.camera, 2.1 / view.camera.k, view.size.width / 2, view.size.height / 2, view.size, scaleOptions));
  }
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
  if (restore) restoreFilters();
  blocked.value = undefined;
  searchOpen.value = false;
  scope.value = available(item, dimension.value) ? "matched" : "unmatched";
  select(item);
  await nextTick();
  if (full.value && layoutBusy.value) { pendingFocus = item.id; return; }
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
let canvasDown: { x:number; y:number } | undefined;
function startDrag(e: PointerEvent) {
  canvasDown = { x:e.clientX, y:e.clientY };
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
function pickCanvas(e: MouseEvent, enlarge = false) {
  if (!full.value || layoutBusy.value || (e.target as Element).closest("button,[data-no-pan]")) return;
  if (canvasDown && Math.hypot(e.clientX-canvasDown.x,e.clientY-canvasDown.y)>6) return;
  const view=layers.value, rect=view?.host?.getBoundingClientRect();
  if (!view || !rect) return;
  const {x,y,k}=view.camera;
  const px=(e.clientX-rect.x-x)/k, py=(e.clientY-rect.y-y)/k;
  const tile=scene.value.tiles.find(t=>px>=t.x && px<t.x+t.width && py>=t.y && py<t.y+t.height);
  if (tile) { select(tile.artifact); if (enlarge) focusTile(tile,true); }
}

const animating = new Map<Element, Animation>();
let switchId = 0;
function cancelReorder() {
  for (const animation of animating.values()) animation.cancel();
  animating.clear();
}
async function switchDimension(next: Dimension) {
  if (next === dimension.value) return;
  const id = ++switchId;
  const first = new Map([...layers.value?.host?.querySelectorAll<HTMLElement>(".artifact-tile") ?? []]
    .map(node => [node.dataset.mainId, node.getBoundingClientRect()]));
  cancelReorder();
  if (full.value && nearView.value && detailOpen.value && selected.value && visibleIds.value.has(selected.value.id))
    pendingFocus = selected.value.id;
  dimension.value = next;
  if (selected.value && passes(selected.value)) scope.value = available(selected.value, next) ? "matched" : "unmatched";
  if (full.value) return;
  await nextTick();
  if (id !== switchId) return;
  fit();
  await nextTick();
  if (id !== switchId || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const k = scale.value;
  for (const node of layers.value?.host?.querySelectorAll<HTMLElement>(".artifact-tile") ?? []) {
    const start = first.get(node.dataset.mainId), end = node.getBoundingClientRect();
    if (!start || !end.width || !end.height) continue;
    const { left, top, width, height } = start;
    const move = `translate(${(left - end.left) / k}px,${(top - end.top) / k}px) scale(${width / end.width},${height / end.height})`;
    const animation = node.animate([{ transform: move, transformOrigin: "0 0" }, { transform: "none", transformOrigin: "0 0" }],
      { duration: 420, easing: "cubic-bezier(.24,.7,.28,1)" });
    animating.set(node, animation);
    void animation.finished.then(() => { if (animating.get(node) === animation) animating.delete(node); }, () => {});
  }
}
watch([dimension, scope, visibleKey, full], () => { cancelReorder(); if (full.value) scheduleLayout(); else fit(); }, { flush: "post" });
const size = computed(() => layers.value?.size);
watch(size, (now, old) => {
  if (now?.width && (!old?.width || now.width !== old.width && !zoomed.value)) {
    fit();
    if (!full.value && restoreCamera && layers.value) { layers.value.setCamera(restoreCamera); restoreCamera = undefined; }
  }
});
onMounted(load);
onBeforeUnmount(saveState);
onUnmounted(() => { switchId++; cancelReorder(); request?.abort(); worker?.terminate(); clearTimeout(clickTimer); });
</script>

<template>
  <main class="explore-view" :data-dimension="dimension" :data-scope="dataRange" :data-layout-ms="Math.round(layoutMs)"
    :data-first-paint-ms="initialPaint" :data-position-count="layoutBusy ? 0 : scene.tiles.length" @keydown.esc="escape">
    <header class="explore-head">
      <div class="explore-title"><h1>文明嵌合</h1></div>
      <div class="dimension-switch" role="group" aria-label="观察维度">
        <button v-for="view in views" :key="view.key" type="button" :aria-pressed="dimension === view.key"
          @click="switchDimension(view.key)">{{ view.name }}</button>
      </div>
      <div class="scope-meta">
        <div class="data-scope" role="group" aria-label="数据范围">
          <button type="button" :aria-pressed="full" @click="changeRange('all')">全量馆藏</button>
          <button type="button" :aria-pressed="!full" @click="changeRange('sample')">开发样本</button>
        </div>
        <span v-if="records.length">{{ records.length }} 件 · cleaned-v1</span>
      </div>
      <form class="sample-search" role="search" @submit.prevent="submitSearch"
        @focusout="e => { if (!(e.currentTarget as HTMLElement | null)?.contains(e.relatedTarget as Node | null)) searchOpen = false; }">
        <label for="sample-query" class="sr-only">{{ full ? "搜索全量馆藏" : "搜索开发样本" }}</label>
        <input id="sample-query" v-model="query" type="search" autocomplete="off" placeholder="名称 / Main_ID"
          @focus="searchOpen = true" @input="searchOpen = true; blocked = undefined">
        <button type="submit">定位</button>
        <section v-if="searchOpen && query.trim()" class="search-results" aria-label="器物搜索结果">
          <p v-if="!results.length" role="status">没有匹配器物</p>
          <p v-else class="search-count">{{ results.length }} 件匹配<span v-if="results.length > 50"> · 显示前 50 件，可继续缩小查询</span></p>
          <div v-if="blocked" class="search-blocked" role="status">
            <p>{{ objectName(blocked) }} 已被当前筛选排除。</p>
            <button type="button" @click="locate(blocked, true)">撤销筛选并定位</button>
            <button type="button" @click="searchOpen = false; blocked = undefined">保留筛选</button>
          </div>
          <ul v-if="results.length">
            <li v-for="item in results.slice(0,50)" :key="item.id"><button type="button" @click="locate(item)">
              <span>{{ objectName(item) }}</span>
              <small>{{ item.id }} · {{ exclude(item) ? "已被筛除" : available(item, dimension) ? item.row.博物馆 : viewName.missing }}</small>
            </button></li>
          </ul>
        </section>
      </form>
    </header>

    <div class="gallery">
      <aside class="motif-index" :aria-label="dimension === 'motif' ? '纹样索引' : dimension === 'time' ? '年代索引' : attributeNames[attrView!] + '索引'">
        <div class="index-heading">
          <h2>{{ dimension === 'motif' ? '纹样索引' : dimension === 'time' ? '年代索引' : attributeNames[attrView!] + '索引' }}</h2>
          <span>当前集合 · 按器物去重</span>
        </div>
        <template v-if="dimension === 'motif'">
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
            <button type="button" :disabled="!motifHighlighted" title="用待选条件替换已应用筛选" @click="apply">应用筛选</button>
            <button type="button" :disabled="!motifHighlighted" @click="draft = emptyCriteria()">清除待选</button>
          </div>
        </div>
        </template>
        <template v-else-if="attrView && activeAttrDraft">
          <p class="dimension-hint">{{ attrView === "material" ? "按完整材质组合分块，邻近块优先共享材质。"
            : "使用规范分类词及实际组合。单类与复合是展示分组，正式父子层级待确认。" }}</p>
          <ul class="attribute-list">
            <li v-for="term in attrVocabulary" :key="term">
              <button type="button" :aria-pressed="activeAttrDraft.terms.includes(term)" @click="toggleAttr(attrView, term)">
                <i aria-hidden="true" :style="{ background: paletteByView[attrView].get(term) }"></i>
                <span>{{ term }}</span><small>{{ currentAttrCounts.get(term) ?? 0 }}</small>
              </button>
            </li>
          </ul>
          <div class="research-controls">
            <label for="attribute-mode">多选方式</label>
            <select id="attribute-mode" :value="activeAttrDraft.mode" @change="setAttrMode(attrView, ($event.target as HTMLSelectElement).value)">
              <option value="any">包含任一（并集）</option><option value="all">同时包含（交集）</option>
            </select>
            <div class="research-actions">
              <button type="button" :disabled="!activeAttrDraft.terms.length" @click="attrApplied[attrView] = activeAttrDraft">应用筛选</button>
              <button type="button" :disabled="!activeAttrDraft.terms.length" @click="attrDrafts[attrView] = emptyAttributes()">清除待选</button>
            </div>
          </div>
        </template>
        <template v-else>
          <p class="dimension-hint">按起止年中点落入 250 年等宽时间箱，每器计一次。同箱内位置用于排版。选中可看原始区间与依据。</p>
          <ul class="attribute-list date-key">
            <li v-for="(marker, key) in dateLabels" :key="key">
              <i aria-hidden="true" :style="{ background: marker.color }"></i><span>{{ marker.name }}</span><small>{{ dateCounts[key] }}</small>
            </li>
          </ul>
        </template>
        <div class="index-legend">
          <div class="sample-strip" aria-hidden="true"><i></i><i></i><i></i></div>
          <p>{{ dimension === "motif" ? "每段对应一个纹样词，颜色表示家族。"
            : dimension === "time" ? "边缘色标表示年代状态。金线显示所选器物的起止区间。" : "每段对应一个规范词，复合器物保留全部标签。" }}</p>
          <ul class="picture-key" aria-label="图像状态图例">
            <li><i class="candidate-mark" aria-hidden="true"></i>候选图待核验</li>
            <li v-if="photoCounts.verified"><i class="candidate-mark verified-mark" aria-hidden="true"></i>已核验图</li>
            <li><i class="state-mark ambiguous" aria-hidden="true"></i>歧义候选</li>
            <li><i class="state-mark" aria-hidden="true"></i>图像不可用</li>
          </ul>
          <p v-if="full && records.length" class="photo-context">当前集合 {{ photoSummary }}</p>
        </div>
      </aside>

      <section class="stage" aria-label="文明嵌合画布">
        <div class="stage-tools">
          <div class="stage-head">
            <div class="scope-switch" role="group" aria-label="研究集合">
              <button type="button" :disabled="!records.length" :aria-pressed="scope === 'matched'" @click="scope = 'matched'">
                {{ viewName.known }} <b>{{ matched.length }}</b>
              </button>
              <button type="button" :disabled="!records.length" :aria-pressed="scope === 'unmatched'" @click="scope = 'unmatched'">
                {{ viewName.missing }} <b>{{ unmatched.length }}</b>
              </button>
            </div>
            <span v-if="records.length" class="stage-caption" role="status">
              当前 {{ visible.length }} 件<span v-if="scope === 'matched' && dimension === 'motif'"> · {{ combinations }} 种纹样组合</span>
              <span v-else-if="scope === 'matched' && attrView"> · {{ scene.zones?.filter(z => z.level === "group").length ?? 0 }} 种{{ attributeNames[attrView] }}组合</span>
              <span v-else-if="scene.plot"> · {{ scene.plot.bins.filter(b => b.count).length }} 个有样本时间箱</span>
            </span>
          </div>
          <div v-if="filtersActive || highlighted" class="conditions" aria-label="研究条件">
            <p v-if="applied" class="applied-condition"><b>已筛选</b> {{ criteriaText(applied) }} <button type="button" @click="applied = null">撤销筛选</button></p>
            <template v-for="d in attributeDimensions" :key="d">
              <p v-if="attrApplied[d]" class="applied-condition"><b>已筛选 · {{ attributeNames[d] }}</b> {{ attrText(attrApplied[d]!) }}
                <button type="button" @click="delete attrApplied[d]">撤销{{ attributeNames[d] }}</button></p>
            </template>
            <p v-if="dateRange" class="applied-condition"><b>年代相交</b> {{ formatYears(dateRange) }}</p>
            <p v-if="highlighted" class="draft-condition"><b>高亮 {{ emphasis.size }} 件</b> {{ pendingText }}</p>
          </div>
        </div>
        <div v-if="status" class="stage-status" role="status">{{ status }} <button v-if="failed" type="button" @click="load">重试</button></div>
        <div v-else-if="layoutBusy" class="stage-status" role="status">正在布置 {{ visible.length }} 件器物…</div>
        <div v-else-if="layoutError" class="stage-status" role="alert">布局计算未完成 <button type="button" @click="scheduleLayout">重试布局</button></div>
        <div v-else-if="!scene.tiles.length" class="stage-status" role="status">
          <span>当前集合 0 件</span><span v-if="filtersActive">没有同时符合已应用条件的器物</span>
          <button v-if="filtersActive" type="button" @click="restoreFilters">恢复当前集合</button>
        </div>
        <VisualLayers v-else ref="layers" class="mosaic" :class="{ 'near-view': nearView && zoomed }" :options="scaleOptions"
          tabindex="0" aria-label="纹片画布，方向键平移，加减键缩放，Home 恢复全景"
          @pointerdown="startDrag" @pointermove="moveDrag" @pointerup="stopDrag" @pointercancel="stopDrag"
          @click.capture="guardClick" @click="pickCanvas($event)" @dblclick="pickCanvas($event, true)" @keydown="keyboardPan">
          <template #canvas="{ camera }">
            <SpatialOverview v-if="full" :camera="camera" :tiles="scene.tiles" :shades="swatchMap" :photos="photos"
              :emphasis="emphasis" :highlighted="highlighted" :selected="selected?.id" :tint="dimension !== 'time'"/>
          </template>
          <template #svg>
            <TimeAxis v-if="scene.plot" :plot="scene.plot" :range="dateRange" :selected="selectedYears" :scale="scale"/>
            <g v-for="zone in drawnZones" :key="zone.level + ':' + zone.title" class="dimension-zone" :class="zone.level">
              <rect v-if="zone.level === 'group'" :x="zone.x + 1" :y="zone.y + 1" :width="zone.width - 2" :height="zone.height - 2"
                rx="1" fill="#252d28" :fill-opacity="full ? 0 : .62" stroke="#47564b" stroke-width="1"/>
              <line v-else :x1="zone.x" :x2="zone.x + zone.width"
                :y1="zone.y + (zone.labelHeight ?? 28)" :y2="zone.y + (zone.labelHeight ?? 28)" stroke="#718675"/>
            </g>
            <line v-for="label in regions" :key="label.key" class="region-leader"
              :x1="label.start.x" :y1="label.start.y" :x2="label.end.x" :y2="label.end.y" :stroke="label.color"/>
          </template>
          <template #world>
            <MosaicTile v-for="tile in renderTiles" :key="tile.artifact.id"
              :tile="tile" :scale="scale" :in-view="inView(tile)" :picture="photos.get(tile.artifact.id)"
              :swatches="swatches(tile.artifact)"
              :selected="selected?.id === tile.artifact.id" :compared="catalog.compare.includes(tile.artifact.id)"
              :emphasis="highlighted ? emphasis.has(tile.artifact.id) ? 'match' : 'dim' : 'none'"
              @thumb-failed="thumbFailed(tile.artifact.id)"
              @select="select(tile.artifact)" @inspect="focusTile(tile, true)" @focus-tile="keyboardFocus(tile, $event)"/>
            <div v-for="zone in drawnZones" :key="zone.level + ':' + zone.title" class="zone-label"
              :class="zone.level" :title="zone.title + ' · ' + zone.count + ' 件'"
              :style="{ left: zone.x + 'px', top: zone.y + 'px', width: zone.width + 'px',
                '--zone-size': (full ? (zone.level === 'section' ? 13 : 10) / scale : Math.min(zone.level === 'section' ? 17 : 12, (zone.level === 'section' ? 22 : 15) / scale)) + 'px',
                '--zone-height': zone.labelHeight ? Math.min(zone.labelHeight, 30 / scale) + 'px' : undefined }">
              <span>{{ zone.title }}</span><small>{{ zone.count }}</small>
            </div>
            <span v-for="label in regions" :key="label.key" class="region-note" aria-hidden="true" :class="label.side"
              :style="{ left: label.box.x + 'px', top: label.box.y + 'px', width: label.box.width + 'px', height: label.box.height + 'px',
                '--region-size': regionScale > 1 ? Math.min(14 * regionScale, 12 / scale) + 'px' : undefined,
                '--family': label.color }">{{ label.name }}</span>
          </template>
          <template #ui="{ camera }">
            <svg v-if="zoomed && minimap" class="minimap" role="img" aria-label="当前视口在全景中的位置"
              :viewBox="[scene.bounds.x, scene.bounds.y, scene.bounds.width, scene.bounds.height].join(' ')">
              <template v-if="!full"><rect v-for="tile in scene.tiles" :key="tile.artifact.id" :x="tile.x" :y="tile.y" :width="tile.width" :height="tile.height"
                :fill="tile.artifact.id === selected?.id ? 'var(--color-accent)' : '#56685d'" stroke="#222b25" stroke-width="7"/></template>
              <rect v-else v-bind="scene.bounds" fill="#35443a" stroke="#869886" :stroke-width="scene.bounds.width/110"/>
              <rect v-bind="minimap" fill="none" stroke="#f0cf94" stroke-width="7"/>
            </svg>
            <span v-if="full && !renderTiles.length" class="overview-note">全景显示全部纹片位置 · 放大后加载视口内图像</span>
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
          <p v-if="!available(selected, dimension)" class="object-status outside-selection">{{ viewName.missing }}<span v-if="exclude(selected)"> · 已被条件排除</span></p>
          <p v-else-if="!visibleIds.has(selected.id)" class="object-status outside-selection">此器物在当前集合之外。</p>
          <div v-if="currentPicture?.url || currentPicture?.thumb || currentPicture?.preview" class="object-image">
            <ResourceImage v-if="currentPicture.preview && !previewFailed" :key="selected.id" :src="currentPicture.preview"
              :alt="objectName(selected)" eager @failed="previewFailed = true"/>
            <img v-else-if="currentPicture.url" :src="currentPicture.url" :alt="objectName(selected)">
            <ResourceImage v-else-if="currentPicture.thumb" :src="currentPicture.thumb" :alt="objectName(selected)" eager/>
            <p v-else>图像暂不可用</p>
          </div>
          <p class="object-status">{{ pictureLabels[currentPicture?.state ?? "unknown"] }} · {{ selected.row.博物馆 }}</p>
          <p v-if="isLowConfidence(selected, '材质')" class="object-status outside-selection">材质 · {{ lowConfidenceLabel }}</p>
          <p v-if="dimension !== 'time' && isLowConfidence(selected, '年代')" class="object-status outside-selection">年代 · {{ lowConfidenceLabel }}</p>
          <dl v-if="dimension !== 'motif'" class="dimension-detail">
            <template v-if="attrView">
              <dt>规范{{ attributeNames[attrView] }}</dt>
              <dd>{{ attributes(selected, attrView).join("、") || "未归类" }}</dd>
              <dt v-if="selected.row.未映射词[attrView === 'material' ? '材质' : '分类']?.length">原项未映射</dt>
              <dd v-if="selected.row.未映射词[attrView === 'material' ? '材质' : '分类']?.length">
                {{ selected.row.未映射词[attrView === 'material' ? '材质' : '分类'].join("、") }}
              </dd>
            </template>
            <template v-else>
              <dt>清洗区间</dt><dd>{{ years(selected) ? formatYears(years(selected)!) : "年代未知" }}</dd>
              <dt>年代原文</dt><dd>{{ selected.row.年代原文 || "未记录" }}</dd>
              <dt>依据与状态</dt>
              <dd :class="{ 'low-confidence': dateKind(selected) === 'lowConfidence' }">
                <template v-if="dateKind(selected) !== 'lowConfidence' || selected.row.年代依据 !== 'AI推断'">{{ selected.row.年代依据 || "未记录" }} · </template>
                {{ dateLabels[dateKind(selected)].name }}
              </dd>
            </template>
          </dl>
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
            <button v-if="currentPicture?.url || currentPicture?.thumb || currentPicture?.original" class="archive-link" type="button" @click="observing = true">辨纹 · 图像观察</button>
            <button class="archive-link" type="button" @click="openArchive">深究 · 器物档案 ↗</button>
            <button class="archive-link" type="button" @click="catalog.toggleCompare(selected.id)">
              {{ catalog.compare.includes(selected.id) ? "移出对照" : "加入对照" }} · {{ catalog.compare.length }}/2
            </button>
            <button v-if="compareReady" class="archive-link" type="button" @click="catalog.comparing = true">打开双器对照 ↗</button>
          </div>
          <p v-if="catalog.compare.length === 2 && !compareReady" class="object-status">公共图像对照需两件均有已核验展图。</p>
          <details class="research-evidence">
            <summary>互鉴证据<span v-if="researchCase"> · {{ researchCase.type }}</span></summary>
            <template v-if="researchCase">
              <p>{{ researchCase.zh }}</p>
              <a :href="researchCase.source_url" target="_blank" rel="noopener noreferrer">馆藏来源 ↗</a>
            </template>
            <p v-else>项目案例库暂无此器物的互鉴证据。纹样共现可用于探索性比较。</p>
            <RouterLink :to="{ name: 'exchange' }">浏览互鉴研究 ↗</RouterLink>
          </details>
        </section>
      </section>
    </div>
    <ObserveDialog v-if="observing && selected && currentPicture" :key="selected.id" :artifact="selected"
      :picture="currentPicture" @close="observing = false"/>
    <footer class="explore-foot">
      <DateRange :range="dateRange" @apply="dateRange = $event"/>
      <span>跨维条件同时满足 · 一器一片</span>
    </footer>
  </main>
</template>

<style scoped src="./explore.css"></style>
