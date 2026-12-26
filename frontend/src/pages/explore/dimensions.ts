import type { Artifact, InferredField } from "./records";

export const views = [
  { key: "motif", name: "观纹", known: "纹样候选", missing: "未命中" },
  { key: "material", name: "观材", known: "有规范材质", missing: "材质未归类" },
  { key: "time", name: "观时", known: "有年代区间", missing: "年代未知" },
  { key: "category", name: "观类", known: "有规范分类", missing: "分类未归类" },
] as const;

export type Dimension = typeof views[number]["key"];
export type AttributeDimension = "material" | "category";

export function attributes(r: Artifact, dim: AttributeDimension) {
  const values = dim === "material" ? r.row.材质 : r.row.分类;
  return [...new Set(values)].sort((a, b) => a.localeCompare(b, "zh"));
}

export interface AttributeCriteria { terms: readonly string[]; mode: "any" | "all" }
export const emptyAttributes = (): AttributeCriteria => ({ terms: [], mode: "any" });
export function matchesAttributes(r: Artifact, dim: AttributeDimension, criteria: AttributeCriteria) {
  if (!criteria.terms.length) return true;
  const values = attributes(r, dim);
  return criteria.mode === "all" ? criteria.terms.every(t => values.includes(t)) : criteria.terms.some(t => values.includes(t));
}
export function attributeCounts(items: readonly Artifact[], dim: AttributeDimension) {
  const counts = new Map<string, number>();
  for (const item of items) for (const term of attributes(item, dim)) counts.set(term, (counts.get(term) ?? 0) + 1);
  return counts;
}

export interface Years { start: number; end: number }
export function years(r: Artifact): Years | null {
  const start = r.row.起始年, end = r.row.终止年;
  return start != null && end != null && Number.isInteger(start) && Number.isInteger(end) && start <= end ? { start, end } : null;
}
export const midpoint = ({ start, end }: Years) => (start + end) / 2;
export function intersects(interval: Years | null, range: Years | null) {
  return !range || !!interval && interval.start <= range.end && range.start <= interval.end;
}

export function formatYear(year: number, full = true) {
  if (year <= 0) return (full ? "公元前" : "前") + (1 - year) + (full ? "年" : "");
  return full ? "公元" + year + "年" : String(year);
}
export function formatYears(interval: Years) {
  return interval.start === interval.end ? formatYear(interval.start) : formatYear(interval.start) + " 至 " + formatYear(interval.end);
}
export function parseYear(text: string) {
  const value = text.normalize("NFKC").trim().replace(/\s+/g, "").replace(/年$/, "");
  const before = /^(?:公元前|前)([1-9]\d*)$/.exec(value);
  const after = /^(?:公元)?([1-9]\d*)$/.exec(value);
  // Bare signed input is astronomical, formatted consistently after apply.
  const year = before ? 1 - Number(before[1]) : after ? Number(after[1]) : /^-?\d+$/.test(value) ? Number(value) : NaN;
  return Number.isSafeInteger(year) ? year : null;
}

// The release notes flag two suspect spreadsheet intervals in cleaned-v1.
const review = new Set(["4132", "3928"]);
const patchApprox = new Set(["1012", "1383", "1384", "1402", "596", "648"]);
export const lowConfidenceLabel = "AI 推断 · 低置信 · 待复核";
export function isLowConfidence(r: Artifact, field: InferredField) {
  return r.row.AI补充?.AI推断_20261225?.[field]?.confidence === "低";
}
export const dateLabels = {
  interval: { name: "单年或区间", color: "#a5b1c5" },
  approximate: { name: "近似区间", color: "#d0ae75" },
  review: { name: "待复核", color: "#c88875" },
  lowConfidence: { name: lowConfidenceLabel, color: "#d6a2ca" },
  unknown: { name: "未知或无效", color: "#919a91" },
} as const;
export function dateKind(r: Artifact): keyof typeof dateLabels {
  if (!years(r)) return "unknown";
  if (isLowConfidence(r, "年代")) return "lowConfidence";
  if (review.has(r.id) || /待核|待复核/.test(r.row.年代依据)) return "review";
  if (patchApprox.has(r.id) || /近似|世纪/.test(r.row.年代依据)) return "approximate";
  return "interval";
}
export function available(r: Artifact, dim: Dimension) {
  if (dim === "motif") return r.terms.length > 0;
  if (dim === "time") return years(r) !== null;
  return attributes(r, dim).length > 0;
}
