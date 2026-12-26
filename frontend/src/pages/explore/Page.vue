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
  emptyCriteria, evidenceOptions, findArtifacts, hasConditions, indexCounts, matches, predicateKey, predicateName,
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
import { overviewData } from "../overview/data";
import SpatialOverview from "./SpatialOverview.vue";
import caseSource from "../../../../data/research/cases.json?raw";

interface ResearchCase { main_id: string; type: string; zh: string; source_url: string }
const casesById = new Map((JSON.parse(caseSource) as ResearchCase[]).map(item => [item.main_id,item]));

const iconFiles = import.meta.glob("../../assets/icons/explore-index/*.svg", { eager: true, query: "?raw", import: "default" }) as Record<string, string>;
const icons = Object.fromEntries(Object.entries(iconFiles).map(([path, svg]) => [path.split("/").pop()!.slice(0, -4), svg]));
const materialGroups = [
  ["纤维与织物", "fiber-textile"], ["陶瓷", "ceramic"], ["丝织", "silk"], ["纸墨", "paper-ink"],
  ["金属", "metal"], ["玉石玻璃", "jade-stone-glass"], ["木竹漆器", "wood-bamboo-lacquer"], ["其他", "other-material"],
] as const;
// The names below share icon artwork only.
const categoryIconTerms = {
  textile: ["织物", "纺织品装饰", "挂毯", "刺绣"],
  ceramic: ["陶瓷", "瓷器", "陶器", "炻器", "陶片", "人物与装饰陶瓷"],
  clothing: ["服装", "女装", "服饰", "鞋履", "冠帽"],
  figure: ["人物像", "雕塑", "玩偶与玩具"],
  jewelry: ["首饰", "配饰", "佩饰", "珠饰", "发簪"],
  artwork: ["绘画", "版画", "海报"],
  furniture: ["家具"],
  vessel: ["花瓶", "瓶", "罐", "器皿", "碗", "茶碗", "碟", "杯", "果篮", "浇注器", "礼仪器物", "日用器物"],
  other: ["残片", "植物装饰", "金属制品"],
};
const categoryIcons = new Map(Object.entries(categoryIconTerms).flatMap(([icon, terms]) =>
  terms.map(term => [term, icons["category-" + icon]] as const)));
