export const overviewGroups = ["丝织", "其他纤维", "陶瓷", "金属", "玻璃玉石等", "纸墨", "其他"];
const rules = [
  /^(丝绸|丝|丝线|绒丝|绢|绸)$/,
  /棉|麻|毛|纤维|尼龙|氨纶|腈纶|人造丝|织物|^线$|毡|帆布|合成织物/,
  /陶|瓷|釉|炻/,
  /金|银|铜|铁|钴|钢|铝/,
  /玻璃|玉|石岩|滑石|琥珀|大理石|寿山石|玛瑙|石灰岩/,
  /纸|墨|铅笔|水彩/,
];

// Only translate explicit material terms. Pagination notes and object types are not materials.
const rawTerms: [RegExp, string][] = [
  [/\bsilk\b/i, "丝绸"], [/\bflax\b/i, "亚麻"], [/\bwool\b/i, "羊毛"],
  [/\bcotton\b/i, "棉"], [/\blinen\b/i, "亚麻"], [/\bfelt\b/i, "毡"],
  [/\bcanvas\b/i, "帆布"], [/\bporcelain\b/i, "瓷"], [/\bceramic\b/i, "陶瓷"],
  [/\b(earthenware|terracotta|pottery)\b/i, "陶"], [/\bbronze\b/i, "青铜"],
  [/\bsilver\b/i, "银"], [/^iron$/i, "铁"], [/\bmarble\b/i, "大理石"],
  [/^agate$/i, "玛瑙"], [/shoushan soapstone/i, "寿山石"], [/\bpaper\b/i, "纸"],
  [/\bwood\b(?! \(\?)|^woodwork$/i, "木"], [/^chinese elm$/i, "榆木"],
  [/\bebony\b/i, "乌木"], [/^plaster$/i, "石膏"], [/^polypropylene$/i, "聚丙烯"],
  [/^polyurethane$/i, "聚氨酯"], [/^antlers of deer$/i, "鹿角"], [/^cloisonné enamel$/i, "掐丝珐琅"],
  [/^snake-skin$/i, "蛇皮"], [/^pony skin$/i, "马皮"], [/^horsehair$/i, "马毛"],
  [/^gourd$/i, "葫芦"], [/^straw$/i, "秸秆"], [/^carbon fibre$/i, "碳纤维"],
  [/^cellulose fibers$/i, "纤维素纤维"], [/^synthetic fibre$/i, "合成纤维"],
  [/^synthetic fabric$/i, "合成织物"], [/^leather\b/i, "皮革"],
];
type Row = { 材质: string[], 未映射词?: Record<string, string[]>, 分类?: string[] };
export function overviewMaterial(row: Row) {
  let tags = (row.材质 ?? []).map(v => v.trim()).filter(v => v && !/^(未知|未标明|未记录|——)$/.test(v));
  let source = "材质";
  if (!tags.length) {
    source = "材质原词";
    const terms = row.未映射词?.材质 ?? [];
    tags = rawTerms.filter(([rule]) => terms.some(t => rule.test(t))).map(([, name]) => name);
  }
  if (!tags.length) {
    source = "分类";
    const categories = row.分类 ?? [];
    if (categories.some(t => /^(陶瓷|瓷器|陶器|炻器|陶片|人物与装饰陶瓷)$/.test(t))) tags = ["陶瓷"];
    else if (categories.includes("金属制品")) tags = ["金属"];
  }
  if (!tags.length) return null;
  tags = [...new Set(tags)].sort((a,b) => a.localeCompare(b, "zh"));
  const index = rules.findIndex(rule => tags.some(term => rule.test(term)));
  const label = tags.join("、") + (source === "材质" ? "" : "（据" + source + "）");
  return { group: index < 0 ? 6 : index, label, tags, source };
}

export function materialCounts(sets: string[][], combined = false) {
  const counts = new Map<string, number>();
  for (const tags of sets) {
    for (const name of combined ? [tags.join("、")] : tags)
      counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh"));
}
