import { byTerm, families, type FamilyKey } from "./motifs";
import { objectName, type Artifact } from "./records";

export type Predicate = { kind: "term"; value: string } | { kind: "family"; value: FamilyKey };
export const evidenceOptions = [
  { key: "aat", name: "AAT", fields: ["AAT", "AAT中文"] },
  { key: "metadata", name: "Metadata", fields: ["Metadata", "Metadata中文"] },
  { key: "description", name: "描述", fields: ["英文描述", "中文描述"] },
  { key: "vision", name: "视觉API", fields: ["视觉API"] },
  { key: "descriptionInference", name: "描述推断", fields: ["描述推断"] },
] as const;
export type Evidence = typeof evidenceOptions[number]["key"];
export interface Criteria {
  predicates: readonly Predicate[];
  evidence: readonly Evidence[];
  mode: "any" | "all";
}

export const emptyCriteria = (): Criteria => ({ predicates: [], evidence: [], mode: "any" });
export const hasConditions = (c: Criteria) => !!(c.predicates.length || c.evidence.length);
export const predicateKey = (p: Predicate) => p.kind + ":" + p.value;
export const predicateName = (p: Predicate) => p.kind === "term" ? p.value : families.find(f => f.key === p.value)!.name;

export function qualifyingTerms(item: Artifact, evidence: Criteria["evidence"]) {
  if (!evidence.length) return item.terms;
  const fields = new Set<string>(evidenceOptions.filter(s => evidence.includes(s.key)).flatMap(s => [...s.fields]));
  return item.terms.filter(t => item.row.纹样证据字段[t]?.some(field => fields.has(field)));
}

export function matches(item: Artifact, condition: Criteria) {
  if (!hasConditions(condition)) return true;
  const terms = qualifyingTerms(item, condition.evidence);
  if (!condition.predicates.length) return terms.length > 0;
  const accept = (p: Predicate) => p.kind === "term" ? terms.includes(p.value)
    : terms.some(t => byTerm.get(t)?.family.key === p.value);
  return condition.mode === "all" ? condition.predicates.every(accept) : condition.predicates.some(accept);
}

export function indexCounts(items: readonly Artifact[], evidence: Criteria["evidence"], appliedEvidence: Criteria["evidence"] = []) {
  const terms = new Map<string, number>(), groups = new Map<FamilyKey, number>();
  for (const item of items) {
    const appliedTerms = qualifyingTerms(item, appliedEvidence);
    const qualified = evidence.length ? qualifyingTerms(item, evidence).filter(term => appliedTerms.includes(term)) : appliedTerms;
    for (const term of qualified) terms.set(term, (terms.get(term) ?? 0) + 1);
    for (const f of families) {
      if (qualified.some(term => f.terms.some(t => t === term))) groups.set(f.key, (groups.get(f.key) ?? 0) + 1);
    }
  }
  return { terms, groups };
}

function normalize(text: string) {
  return text.normalize("NFKC").trim().toLowerCase();
}

export function findArtifacts(items: readonly Artifact[], query: string) {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const exact = tokens.join(" ");
  return items.filter(r => {
    const haystack = normalize([r.id, objectName(r), r.row.索引号, r.row.博物馆, ...r.row.材质, ...r.row.分类].join(" "));
    return tokens.every(t => haystack.includes(t));
  }).sort((a, b) => Number(b.id === exact) - Number(a.id === exact) || a.id.localeCompare(b.id, "en"));
}

export function criteriaText(c: Criteria) {
  const names = c.predicates.map(predicateName).join(c.mode === "all" ? " ∩ " : " ∪ ");
  const evidence = evidenceOptions.filter(e => c.evidence.includes(e.key)).map(e => e.name).join(" / ");
  return [names, evidence && "证据 " + evidence].filter(Boolean).join(" · ");
}
