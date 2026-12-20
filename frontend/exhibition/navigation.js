const source = (q) => q.record ? "/api/v1/objects/" + encodeURIComponent(q.id) : "https://collections.vam.ac.uk/item/O" + q.o + "/";
const cases = [
  {
    id: 5491,
    o: 136464,
    n: "双龙柄陶瓷瓶",
    era: "600–700",
    type: "形制借鉴",
    ask: "陶瓶为何让人想到金属器？",
    zh: "馆方认为，这件瓶的造型明显受到中国西部邻近地区金属器的影响。",
  },
  {
    id: 5238,
    o: 41227,
    n: "银鎏金发簪",
    era: "618–907",
    type: "技艺吸收",
    ask: "银器工艺如何进入发饰？",
    zh: "馆方将唐代金银发饰的技法与风格都和波斯、萨珊银器联系起来。",
  },
  {
    id: 13132,
    o: 77829,
    n: "梅瓶",
    era: "1300–1400",
    type: "装饰转译",
    ask: "来自叙利亚的影响落在哪里？",
    zh: "这件梅瓶的装饰受叙利亚陶瓷影响。黑彩画在蓝绿色釉层之下。",
  },
  {
    id: 59802,
    o: 40723,
    n: "铜胎画珐琅杯碟",
    era: "1730–1745",
    type: "使用语境",
    ask: "画着欧洲人，就一定是外销品吗？",
    zh: "这套杯碟虽饰有欧洲人物，制作时却并未面向欧洲市场。",
  },
  {
    id: 117309,
    o: 299116,
    n: "玉珠项链",
    era: "20 世纪",
    type: "部件组合",
    ask: "一条项链，能写几个制作地？",
    zh: "玉珠可能在中国为西方市场雕刻，珐琅金扣则由欧洲或美国制造。",
  },
];
const originalCases = cases.slice();
let topicPage = 0, topicRecords = [];
const topicSize = 5;
function initTopics() {
  const byId = new Map(items.map(x => [String(x.id), x]));
  const first = originalCases.map(c => byId.get(String(c.id))).filter(Boolean);
  const ids = new Set(first.map(x => String(x.id)));
  topicRecords = [...first, ...items.filter(x => !ids.has(String(x.id)))];
  setTopicPage(0);
}
function setTopicPage(page) {
  topicPage = Math.max(0, Math.min(page, Math.ceil(topicRecords.length / topicSize) - 1));
  const group = topicRecords.slice(topicPage * topicSize, (topicPage + 1) * topicSize);
  items.forEach(x => x.core = -1);
  cases.splice(0, cases.length, ...group.map((x, i) => {
    x.core = i;
    return originalCases.find(c => String(c.id) === String(x.id)) || {
      id: x.id, o: x.o, n: x.n, era: x.date, type: "器物观察",
      ask: "查看器物记录与纹样", zh: x.p + " · " + x.t.map(k => motifs[k]).join("、"),
      img: x.img
    };
  }));
  caseNo = 0;
  labA = items.indexOf(group[0]);
}
function topicNavigate(delta) {
  setTopicPage(topicPage + delta);
  showLab(labMode);
}
function topicJump(value) {
  const page = Number(value) - 1;
  if (!Number.isInteger(page)) return;
  setTopicPage(page);
  showLab(labMode);
}
const selectors = [
  "观纹",
  "观域",
  "观时",
  "文明织网",
  "纹样重构",
  "万花筒",
  "文明之河",
];
const drawings = [
  "M3 3H13V13H3ZM19 3H29V13H19ZM3 19H13V29H3ZM19 19H29V29H19Z",
  "M3 3H29V29H3ZM13 3V29M13 16H29",
  "M1 7H31M1 16H31M1 25H31M6 3V11M22 12V20M12 21V29",
  "M2 4C16 4 16 28 30 28M2 28C16 28 16 4 30 4M2 16H30M2 2V30M30 2V30",
  "M14 6a10 10 0 1 0 0 20a10 10 0 1 0 0 -20M20 6a10 10 0 1 0 0 20a10 10 0 1 0 0 -20",
  "M16 2a14 14 0 1 0 0 28a14 14 0 1 0 0 -28M5 8Q16 28 27 8M5 24Q16 4 27 24",
  "M1 10Q9 1 16 10T31 10M1 16Q9 7 16 16T31 16M1 22Q9 13 16 22T31 22",
];
let current = 0;
function activeIndex() {
  return current < 3
    ? pick
    : current < 5
      ? labA
      : items.findIndex((x) => x.core === caseNo);
}
function viewObject() {
  if (items.length) {
    choose(activeIndex());
    openObject();
  }
}
function switchExplore(next) {
  if (!items.length) return;
  const index = activeIndex(),
    x = items[index];
  if (x.core >= 0) caseNo = x.core;
  if (next < 3) {
    view = next;
    choose(index);
  } else if (next < 5) {
    if (labA !== index || current !== 3) webPick = null;
    labA = index;
    if (labB === index || current >= 5)
      labB =
        x.core >= 0
          ? (items.findIndex((y) => y.core === [2, 4, 0, 4, 3][x.core]) >= 0 && topicPage === 0
            ? items.findIndex((y) => y.core === [2, 4, 0, 4, 3][x.core])
            : (index + 1) % items.length)
          : (index + 1) % items.length;
  }
  current = next;
  $("switcher").style.gridTemplateColumns = "repeat(" +
    (new URLSearchParams(location.search).get("view") === "exchange" ? 4 : 3) + ", minmax(0, 1fr))";
  $("switcher").innerHTML = selectors
    .map(
      (name, i) =>
        ((new URLSearchParams(location.search).get("view") === "exchange") ? i >= 3 : i < 3) ?
        `<button onclick="switchExplore(${i})" aria-pressed="${i === next}"><svg viewBox="0 0 32 32"><path d="${drawings[i]}"/></svg>${name}</button>` : "",
    )
    .join("");
  $("lab").hidden = next < 3;
  $("atlas").hidden = next >= 3;
  $("allcount").textContent = items.length.toLocaleString() + " 件 · 馆藏";
  if (next < 3) {
    $("guidance").textContent = intros[next];
    arrange();
  } else showLab([2, 3, 0, 1][next - 3]);
}
function route(on) {
  $("explore").hidden = !on;
  $("overview").hidden = on;
  $("gotoAtlas").setAttribute("aria-pressed", on);
  $("gotoOverview").setAttribute("aria-pressed", !on);
  $("pause").hidden = $("audio").hidden = on;
  window.scrollTo(0, 0);
}
function enterAtlas() {
  route(true);
  if (items.length) {
    if (current < 3) arrange();
    else if (current === 4) reconstruct();
  }
}
function overviewPage() {
  route(false);
  switchTo(mode);
}
