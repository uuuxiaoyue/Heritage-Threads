import {overviewMaterial} from "./material.ts";

import {groups} from "./orbit.js";
export {groups};
export const museums = ["the V&A","卢浮宫博物馆","北京故宫博物院（故宫专题）","大都会艺术博物馆","京都国立博物馆","台北故宫博物馆","澳大利亚国家博物馆","正仓院"];

export function overviewRows(rows, data) {
  const seen = new Set();
  return rows.map(r => {
    const id = String(r.Main_ID);
    const museum = museums.indexOf(r.博物馆);
    if (museum < 0 || seen.has(id)) throw Error("请核对馆名及馆藏编号 " + id);
    seen.add(id);
    const details = data.details?.[id];
    const group = data.material_groups[id];
    if (group === undefined || (group !== null && !groups.includes(group))) {
      throw Error("请更新总览材质映射，缺少有效分组 " + id);
    }
    const [lo,hi,tags,source] = details ?? [r.起始年,r.终止年,overviewMaterial(r)?.tags ?? [],""];
    const name = data.display_names[id];
    const material = group ? (tags.length ? tags.join("、") : group) : "";
    return {...r, museum, 名称: name || r.名称, 补名: Boolean(name), 起始年:lo, 终止年:hi,
      group: groups.indexOf(group), tags, materialLabel: material +
        (source && source !== "材质" ? "（据" + source + "）" : "")};
  });
}
