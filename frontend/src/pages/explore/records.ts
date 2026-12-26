import type { AtlasRecord } from "../../data/useAtlas";
import { byTerm, families, type FamilyKey } from "./motifs";

export type InferredField = "年代" | "材质";
export type SampleRow = Omit<AtlasRecord, "Main_ID"> & {
  Main_ID: string | number;
  AI补充?: { AI推断_20261225?: Partial<Record<InferredField, { confidence?: string }>> };
};
export interface Artifact {
  id: string;
  row: SampleRow;
  terms: string[];
  families: FamilyKey[];
  unmapped: string[];
  combination: string;
}

export function adaptSamples(rows: readonly SampleRow[]): Artifact[] {
  const ids = new Set<string>();
  return rows.map(row => {
    const id = String(row.Main_ID ?? "").trim();
    if (!id || ids.has(id)) throw Error(id ? `样本中有重复 Main_ID · ${id}` : "样本缺少 Main_ID");
    ids.add(id);
    const terms = [...new Set(row.纹样)].sort((a, b) => a.localeCompare(b, "zh"));
    const memberships = new Set(terms.flatMap(term => {
      const match = byTerm.get(term);
      return match ? [match.family.key] : [];
    }));
    return {
      id, row, terms, families: families.map(f => f.key).filter(key => memberships.has(key)),
      unmapped: terms.filter(term => !byTerm.has(term)), combination: JSON.stringify(terms),
    };
  });
}

export function summarize(items: readonly Artifact[]) {
  const terms = new Map<string, number>(), groups = new Map<FamilyKey, number>();
  const combinations = new Map<string, number>();
  for (const item of items) {
    for (const term of item.terms) terms.set(term, (terms.get(term) ?? 0) + 1);
    for (const group of item.families) groups.set(group, (groups.get(group) ?? 0) + 1);
    combinations.set(item.combination, (combinations.get(item.combination) ?? 0) + 1);
  }
  return { terms, groups, combinations };
}

export function objectName(item: Artifact, catalogName?: string | null) {
  return [item.row.名称, catalogName].map(name => name?.trim()).find(name =>
    name && !/^(未知|名称未知|未命名|未命名藏品|未记录|[-—]+)$/.test(name)) ?? "未命名藏品";
}
