// Change this value to "sample" for data/sample/data.json or "all" for all cleaned records.
// A URL override is also supported: ?view=explore&source=sample
const EXHIBITION_SOURCE = "sample";
const selectedSource = new URLSearchParams(location.search).get("source") || EXHIBITION_SOURCE;
const motifNames = ["花叶", "禽鸟", "龙纹", "山水", "人物", "几何", "走兽", "其他 / 未知"];
const motifPatterns = [/花|叶|莲|牡丹|梅|菊|植物|藤|草/, /鸟|凤|禽|鹤|蝶|虫/, /龙|螭/, /山|水|景|云/, /人|佛|神|仕女/, /几何|弦|方|圆|菱|纹带|回纹/, /兽|虎|鹿|马|鱼|狮/];
const materialNames = ["陶瓷", "丝织", "金属", "玉石", "绘画版画", "漆木", "牙雕", "其他 / 未知"];
const materialPatterns = [/陶|瓷|釉/, /丝|绢|织|绸|锦|棉|布/, /金|银|铜|铁|钢|锡/, /玉|石|琥珀|玻璃|珠/, /纸|画|墨|版/, /漆|木|竹/, /牙|骨|贝/];
function classify(values, patterns) {
  return [...new Set((values || []).map(v => {
    const i = patterns.findIndex(p => p.test(v));
    return i < 0 ? 7 : i;
  }))];
}
function adaptRecord(r) {
  const tags = classify(r.纹样, motifPatterns);
  const material = classify(r.材质, materialPatterns)[0] ?? 7;
  const places = (r.来源地 || []).filter(p => p.角色 === "制作").map(p => p.地点);
  const lo = r.起始年 ?? r.终止年 ?? null, hi = r.终止年 ?? r.起始年 ?? null;
  return { id: r.Main_ID, o: r.索引号 || String(r.Main_ID), n: r.名称 || "未知",
    t: tags.length ? tags : [7], p: places.join("、") || "制作地未知",
    g: places.join("、") || "未知", lo, hi, date: r.年代原文 || "年代未知",
    img: r.预览图 || "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 160"><rect width="200" height="160" fill="#17232b"/><text x="100" y="85" text-anchor="middle" fill="#b9aa90" font-size="16">暂无配图</text></svg>'),
    thumb: r.缩略图 || "", hasImage: !!r.预览图, material,
    craft: (r.技法 || []).join("、") || "未知", core: -1, record: r };
}
async function loadExhibitionRecords(legacy) {
  if (selectedSource === "curated") return legacy;
  const source = selectedSource === "sample" ? "sample" : "all";
  const response = await fetch("/api/v1/collection/atlas?source=" + source);
  if (!response.ok) throw Error("馆藏数据暂不可用，请检查后端和数据包");
  const records = await response.json();
  const curated = new Map(legacy.map(x => [String(x.id), x]));
  return records.map(r => {
    const x = adaptRecord(r), old = curated.get(String(x.id));
    return old ? { ...x, ...old, record: r, hasImage: true, material: x.material, craft: x.craft, thumb: x.thumb || old.img } : x;
  });
}
