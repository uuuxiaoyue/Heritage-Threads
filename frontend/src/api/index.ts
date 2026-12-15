export interface Item {
  main_id: string;
  source_id: string;
  source_object_id: string;
  museum_ref: string | null;
  name: string | null;
  material_raw: string | null;
  caption: string | null;
  image_id: string | null;
  thumb: string | null;
}
export interface Detail extends Item {
  excel_row: number;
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
