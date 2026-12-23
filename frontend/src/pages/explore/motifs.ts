// docs/数据清洗说明.md defines the released vocabulary.
export const families = [
  { key: "plant", name: "植物", color: "#8fb59e", terms: ["花卉", "叶纹", "植物", "莲纹", "缠枝纹", "牡丹纹", "卷草纹", "折枝纹", "葡萄纹"] },
  { key: "animal", name: "动物", color: "#c89077", terms: ["动物纹", "马纹", "鸟纹", "龙纹", "鱼纹", "凤纹", "狮纹", "虎纹"] },
  { key: "geometry", name: "几何 / 结构", color: "#a3a9d0", terms: ["开光", "条纹", "圆纹", "几何纹", "弦纹", "菱形纹"] },
  { key: "nature", name: "天象 / 自然", color: "#85b7bf", terms: ["云纹", "波浪纹"] },
  { key: "figure", name: "人物", color: "#cf9cbd", terms: ["人物纹"] },
] as const;
export type Family = typeof families[number];
export type FamilyKey = Family["key"];

export const byTerm = new Map<string, { family: Family; shade: number }>(
  families.flatMap(family => family.terms.map((term, i) => [term, { family, shade: (i % 3) * 14 }])),
);
