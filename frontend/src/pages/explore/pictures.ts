import { getPictureCandidates, type PictureCandidate } from "../../api";
import { images } from "../../resources/images";
import type { Artifact } from "./records";

export type PictureState = "candidate" | "verified" | "ambiguous" | "missing" | "source-placeholder" | "failed" | "unknown";
export interface TilePicture {
  state: PictureState;
  url?: string;
  thumb?: string;
  preview?: string;
  original?: string;
  ratio?: number;
}

export const pictureLabels: Record<PictureState, string> = {
  candidate: "候选图 · 待核验", verified: "已核验图", ambiguous: "歧义候选",
  missing: "暂无图像", "source-placeholder": "原图为占位页", failed: "图像加载失败", unknown: "图像状态未取得",
};

// This JPEG is a source notice (“Œuvre recherchée”), confirmed in the source preview.
// Match the asset, keeping the candidate link and the original record untouched.
const sourceNotice = "/api/v1/picture-assets/1a1af2ebcf535181aed9828beb9e80e3b4ba88dbc2c1f92ac0e94f3f17aa41fc/";

function originalFor(preview?: string | null) {
  return preview?.replace(/\/preview$/, "/original");
}

export function atlasPicture(item: Artifact): TilePicture {
  const thumb = item.row.缩略图 ?? undefined, preview = item.row.预览图 ?? undefined;
  if (thumb?.startsWith(sourceNotice) || preview?.startsWith(sourceNotice)) return { state: "source-placeholder" };
  if (!thumb && !preview) return { state: "unknown" };
  return { thumb, preview, original: originalFor(preview), state: "candidate" };
}

export async function resolveUnassigned(items: Artifact[], state: Map<string, TilePicture>, signal: AbortSignal) {
  const missing = items.filter(item => state.get(item.id)?.state === "unknown");
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(6,missing.length) }, async () => {
    while (!signal.aborted && next < missing.length) {
      const item = missing[next++];
      try {
        const rows = await getPictureCandidates(item.id,signal);
        const found = rows.find(row => String(row.status) === "verified");
        const picture: TilePicture = found
          ? { state: "verified", thumb: found.thumb, preview: found.preview, original: originalFor(found.preview) }
          : { state: rows.some(row => row.status === "ambiguous") ? "ambiguous" : "missing" };
        state.set(item.id,picture);
      } catch { /* A request failure stays unknown. */ }
    }
  }));
}

export function pictureLibrary(signal: AbortSignal) {
  const urls = new Map<string, Promise<{ url: string; ratio: number }>>();
  const held = new Set<string>();
  signal.addEventListener("abort", () => {
    for (const url of held) URL.revokeObjectURL(url);
    held.clear();
  }, { once: true });

  function load(path: string) {
    let task = urls.get(path);
    if (!task) {
      task = (async () => {
        const blob = await images.load(path, signal);
        signal.throwIfAborted();
        const bitmap = await createImageBitmap(blob);
        const ratio = bitmap.width / bitmap.height;
        bitmap.close();
        signal.throwIfAborted();
        const url = URL.createObjectURL(blob);
        held.add(url);
        return { url, ratio };
      })();
      urls.set(path, task);
    }
    return task;
  }

  return async function forArtifact(item: Artifact): Promise<TilePicture> {
    let thumb = item.row.缩略图, preview = item.row.预览图;
    let state: PictureState = "candidate";
    if (!thumb && !preview) {
      let list: (Omit<PictureCandidate, "status"> & { status: string })[];
      try {
        list = await getPictureCandidates(item.id, signal);
      } catch {
        signal.throwIfAborted();
        return { state: "unknown" };
      }
      const verified = list.find(p => p.status === "verified");
      if (!verified) return { state: list.some(p => p.status === "ambiguous") ? "ambiguous" : "missing" };
      state = "verified";
      ({ thumb, preview } = verified);
    }
    if (thumb?.startsWith(sourceNotice) || preview?.startsWith(sourceNotice)) return { state: "source-placeholder" };
    for (const path of new Set([thumb, preview, originalFor(preview)])) {
      if (!path) continue;
      try {
        return { state, ...(await load(path)), preview: preview ?? undefined, original: originalFor(preview) };
      } catch {
        signal.throwIfAborted();
      }
    }
    return { state: "failed" };
  };
}