const dateIcons = { interval: "interval", approximate: "approximate", review: "review", lowConfidence: "ai-low-confidence", unknown: "unknown" };
const number = (value: number) => value.toLocaleString("zh-CN");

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
function passes(r: Artifact, pending = false, omit?: Dimension) {
  const motif = pending ? draft.value : applied.value;
  const sets = pending ? attrDrafts.value : attrApplied.value;
  return (omit === "motif" || !motif || matches(r, motif))
    && attributeDimensions.every(d => d === omit || !sets[d] || matchesAttributes(r, d, sets[d]!))
    && (pending || omit === "time" || intersects(years(r), dateRange.value));
}
const visible = computed(() => filtersActive.value ? base.value.filter(r => passes(r)) : base.value);
const visibleIds = computed(() => new Set(visible.value.map(r => r.id)));
const visibleKey = computed(() => visible.value.map(r => r.id).join(","));
const emphasis = computed(() => new Set(highlighted.value ? visible.value.filter(r => passes(r, true)).map(r => r.id) : []));
const facetItems = computed(() => filtersActive.value ? base.value.filter(r => passes(r, false, dimension.value)) : base.value);
const facetIds = computed(() => new Set(facetItems.value.map(r => r.id)));
const counts = computed(() => indexCounts(facetItems.value, draft.value.evidence, applied.value?.evidence));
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
const selectedName = computed(() => selected.value ? objectName(selected.value, catalog.index.get(selected.value.id)?.name) : "");
const selectedYears = computed(() => selectedTile.value ? years(selectedTile.value.artifact) : null);
const attrVocabulary = computed(() => attrView.value ? [...attributeCounts(records.value, attrView.value).keys()].sort((a,b) => a.localeCompare(b, "zh")) : []);
const currentAttrCounts = computed(() => attrView.value ? attributeCounts(facetItems.value, attrView.value) : new Map<string, number>());
const indexQueries = ref({ material: "", category: "" });
const expandedMaterial = ref("");
const collapsedSearchGroups = ref<string[]>([]);
const expandedMaterialTerms = ref<string[]>([]);
const showZero = ref(false);
const showMoreCategories = ref(false);
const dateReset = ref(0);
const dateDirty = ref(false);
const indexQuery = computed(() => attrView.value ? indexQueries.value[attrView.value].normalize("NFKC").trim().toLowerCase() : "");
watch(dimension, () => { showZero.value = false; });
watch(indexQuery, () => { collapsedSearchGroups.value = []; });
function materialOpen(name: string) {
  return indexQuery.value ? !collapsedSearchGroups.value.includes(name) : expandedMaterial.value === name;
}
function toggleMaterialGroup(name: string) {
  if (indexQuery.value) {
    collapsedSearchGroups.value = materialOpen(name)
      ? [...collapsedSearchGroups.value, name]
      : collapsedSearchGroups.value.filter(group => group !== name);
  } else {
    expandedMaterial.value = materialOpen(name) ? "" : name;
  }
}
function selectedTerm(term: string) {
  const d = attrView.value;
  return d && (attrDrafts.value[d].terms.includes(term) || attrApplied.value[d]?.terms.includes(term));
}
function sortedIndexTerms(terms: readonly string[]) {
  return terms.filter(term => selectedTerm(term) || (
    (!indexQuery.value || term.normalize("NFKC").toLowerCase().includes(indexQuery.value)) &&
    (showZero.value || indexQuery.value || currentAttrCounts.value.get(term))
  )).sort((a, b) => (currentAttrCounts.value.get(b) ?? 0) - (currentAttrCounts.value.get(a) ?? 0) || a.localeCompare(b, "zh"));
}
const categoryTerms = computed(() => sortedIndexTerms(attrVocabulary.value));
const shownCategories = computed(() => categoryTerms.value.filter((term, index) =>
  showMoreCategories.value || showZero.value || indexQuery.value || index < 8 || selectedTerm(term)));
