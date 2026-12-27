export interface Item {
  main_id: string;
  source_id: string;
  source_object_id: string;
  museum_ref: string | null;
  name: string | null;
  material_raw: string | null;
  date_raw: string | null;
  category_raw: string | null;
  technique_raw: string | null;
  location_raw: string | null;
  caption: string | null;
  image_id: string | null;
  thumb: string | null;
}
export interface Detail extends Item {
  excel_row: number | null;
  raw: Record<string, string | number | null>;
  images: {
    image_id: string;
    source_url: string;
    credit_line: string;
    rights_status: string;
  }[];
}
export interface Catalog {
  items: Item[];
  total: number;
  data_version: string;
}
export interface CleanedRecord {
  Main_ID: number;
  博物馆: string;
  索引号: string;
  名称: string;
  分类: string[];
  材质: string[];
  技法: string[];
  纹样: string[];
  纹样证据字段: Record<string, string[]>;
  起始年: number | null;
  终止年: number | null;
  年代依据: string;
  年代原文: string;
  来源地: { 地点: string; 角色: string }[];
  来源地原文: string;
  作者: string;
  未映射词: Record<string, string[]>;
  AI补充?: Record<string, unknown>;
}
export interface PictureCandidate {
  filename: string;
  asset_id: string;
  status: "candidate" | "ambiguous" | "unmatched";
  evidence: string;
  thumb: string;
  preview: string;
}
export interface CollectionItem extends CleanedRecord {
  图片候选数: number;
  候选缩略图: string | null;
}
export interface CollectionPage { total: number; items: CollectionItem[]; offset: number; limit: number }
export type EvidenceGroup = "AAT" | "Metadata" | "描述" | "描述推断" | "视觉API";
export interface CollectionFacets { museums: string[]; motifs: string[]; evidenceSources: Record<EvidenceGroup, number> }
export interface CountStat { value: string; count: number }
export interface DateCoverage {
  withRange: number;
  unknown: number;
  startMin: number | null;
  startMax: number | null;
  endMin: number | null;
  endMax: number | null;
  basis: Record<string, number>;
}
export interface CollectionStats {
  total: number;
  museums: CountStat[];
  categories: CountStat[];
  materials: CountStat[];
  techniques: CountStat[];
  motifs: CountStat[];
  evidenceSources: CountStat[];
  dates: DateCoverage;
}
export const getCollection = (params: URLSearchParams, signal?: AbortSignal) =>
  get<CollectionPage>("collection?" + params.toString(), signal);
export const getCollectionFacets = (signal?: AbortSignal) => get<CollectionFacets>("collection/facets", signal);
export const getCollectionStats = (params: URLSearchParams, signal?: AbortSignal) =>
  get<CollectionStats>("collection/stats?" + params.toString(), signal);
export const getCleaned = (signal?: AbortSignal) => get<CleanedRecord[]>("cleaned", signal);
export const getPictureCandidates = (id: string, signal?: AbortSignal) =>
  get<PictureCandidate[]>("objects/" + encodeURIComponent(id) + "/candidates", signal);
const base = "/api/v1/";
export async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const r = await fetch(base + path, { signal });
  if (!r.ok)
    throw Error(
      r.status === 503
        ? "数据尚未就绪，请检查本地数据包"
        : r.status === 404
          ? "未找到这件器物"
          : "服务异常，请稍后重试",
    );
  return r.json();
}
export const imageUrl = (id: string, size: "thumb" | "preview" | "original") =>
  base + "images/" + encodeURIComponent(id) + "/" + size;
export function display(value: unknown) {
  return value == null || ["", "——"].includes(String(value).trim())
    ? "未记录"
    : String(value);
}
export const title = (r: Item) =>
  r.caption || (display(r.name) === "未记录" ? "器物 " + r.main_id : r.name);