const materialIndex = computed(() => {
  const vocabulary = new Map<string, Set<string>>();
  const counts = new Map<string, number>();
  for (const item of records.value) {
    if (!item.row.材质.length) continue;
    const group = overviewData.material_groups?.[item.id] ?? "";
    if (!vocabulary.has(group)) vocabulary.set(group, new Set());
    for (const term of item.row.材质) vocabulary.get(group)!.add(term);
    if (facetIds.value.has(item.id)) counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  const sections = vocabulary.has("") ? [...materialGroups, ["未分组词项", ""] as const] : materialGroups;
  return sections.map(([name, icon]) => ({
    name, icon, count: counts.get(icon ? name : "") ?? 0,
    terms: sortedIndexTerms([...(vocabulary.get(icon ? name : "") ?? [])]),
  })).filter(g => !indexQuery.value || g.terms.length);
});
function motifTerms(family: typeof families[number]) {
  return family.terms.filter(term => showZero.value || counts.value.terms.get(term) ||
    chosen({ kind: "term", value: term }) || applied.value?.predicates.some(p => p.kind === "term" && p.value === term));
}
function shownMaterialTerms(group: { name: string; terms: string[] }) {
  return group.terms.filter((term, index) => index < 6 || indexQuery.value || showZero.value ||
    expandedMaterialTerms.value.includes(group.name) || selectedTerm(term));
}
function toggleMaterialTerms(name: string) {
  expandedMaterialTerms.value = expandedMaterialTerms.value.includes(name)
    ? expandedMaterialTerms.value.filter(group => group !== name)
    : [...expandedMaterialTerms.value, name];
}
const hasZero = computed(() => dimension.value === "motif"
  ? families.some(f => f.terms.some(t => !counts.value.terms.get(t)))
  : !!attrView.value && attrVocabulary.value.some(t => !currentAttrCounts.value.get(t)));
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
  for (const r of facetItems.value) mapped[dateKind(r)]++;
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
const conditionRows = computed(() => [
  { id: "applied", show: filtersActive.value, label: "已应用", motif: applied.value, attrs: attrApplied.value, date: dateRange.value },
  { id: "highlight", show: highlighted.value, label: "高亮 " + number(emphasis.value.size) + " 件", motif: draft.value, attrs: attrDrafts.value, date: null },
].filter(row => row.show));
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
function removeMotifCondition(row: string, kind: "predicate" | "evidence", key: string) {
  const pending = row === "highlight";
  const current = pending ? draft.value : applied.value;
  if (!current) return;
  const next = {
    ...current,
    predicates: kind === "predicate" ? current.predicates.filter(p => predicateKey(p) !== key) : current.predicates,
    evidence: kind === "evidence" ? current.evidence.filter(e => e !== key) : current.evidence,
  };
  if (pending) draft.value = next;
  else applied.value = hasConditions(next) ? next : null;
}
function removeAttributeCondition(row: string, d: AttributeDimension, term: string) {
  const pending = row === "highlight";
  const current = pending ? attrDrafts.value[d] : attrApplied.value[d];
  if (!current) return;
  const terms = current.terms.filter(t => t !== term);
  if (pending) attrDrafts.value[d] = { ...current, terms };
  else if (terms.length) attrApplied.value[d] = { ...current, terms };
  else delete attrApplied.value[d];
}
function clearDimension() {
  const d = attrView.value;
  if (d) {
    delete attrApplied.value[d];
    attrDrafts.value[d] = emptyAttributes();
  } else if (dimension.value === "motif") {
    applied.value = null;
    draft.value = emptyCriteria();
  }
}
function clearAll() {
  restoreFilters();
  draft.value = emptyCriteria();
  attrDrafts.value = { material: emptyAttributes(), category: emptyAttributes() };
}
function restoreFilters() {
  applied.value = null;
  attrApplied.value = {};
  dateRange.value = null;
  dateReset.value++;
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
  if (now?.width && (!old?.width || (now.width !== old.width || now.height !== old.height) && !zoomed.value)) {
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
        <div v-if="route.query.scope != null || route.query.dev === '1'" class="data-scope" role="group" aria-label="开发数据范围">
          <button type="button" :aria-pressed="full" @click="changeRange('all')">全量馆藏</button>
          <button type="button" :aria-pressed="!full" @click="changeRange('sample')">开发样本</button>
        </div>
        <span v-if="records.length">{{ number(records.length) }} 件</span>
      </div>
      <form class="sample-search" role="search" @submit.prevent="submitSearch"
        @focusout="e => { if (!(e.currentTarget as HTMLElement | null)?.contains(e.relatedTarget as Node | null)) searchOpen = false; }">
        <label for="sample-query" class="sr-only">{{ full ? "搜索全量馆藏" : "搜索开发样本" }}</label>
        <div class="search-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></svg><input id="sample-query" v-model="query" type="search" autocomplete="off" placeholder="搜索名称 / 馆藏编号"
          @focus="searchOpen = true" @input="searchOpen = true; blocked = undefined"></div>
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
          <label v-if="attrView" class="search-field index-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></svg><input v-model="indexQueries[attrView]" type="search" :aria-label="'查找' + attributeNames[attrView]" :placeholder="'查找' + attributeNames[attrView]"></label>
          <p v-if="filtersActive" class="index-note">索引件数暂不计入本维{{ dimension === 'time' ? '年代范围' : '词项选择' }}。</p>
          <p v-else-if="attrView === 'material'" class="index-note">词项件数按当前集合统计，可跨组出现。</p>
        </div>
        <div class="index-scroll" :key="dimension">
          <div v-if="dimension === 'motif'" class="index-groups">
            <div v-for="family in families" :key="family.key" class="index-group" :style="{ '--family': family.color }">
              <div class="family-row">
                <button type="button" class="family-button" :aria-pressed="chosen({ kind: 'family', value: family.key })"
                  @click="toggle({ kind: 'family', value: family.key })">
                  <span class="index-icon" aria-hidden="true" v-html="icons[family.key]"></span>
                  <span>{{ family.name }}</span><small>{{ number(counts.groups.get(family.key) ?? 0) }}</small>
                </button>
                <button type="button" class="family-open" :aria-label="(inspectedFamily === family.key ? '收起 ' : '展开 ') + family.name + ' 纹样词'"
                  :aria-expanded="inspectedFamily === family.key" :aria-controls="'terms-' + family.key"
                  @click="inspectedFamily = inspectedFamily === family.key ? '' : family.key">
                  <span class="chevron" aria-hidden="true"></span>
                </button>
              </div>
              <div class="family-bar" aria-hidden="true"><i :style="{ width: (100 * (counts.groups.get(family.key) ?? 0) / Math.max(1, ...counts.groups.values())) + '%' }"></i></div>
              <ul v-show="inspectedFamily === family.key" :id="'terms-' + family.key" class="term-list">
                <li v-for="term in motifTerms(family)" :key="term">
                  <button type="button" :aria-pressed="chosen({ kind: 'term', value: term })" @click="toggle({ kind: 'term', value: term })">
                    <i aria-hidden="true"></i><span>{{ term }}</span><small>{{ number(counts.terms.get(term) ?? 0) }}</small>
                  </button>
                </li>
                <li v-if="!motifTerms(family).length" class="index-empty">暂无匹配词项</li>
              </ul>
            </div>
          </div>
          <template v-else-if="attrView && activeAttrDraft">
            <template v-if="attrView === 'material'">
              <div v-for="group in materialIndex" :key="group.name" class="index-group material-group">
                <button type="button" class="family-button material-heading" :aria-expanded="materialOpen(group.name)"
                  @click="toggleMaterialGroup(group.name)">
                  <span class="index-icon" aria-hidden="true" v-html="icons[group.icon]"></span>
                  <span>{{ group.name }}</span><small>{{ number(group.count) }}</small><span class="chevron" aria-hidden="true"></span>
                </button>
                <div class="family-bar" aria-hidden="true"><i :style="{ width: (100 * group.count / Math.max(1, ...materialIndex.map(g => g.count))) + '%' }"></i></div>
                <ul v-if="materialOpen(group.name)" class="term-list attribute-list">
                  <li v-for="term in shownMaterialTerms(group)" :key="term"><button type="button" :aria-pressed="activeAttrDraft.terms.includes(term)" @click="toggleAttr('material', term)">
                    <i aria-hidden="true" :style="{ background: paletteByView.material.get(term) }"></i>
                    <span>{{ term }}</span><small>{{ number(currentAttrCounts.get(term) ?? 0) }}</small>
                  </button></li>
                  <li v-if="!indexQuery && !showZero && group.terms.length > 6">
                    <button class="material-more" type="button" :aria-expanded="expandedMaterialTerms.includes(group.name)" @click="toggleMaterialTerms(group.name)">
                      {{ expandedMaterialTerms.includes(group.name) ? '收起词项' : '显示更多词项' }}
                    </button>
                  </li>
                  <li v-if="!group.terms.length" class="index-empty">暂无匹配词项</li>
                </ul>
              </div>
              <p v-if="!materialIndex.length" class="index-empty">没有匹配的材质</p>
            </template>
            <template v-else>
              <ul class="attribute-list ranked-categories">
                <li v-for="term in shownCategories" :key="term"><button type="button" :aria-pressed="activeAttrDraft.terms.includes(term)" @click="toggleAttr('category', term)">
                  <span class="index-icon" aria-hidden="true" :style="{ color: paletteByView.category.get(term) }"
                    v-html="categoryIcons.get(term) ?? icons['category-other']"></span>
                  <span>{{ term }}</span><small>{{ number(currentAttrCounts.get(term) ?? 0) }}</small>
                </button></li>
              </ul>
              <button v-if="!indexQuery && !showZero && categoryTerms.length > 8" type="button" class="index-more" :aria-expanded="showMoreCategories" @click="showMoreCategories = !showMoreCategories">
                {{ showMoreCategories ? '收起分类' : '显示更多分类' }}
              </button>
              <p v-if="!shownCategories.length" class="index-empty">没有匹配的分类</p>
            </template>
          </template>
          <template v-else>
            <p class="dimension-hint">每 250 年划为一箱，按器物年代区间的中点归入一箱。</p>
            <ul class="attribute-list date-key">
              <li v-for="(marker, key) in dateLabels" :key="key">
                <span class="index-icon" :style="{ color: marker.color }" aria-hidden="true" v-html="icons[dateIcons[key]]"></span>
                <span>{{ marker.name }}</span><small>{{ number(dateCounts[key]) }}</small>
              </li>
            </ul>
          </template>
          <button v-if="hasZero && !indexQuery" type="button" class="index-more zero-toggle" :aria-pressed="showZero" @click="showZero = !showZero">
            {{ showZero ? '收起零结果词项' : '查看零结果词项' }}
          </button>
        </div>
        <div v-if="dimension === 'motif' || attrView" class="research-controls">
          <span class="field-label">匹配方式</span>
          <div class="match-segment" role="group" aria-label="匹配方式">
            <button v-for="mode in (['any', 'all'] as const)" :key="mode" type="button" :aria-pressed="(activeAttrDraft ?? draft).mode === mode"
              @click="attrView ? setAttrMode(attrView, mode) : draft = { ...draft, mode }">{{ mode === 'any' ? '任一匹配' : '全部匹配' }}</button>
          </div>
          <fieldset v-if="dimension === 'motif'"><legend>证据来源</legend>
            <label v-for="source in evidenceOptions" :key="source.key">
              <input type="checkbox" :checked="draft.evidence.includes(source.key)" @change="evidence(source.key)">{{ source.name }}
            </label>
          </fieldset>
          <div class="research-actions">
            <button class="primary-action" type="button" :disabled="attrView ? !activeAttrDraft?.terms.length : !motifHighlighted"
              @click="attrView && activeAttrDraft ? attrApplied[attrView] = activeAttrDraft : apply()">应用筛选</button>
            <button class="quiet-action" type="button" :disabled="attrView ? !activeAttrDraft?.terms.length && !attrApplied[attrView] : !motifHighlighted && !applied"
              @click="clearDimension">清除本维</button>
          </div>
        </div>
        <div class="index-legend">
          <strong>图像状态</strong>
          <p class="color-key">{{ dimension === "motif" ? "纹片边缘按纹样家族着色。" : dimension === "time" ? "边缘色标表示年代状态，金线标示所选区间。" : "边缘色段对应规范词项。" }}</p>
          <ul class="picture-key" aria-label="图像状态图例">
            <li><i class="candidate-mark" aria-hidden="true"></i>候选图待核验</li>
            <li v-if="photoCounts.verified"><i class="candidate-mark verified-mark" aria-hidden="true"></i>已核验图</li>
            <li><i class="state-mark ambiguous" aria-hidden="true"></i>歧义候选</li>
            <li><i class="state-mark" aria-hidden="true"></i>图像不可用</li>
          </ul>
          <p v-if="records.length" class="photo-context">{{ photoSummary }}</p>
        </div>
      </aside>

      <section class="stage" aria-label="文明嵌合画布">
        <div class="stage-tools">
          <div class="stage-head">
            <div class="scope-switch" role="group" aria-label="研究集合">
              <button type="button" :disabled="!records.length" :aria-pressed="scope === 'matched'" @click="scope = 'matched'">
                {{ viewName.known }} <b>{{ number(matched.length) }}</b>
              </button>
              <button type="button" :disabled="!records.length" :aria-pressed="scope === 'unmatched'" @click="scope = 'unmatched'">
                {{ viewName.missing }} <b>{{ number(unmatched.length) }}</b>
              </button>
            </div>
            <span v-if="records.length" class="stage-caption" role="status">
              {{ number(visible.length) }} 件<span v-if="scope === 'matched' && dimension === 'motif'"> · {{ combinations }} 种纹样组合</span>
              <span v-else-if="scope === 'matched' && attrView"> · {{ scene.zones?.filter(z => z.level === "group").length ?? 0 }} 种{{ attributeNames[attrView] }}组合</span>
              <span v-else-if="scene.plot"> · {{ scene.plot.bins.filter(b => b.count).length }} 个有记录的时间箱</span>
            </span>
          </div>
          <div v-if="conditionRows.length || dateDirty" class="conditions" aria-label="研究条件">
            <div class="condition-rows">
              <div v-for="row in conditionRows" :key="row.id" :class="['condition-row', row.id]" role="group"
                :aria-label="row.id === 'applied' ? '已应用条件' : '当前高亮条件'">
                <span class="condition-label">{{ row.label }}</span>
                <div class="condition-chips">
                  <template v-if="row.motif">
                    <span v-if="row.motif.predicates.length > 1" class="condition-mode">纹样 · {{ row.motif.mode === 'all' ? '全部' : '任一' }}</span>
                    <button v-for="predicate in row.motif.predicates" :key="predicateKey(predicate)" class="condition-chip" type="button"
                      :aria-label="'撤销纹样 ' + predicateName(predicate)" @click="removeMotifCondition(row.id, 'predicate', predicateKey(predicate))">
                      <small>纹样</small> {{ predicateName(predicate) }} <span aria-hidden="true">×</span>
                    </button>
                    <button v-for="source in evidenceOptions.filter(e => row.motif?.evidence.includes(e.key))" :key="source.key" class="condition-chip" type="button"
                      :aria-label="'撤销证据 ' + source.name" @click="removeMotifCondition(row.id, 'evidence', source.key)">
                      <small>证据</small> {{ source.name }} <span aria-hidden="true">×</span>
                    </button>
                  </template>
                  <template v-for="d in attributeDimensions" :key="d">
                    <span v-if="(row.attrs[d]?.terms.length ?? 0) > 1" class="condition-mode">{{ attributeNames[d] }} · {{ row.attrs[d]?.mode === 'all' ? '全部' : '任一' }}</span>
                    <button v-for="term in row.attrs[d]?.terms" :key="term" class="condition-chip" type="button"
                      :aria-label="'撤销' + attributeNames[d] + ' ' + term" @click="removeAttributeCondition(row.id, d, term)">
                      <small>{{ attributeNames[d] }}</small> {{ term }} <span aria-hidden="true">×</span>
                    </button>
                  </template>
                  <button v-if="row.date" class="condition-chip" type="button" aria-label="撤销年代范围" @click="dateRange = null; dateReset++">
                    <small>年代</small> {{ formatYears(row.date) }} <span aria-hidden="true">×</span>
                  </button>
                </div>
              </div>
            </div>
            <button class="quiet-action clear-all" type="button" @click="clearAll">清除全部</button>
          </div>
        </div>
        <div class="stage-body">
        <div v-if="status" class="stage-status" role="status">{{ status }} <button v-if="failed" type="button" @click="load">重试</button></div>
        <div v-else-if="layoutBusy" class="stage-status" role="status">正在布置 {{ visible.length }} 件器物…</div>
        <div v-else-if="layoutError" class="stage-status" role="alert">布局计算未完成 <button type="button" @click="scheduleLayout">重试布局</button></div>
        <div v-else-if="!scene.tiles.length" class="stage-status" role="status">
          <span>当前集合 0 件</span><span v-if="filtersActive">没有同时符合已应用条件的器物</span>
          <button v-if="filtersActive" type="button" @click="clearAll">清除全部</button>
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
              <span v-if="zone.level === 'section'" class="zone-icon" aria-hidden="true" v-html="icons[zone.title === '单一分类' ? 'single-category' : 'composite-category']"></span>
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
          <header class="object-top">
            <span>{{ selected.row.博物馆 }}</span>
            <button type="button" aria-label="关闭器物信息" @click="closeDetail(true)">×</button>
          </header>
          <div v-if="currentPicture?.url || currentPicture?.thumb || currentPicture?.preview" class="object-image">
            <ResourceImage v-if="currentPicture.preview && !previewFailed" :key="selected.id" :src="currentPicture.preview"
              :alt="selectedName" eager @failed="previewFailed = true"/>
            <img v-else-if="currentPicture.url" :src="currentPicture.url" :alt="selectedName">
            <ResourceImage v-else-if="currentPicture.thumb" :src="currentPicture.thumb" :alt="selectedName" eager/>
          </div>
          <p class="object-status picture-status">
            <i :class="currentPicture?.state === 'verified' ? 'candidate-mark verified-mark' : currentPicture?.state === 'candidate' ? 'candidate-mark' : currentPicture?.state === 'ambiguous' ? 'state-mark ambiguous' : 'state-mark'" aria-hidden="true"></i>
            {{ pictureLabels[currentPicture?.state ?? "unknown"] }}
          </p>
          <h2>{{ selectedName }}</h2>
          <p class="object-date">{{ years(selected) ? formatYears(years(selected)!) : selected.row.年代原文 || '年代未知' }}
            <span v-if="dateKind(selected) !== 'interval'" :style="{ color: dateLabels[dateKind(selected)].color }">{{ dateLabels[dateKind(selected)].name }}</span>
          </p>
          <p v-if="!visibleIds.has(selected.id)" class="object-status outside-selection">
            {{ exclude(selected) ? '已被当前条件排除' : !available(selected, dimension) ? viewName.missing : '此器物在当前集合之外' }}
          </p>
          <dl class="dimension-detail">
            <template v-for="d in attributeDimensions" :key="d">
              <dt>{{ attributeNames[d] }}</dt>
              <dd :class="{ 'low-confidence': d === 'material' && isLowConfidence(selected, '材质') }">
                <template v-if="attributes(selected, d).length">
                  <span v-for="term in attributes(selected, d)" :key="term" class="detail-attribute">
                    <i :style="{ background: paletteByView[d].get(term) }" aria-hidden="true"></i>{{ term }}
                  </span>
                </template>
                <template v-else>未归类</template>
                <small v-if="d === 'material' && isLowConfidence(selected, '材质')">{{ lowConfidenceLabel }}</small>
              </dd>
            </template>
            <dt>纹样</dt>
            <dd v-if="selected.terms.length" class="object-tags">
              <button v-for="term in selected.terms" :key="term" type="button" :style="{ '--tag': byTerm.get(term)?.family.color ?? '#929a92' }"
                :aria-pressed="chosen({ kind: 'term', value: term })" :aria-label="'追踪纹样 ' + term"
                @click="toggle({ kind: 'term', value: term })">{{ term }}</button>
            </dd>
            <dd v-else>暂无纹样记录</dd>
          </dl>
          <div class="object-actions">
            <button v-if="currentPicture?.url || currentPicture?.thumb || currentPicture?.original" class="primary-action observe-action" type="button" @click="observing = true">观察细节</button>
            <button class="secondary-action" type="button" :aria-pressed="catalog.compare.includes(selected.id)" @click="catalog.toggleCompare(selected.id)">
              {{ catalog.compare.includes(selected.id) ? "移出对照" : "加入对照" }} · {{ catalog.compare.length }}/2
            </button>
            <button class="secondary-action" type="button" @click="openArchive">查看档案 ↗</button>
            <button v-if="compareReady" class="secondary-action" type="button" @click="catalog.comparing = true">打开双器对照 ↗</button>
          </div>
          <p v-if="catalog.compare.length === 2 && !compareReady" class="object-status">公共图像对照需两件均有已核验展图。</p>
          <details class="research-evidence">
            <summary>纹样与年代依据</summary>
            <ul v-if="selected.terms.length" class="evidence-list">
              <li v-for="term in selected.terms" :key="term"><b>{{ term }}</b><span>{{ selected.row.纹样证据字段[term]?.join(" / ") || "无证据字段" }}</span></li>
            </ul>
            <p>年代原文 · {{ selected.row.年代原文 || "未记录" }}</p>
            <p>年代依据 · {{ selected.row.年代依据 || "未记录" }}</p>
            <template v-for="key in (['材质', '分类'] as const)" :key="key">
              <p v-if="selected.row.未映射词[key]?.length">{{ key }}原项未映射 · {{ selected.row.未映射词[key].join("、") }}</p>
            </template>
          </details>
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
        </div>
      </section>
    </div>
    <ObserveDialog v-if="observing && selected && currentPicture" :key="selected.id" :artifact="selected"
      :picture="currentPicture" @close="observing = false"/>
    <footer class="explore-foot">
      <DateRange :range="dateRange" :reset="dateReset" @apply="dateRange = $event" @dirty="dateDirty = $event"/>
    </footer>
  </main>
</template>

<style scoped src="./explore.css"></style>
