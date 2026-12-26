// Adapt the retained exhibition drawings to a scoped, disposable Vue controller.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const require = createRequire(import.meta.url);
const postcss = require("postcss");
const base = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = name => readFileSync(resolve(base, "exhibition", name), "utf8").replace(/\r\n/g, "\n");
const out = resolve(base, "src/exhibition");
mkdirSync(out, { recursive: true });
const nav = read("navigation.js");
const intro = nav.slice(nav.indexOf("const source"), nav.indexOf("function route("));
const atlas = read("atlas.js");
const lab = read("lab.js");
let overview = read("overview.js").replace(/K = \[.*?\],/, "K = overviewGroups,");
overview = overview.replace("Math.min(h * 0.46, w * (w < 510 ? 0.46 : 0.34))", "orbitRadius(w,h) - 42")
  .replace('function pause() {', 'function pause() { options.onOrbit?.(mode, run);')
  .replace('function draw() {', 'function draw() { options.onOrbit?.(mode, run);')
  .replace('每瓣一馆，彩弧表示馆内已分组藏品的材质占比。点花瓣选馆，再点材质筛选。','每瓣一馆。拖动外环，点选材质展开花冠。');
overview = overview.slice(0, overview.indexOf('Promise.all(\n  ["data.json"'));
overview = overview.replace(/for \(let i = 0; i < 8; i\+\+\)[\s\S]*?let D = \[\]/, "let D = []");
overview = overview.replace('document.querySelector("canvas")', '$("chart").querySelector("canvas")');
overview = overview.replaceAll('document.querySelector("#overview h1")', '$("overview").querySelector("h1")');
overview = overview.replaceAll('document.querySelector("#overview .lead p")', '$("overview").querySelector(".lead p")');
overview = overview.replaceAll('document.querySelectorAll("#views button")', '$("views").querySelectorAll("button")');
overview = overview.replace(/document\s*\.querySelectorAll\("#views button"\)/g, '$("views").querySelectorAll("button")');
// Preserve the original unselected embroidery. Crossfade its ink before drawing the live veins.
overview = overview.replace("function polar(w, h) {", `const veins=createVeins();
function polar(w, h) {
  const parts=sectors(D);
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  veins.choose(b,reduced);`)
  .replace("  ink.save();\n  ink.translate(x, y);", `  function embroidery(dim) {
  ink.save();
  ink.translate(x, y);`)
  .replace(/    let u = -step \/ 2 \+ 0.02;[\s\S]*?(?=    for \(let j = 0; j < 150; j\+\+\))/, `    for (const {k,lo,hi} of parts[i]) {
      ring(.802,dim ? muted(C[k]) : C[k],.023,lo,hi);
    }
    if(dim) {
      drawUnderlay(ink,parts[i],C);
    } else if(rows.length)
`)
  .replace('C[k] + (b < 0 || b === k ? "85" : "09")','C[k] + "85"')
  .replace('ink.strokeStyle = "#f4d19cb0";','ink.strokeStyle = dim ? "#836b47" : "#f4d19cb0";')
  .replace("  paintFlower = () => {", `  }
  embroidery(false);
  const original=document.createElement("canvas");
  original.width=cache.width; original.height=cache.height;
  original.getContext("2d").drawImage(cache,0,0);
  ink.clearRect(0,0,w,h);
  embroidery(true);
  paintFlower = () => {`)
  .replace("    ctx.drawImage(cache, -x, -y, w, h);", `    const amount=veins.update(performance.now(),run && !reduced);
    if(amount<1){
      ctx.globalAlpha=1-amount;
      ctx.drawImage(original,-x,-y,w,h);
    }
    if(amount>0){
      ctx.globalAlpha=amount;
      ctx.drawImage(cache,-x,-y,w,h);
      ctx.globalAlpha=1;
      ctx.scale(r,r);
      veins.draw(ctx,parts,C,a);
    }`);
// The brocade and landscape manage their own animation loops.
overview = overview.replace(/function frame\(t\)[\s\S]*?(?=let paintFlower)/, "")
  .replace(/  clock = 0,[\s\S]*?tracks = \[\],\n/, "");
overview = overview.slice(0,overview.indexOf("function river(")) +
  `const octet = createOctet(cv, $("hint"), buttons, (i,j) => { a=i; b=j; draw(); });
const landscape = createScroll();
let era = -1;
function syncGallery() {
  sel = D.filter(r => (a<0 || a===r[0]) && (b<0 || b===r[1]) &&
    (era<0 || periodIndex(r[6])===era));
  const summary = $("summary");
  summary.innerHTML = [M[a] || "全部馆藏",K[b],era<0 ? "" : period(era)]
    .filter(Boolean).join(" × ") + "　<strong>" + count(sel.length) + "</strong> 件";
  $("reset").hidden = a < 0 && b < 0 && era < 0;
  options.onFilter?.(a,b,era);
}
const cursor = scrollCursor(cv,g,$("hint"), index => {
  if (index === era) return;
  era = index;
  syncGallery();
});
$("redrawScroll").onclick = () => {
  if(mode !== 2)return;
  landscape.stop();
  if(!run && !matchMedia("(prefers-reduced-motion: reduce)").matches)$("pause").onclick();
  draw();
};
` + overview.slice(overview.indexOf("function inspect("));
overview = overview.replace("八馆藏珍，共绽一花","万物生花").replace("一线一物，织见八馆","八馆织珍").replace("时间流过，器物留下","千年流转")
  .replace("每 200 年一段，河流厚度表示件数，筛选后纵向自适应。轻触查看起始年分布。","每 200 年一段。点击锁定年代，左右键切换。")
  .replace("run = !run;", "run = !run; if(mode === 2) landscape.play(run); if(mode === 1) octet.play(run);")
  .replace("点选馆名或材质，看看同一种材料在哪些馆藏里相遇。","悬停看分布，点选馆名、材质或丝线筛选。")
  .replace("d = 2,", "d = Math.min(3, window.devicePixelRatio || 1),")
  .replace("if (run && i !== 0)", "if (run && i === 1)")
  .replace("el.lastChild.textContent = count(val(j, i));", 'if (j) el.querySelector(".bar").style.background = mode === 2 ? landscapePalette[i] : C[i];\n    el.lastChild.textContent = count(val(j, i));')
  .replace("function inspect(ev, click) {", "function inspect(ev, click) { if(mode===1)return octet.inspect(ev,click); if(mode===2)return cursor.inspect(ev,click);")
  .replace("tracks = [];", "if(mode !== 1) octet.stop(); if(mode !== 2) { era=-1; landscape.stop(); cursor.set(null); }")
  .replace('cv.onpointerleave = () => ($("hint").hidden = true);','cv.onpointerleave = () => { if(mode===2) cursor.leave(); else $("hint").hidden = true; };')
  .replace("if (mode === 2) return river(w, h);", "if (mode === 2) { probe = landscape.render(ctx,g,w,h,D,a,b,run,scope); cursor.set(probe,era); return; }");
// Replace only the old thread chart, retaining the shared filter and record controls.
overview = overview.slice(0, overview.indexOf("  const linked =")) +
  "  octet.render(D,a,b,run);\n}\n" + overview.slice(overview.indexOf("function feature(i)"));
const startFeature = overview.indexOf("function feature(i)");
const endFeature = overview.indexOf("function play()", startFeature);
overview = (overview.slice(0, startFeature) + overview.slice(endFeature))
  .replace(/,\n  F = \[[\s\S]*?\n  \];/, ";")
  .replace("  f = 0,\n", "")
  .replace(/  sel = D\.filter\(\(r\).*?;\n/, "  syncGallery();\n")
  .replace(/  \$\("summary"\).innerHTML =[\s\S]*?(?=  if \(mode === 0\) return polar)/, "")
  .replace('el.style.top = y(i, j) - 21 + "px";', 'el.style.top = mode === 0 ? "calc(50% + " + (i-3.5) + " * var(--row-height))" : "";');
if (!overview.includes("function draw()") || !overview.includes("syncGallery();\n  const scope")) {
  throw Error("Overview adapter could not locate the shared filter controls");
}
overview = overview.replace(/\/\s*rows\.length;/, "/ Math.max(1, rows.length);");
overview = overview.replace('for (let j = 0; j < 150; j++) {', 'for (let j = 0; j < (rows.length ? 150 : 0); j++) {');
let code = intro + "\n" + lab + "\n" + atlas + "\n" + overview;
code = code.replace(/const source = [^;]+;/, 'const source = q => "/overview?object=" + encodeURIComponent(q.id);');
code = code.replaceAll("document.getElementById(id)", '$root.querySelector("#" + id)');
code = code.replaceAll('document.querySelector(".stack")', '$root.querySelector(".stack")');
code = code.replace('window.addEventListener("resize", arrange);', '');
code = code.replaceAll("onclick=", "data-click=").replaceAll("oninput=", "data-input=").replaceAll("onchange=", "data-change=");
code = code.replaceAll('new URLSearchParams(location.search).get("view") === "exchange"', 'options.section === "exchange"');
code = code.replace('function switchExplore(next) {', `function switchExplore(next) {
  const destination = next < 3 ? "explore" : "exchange";
  if (destination !== options.section) {
    options.navigate(destination, next, items[activeIndex()]?.id);
    return;
  }`);
code = code.replace('if (labB === index || current >= 5)', 'if (labB === index || current >= 5 || !items[labB])');
code = code.replace('  choose(pick);\n  switchExplore(0);', '  choose(pick);');
code = code.replace('  tiles = items.map((x, i) => {', '  tiles = items.map((x, i) => {');
code = code.replace('loading="lazy" src="${x.thumb || x.img}"', 'loading="lazy" decoding="async" src="${x.thumb || x.img}"');
code = code.replace('<img alt="${x.n}" src="${x.img}">', '<img loading="lazy" alt="${x.n}" src="${x.img}">');
const rowsStart = code.indexOf("function moreRows()");
if (rowsStart >= 0) code = code.slice(0, rowsStart) + `
function moreRows() {
  for (const row of match.slice(n, n + 35)) {
    const el = document.createElement("article");
    el.textContent = (row[3] || "未题名") + " · " + row[2];
    const sm = document.createElement("small");
    sm.textContent = [M[row[0]], row[8] !== "——" ? row[8] : "", row[9], row[4], row[5], row[6] == null ? "" : "起始年 " + (row[6] <= 0 ? "前" + (1-row[6]) : row[6])].filter(Boolean).join(" · ");
    el.append(sm);
    const btn = document.createElement("button");
    btn.className = "outline"; btn.textContent = "查看器物";
    btn.onclick = () => { $("records").close(); inspectObject(row[2]); };
    el.append(btn); $("list").append(el);
  }
  n += 35; $("more").hidden = n >= match.length;
}
`;
code = code.replace('(items.find((q) => q.id == r[2])?.n || "")', '(r[3] || "")');
code = code.replaceAll('href="${source(x)}"', 'href="#" data-click="inspectId(${x.id})"');
code = code.replaceAll('q.img || q.o + ".jpg"', '(items.find(x => x.id === q.id)?.img || "")');
code = code.replaceAll('href="${q.o}.jpg"', 'href="${items.find(x => x.id === q.id)?.img || ""}"');
code = code.replaceAll(' src="${', ' data-image="${');

code = code.replace('function switchExplore(next) {', `function switchExplore(next) {
  if (switchGroup && options.section === "explore" && next < 3 && current !== next) {
    switchGroup(next); return;
  }`);
// Use the shared drawer for object inspection.
const objectStart = code.indexOf("function openObject()");
const objectEnd = code.indexOf("function fit(", objectStart);
code = code.slice(0, objectStart) + 'function openObject() { inspectObject(items[pick]?.id); }\n' + code.slice(objectEnd);
code = code.replace('if ($("single").open) $("single").close();', '');
code = code.replaceAll('document.querySelectorAll(".stack img")', '$root.querySelectorAll(".stack img")');
code = code.replaceAll('document.querySelectorAll', '$root.querySelectorAll');
code = code.replace('const cv = document.querySelector("canvas")', 'const cv = $("chart").querySelector("canvas")');
code = code.replace('const $ = (id) => $root.querySelector("#" + id),', 'const $ = (id) => $root.querySelector("#" + id),');
// The original canvas renderer and SVG paths remain the source of the compositions.
const header = `// Generated by frontend/scripts/restore-exhibition.mjs. Edit the retained drawings or the adapter.
import { createOctet } from "../pages/overview/octet/index.js";
import { periodIndex, period, createScroll, landscapePalette, scrollCursor } from "../pages/overview/landscape.js";
import { groups as overviewGroups, overviewRows } from "../pages/overview/rows.js";
import { createVeins, sectors, muted, drawUnderlay } from "../pages/overview/veins.js";
import { orbitRadius, splitMaterials, palette } from "../pages/overview/orbit.js";
import { materialCounts } from "../pages/overview/material.ts";
import { images } from "../resources/images.ts";
export function mountExhibition($root, options) {
let disposed = false, switchGroup = null;
const motifNames = ["花叶", "禽鸟", "龙纹", "山水", "人物", "几何", "走兽", "其他 / 未知"];
const selectedSource = "all";
const inspectObject = id => { if (id != null) options.inspect(String(id)); };
const inspectId = id => inspectObject(id);
const showLegend = () => $root.querySelector("#legendInfo").showModal();
const imageStates = new Map();
const imageObserver = new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting) {
    const el = entry.target, url = el.dataset.image;
    if (!url || imageStates.has(el)) continue;
    const controller = new AbortController(), state = { controller, objectUrl: "" };
    imageStates.set(el, state);
    images.load(url, controller.signal).then(blob => {
      if (controller.signal.aborted || !el.isConnected) return;
      state.objectUrl = URL.createObjectURL(blob); el.src = state.objectUrl;
    }).catch(() => { if (!controller.signal.aborted) el.alt = "图片暂不可用"; });
  }
}, { rootMargin: "160px" });
function releaseImage(el) {
  const state = imageStates.get(el);
  if (state) { state.controller.abort(); if (state.objectUrl) URL.revokeObjectURL(state.objectUrl); imageStates.delete(el); }
  imageObserver.unobserve(el);
}
function setImage(el, url) {
  if (el.dataset.image === url) return;
  releaseImage(el); el.removeAttribute("src"); el.dataset.image = url; imageObserver.observe(el);
}
const mutations = new MutationObserver(entries => {
  for (const entry of entries) {
    if (entry.type === "attributes") { imageObserver.observe(entry.target); continue; }
    for (const node of entry.addedNodes) if (node.nodeType === 1) {
      if (node.matches("img[data-image]")) imageObserver.observe(node);
      node.querySelectorAll("img[data-image]").forEach(el => imageObserver.observe(el));
    }
    for (const node of entry.removedNodes) if (node.nodeType === 1) {
      if (node.matches("img[data-image]")) releaseImage(node);
      node.querySelectorAll("img[data-image]").forEach(releaseImage);
    }
  }
});
mutations.observe($root, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-image"] });
`;
const footer = `
function runAction(expression, element) {
  for (const part of expression.split(";")) {
    const p = part.trim();
    if (p === "this.classList.toggle('enlarge')") { element.classList.toggle("enlarge"); continue; }
    if (p === "webPick=null") { webPick = null; continue; }
    if (p === "blend=!blend") { blend = !blend; continue; }
    if (p === "[labA,labB]=[labB,labA]") { [labA,labB] = [labB,labA]; continue; }
    const assignment = p.match(/^(labA|labB)=(\\d+)$/);
    if (assignment) { if (assignment[1] === "labA") labA = +assignment[2]; else labB = +assignment[2]; continue; }
    const call = p.match(/^(colorFilter|flipSymbols|openObject|deep|switchExplore|choose|arrange|caseChange|topicNavigate|topicJump|railMove|webSelect|weave|reconstruct|splitLayer|showContours|both|viewObject|inspectId|showLegend)\\((.*)\\)$/);
    if (!call) continue;
    const args = call[2] ? call[2].split(",").map(a => {
      a = a.trim();
      if (a === "this.value") return element.value;
      if (a === "this") return element;
      if (a === "labA") return labA;
      if (a === "labB") return labB;
      if (/^-?\\d+$/.test(a)) return Number(a);
      return a.replace(/^['"]|['"]$/g, "");
    }) : [];
    const actions = { colorFilter, flipSymbols, openObject, deep, switchExplore, choose, arrange, caseChange,
      topicNavigate, topicJump, railMove, webSelect, weave, reconstruct, splitLayer, showContours, both, viewObject, inspectId, showLegend };
    actions[call[1]](...args);
  }
}
function delegate(e) {
  const close = e.target.closest?.("[data-close]");
  if (e.type === "click" && close && $root.contains(close)) { $root.querySelector("#" + close.dataset.close)?.close(); return; }
  const el = e.target.closest?.("[data-click],[data-input],[data-change]");
  const key = e.type === "click" ? "click" : e.type === "input" ? "input" : "change";
  if (el && $root.contains(el) && el.dataset[key]) { e.preventDefault(); runAction(el.dataset[key], el); }
}
for (const type of ["click", "input", "change"]) $root.addEventListener(type, delegate);
function resize() { if (!$("overview").hidden) draw(); else arrange(); }
window.addEventListener("resize", resize);
function start(rows) {
  const museumNames = ["V&A","卢浮宫","北京故宫","大都会","京都国立","台北故宫","澳大利亚国博","正仓院"];
  const museumMatch = [/V&A/i,/卢浮宫/,/北京故宫/,/大都会/,/京都/,/台北故宫/,/澳大利亚/,/正仓院/];
  const motifPatterns = [/花|叶|莲|牡丹|梅|菊|植物|藤|草|葡萄/,/鸟|凤|禽|鹤|蝶|虫/,/龙|螭/,/山|水|景|云/,/人|佛|神|仕女/,/几何|弦|方|圆|菱|纹带|回纹|条纹|波浪|开光/,/兽|虎|鹿|马|鱼|狮|动物/];
  const classify = (values, patterns) => [...new Set((values || []).map(v => {
    const k = patterns.findIndex(p => p.test(v)); return k < 0 ? 7 : k;
  }))];
  const matPatterns = [/陶|瓷|釉|炻/,/丝|绢|织|绸|锦|棉|布|亚麻|羊毛/,/金|银|铜|铁|钢|锡|钴/,/玉|石|琥珀|玻璃|珠/,/纸|画|墨|版/,/漆|木|竹/,/牙|骨|贝/];
  if (options.section === "overview") {
    const overviewData = options.overviewData;
    if (!overviewData?.material_groups || !overviewData.display_names) throw Error("请在 data/overview 放置材质分组和补名文件");
    rows = overviewRows(rows, overviewData);
  }
  items = rows.map(r => {
    const tags = classify(r.纹样, motifPatterns);
    const mat = classify(r.材质, matPatterns)[0] ?? 7;
    const places = (r.来源地 || []).filter(p => p.角色 === "制作").map(p => p.地点);
    const blank = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 160"><rect width="200" height="160" fill="#17232b"/><text x="100" y="85" text-anchor="middle" fill="#b9aa90" font-size="16">暂无配图</text></svg>');
    return { id:r.Main_ID, o:r.索引号 || String(r.Main_ID), n:r.名称 || "未题名",
      t:tags.length ? tags : [7], p:places.join("、") || "制作地未知", g:places.join("、") || "未知",
      lo:r.起始年, hi:r.终止年 ?? r.起始年, date:r.年代原文 || "年代未知",
      img:r.预览图 || r.缩略图 || blank, thumb:r.缩略图 || blank, material:mat,
      craft:(r.技法 || []).join("、") || "未知", record:r, museum:r.museum ?? museumMatch.findIndex(p => p.test(r.博物馆 || "")), core:-1 };
  });
  if (!items.length) return;
  D = items.map(x => {
    const r = x.record;
    return [x.museum, r.group ?? -1, x.id, x.n, r.materialLabel || "", x.date, x.lo, r.tags || [], x.o, r.补名 ? "描述性补名" : "", overviewGroups[r.group] || ""];
  });
  C.splice(0, C.length, ...palette);
  if (options.section === "overview") options.onMaterials?.(splitMaterials(rows, options.overviewData.silk_terms));
  $("otherDetails").onclick = () => {
    const sets = D.filter(r => r[1] === overviewGroups.indexOf("其他") && (a < 0 || r[0] === a)).map(r => r[7]);
    $("otherTitle").textContent = (M[a] || "全部馆藏") + " · 其他材质 " + sets.length + " 件";
    for (const [id, combined] of [["otherTags", false], ["otherSets", true]]) {
      $(id).replaceChildren(...materialCounts(sets, combined).map(([name, total]) => {
        const entry = document.createElement("div");
        entry.textContent = name + "　" + total + " 件";
        return entry;
      }));
    }
    $("materialDialog").showModal();
  };
  M.splice(0, M.length, ...museumNames);
  materials.splice(0, materials.length, ...items.map(x => x.material));
  crafts.splice(0, crafts.length, ...items.map(x => x.craft));
  if(options.section === "overview") {
    options.onCollection?.(items.map(({id,n,record:r}) => ({
      id:String(id), name:n, museum:r.museum, institution:M[r.museum],
      group:r.group, material:r.materialLabel || "材质未记录",
      era:periodIndex(r.起始年),
      image:r.预览图 || r.缩略图
    })));
  }
  $("reset").onclick = () => { options.resetOrbit?.(); era = a = b = -1; draw(); };
  $("open").onclick = () => { $("search").value = ""; lookup(); $("records").showModal(); };
  $("search").oninput = lookup; $("more").onclick = moreRows; $("audio").onclick = play;

  // Create overview controls only when their page is visible.
  [M,K].forEach((arr,j) => arr.forEach((str,i) => {
    const el = document.createElement("button");
    el.className = j ? "node right" : "node";
    el.innerHTML = str + (j ? '<span class="bar" style="background:'+C[i]+'"></span>' : '') + "<i></i>";
    el.onclick = () => { if(mode===1) return octet.choose(j,i); if(mode===0 && j && options.toggleMaterial) return options.toggleMaterial(i); if(j) b = b === i ? -1 : i; else a = a === i ? -1 : i; draw(); };
    $("chart").append(el); buttons.push([el,j,i]);
  }));
  const selected = items.findIndex(x => String(x.id) === String(options.object));
  pick = Math.max(0, selected);
  if(options.section === "overview") {
    $("overview").hidden = false; $("explore").hidden = true;
    switchTo(options.view===2 ? 2 : options.view===1 ? 1 : 0); pause();
  } else {
    $("overview").hidden = true; $("explore").hidden = false;
    $("atlasTitle").textContent = options.section === "explore" ? "万象探索" : "文明互鉴";
    const all = [...items];
    if (options.section === "exchange") {
      const featured = originalCases.map(c => all.find(x => x.id === c.id)).filter(Boolean);
      const ids = new Set(featured.map(x => x.id));
      all.splice(0, all.length, ...featured, ...all.filter(x => !ids.has(x.id)));
    }
    const size = 120;
    let page = Math.max(0, Math.floor(all.findIndex(x => String(x.id) === String(options.object)) / size));
    let activeView = options.section === "explore" ? Math.min(2, options.view || 0) : Math.max(3, Math.min(6, options.view || 3));
    function sortFor(view) {
      if (options.section !== "explore") return;
      all.sort((a,b) => view === 0 ? a.t[0] - b.t[0] : view === 1 ? a.g.localeCompare(b.g, "zh") : (a.lo ?? Infinity) - (b.lo ?? Infinity));
    }
    sortFor(activeView);
    page = Math.max(0, Math.floor(all.findIndex(x => String(x.id) === String(options.object)) / size));
    const pager = $("recordPager");
    function showPage() {
      const group = all.slice(page * size, (page + 1) * size);
      $("board").replaceChildren($("gridlines"));
      $("previewBox").replaceChildren();
      $("labscene").replaceChildren(); $("caseRail").replaceChildren(); $("labside").replaceChildren();
      materials.splice(0, materials.length, ...group.map(x => x.material));
      crafts.splice(0, crafts.length, ...group.map(x => x.craft));
      current = activeView < 3 ? activeView : 0; filter = extraTag = -1; railPage = 0; webPick = null;
      setupAtlas(group);
      const index = group.findIndex(x => String(x.id) === String(options.object));
      if (index >= 0) { pick = index; choose(index); }
      switchExplore(activeView);
      $("allcount").textContent = all.length.toLocaleString() + " 件 · 馆藏";
      pager.replaceChildren();
      const prev = document.createElement("button"), next = document.createElement("button"), label = document.createElement("span");
      prev.textContent = "上一组"; next.textContent = "下一组";
      prev.disabled = page === 0; next.disabled = (page + 1) * size >= all.length;
      label.textContent = "馆藏 " + (page * size + 1) + "–" + Math.min(all.length, (page + 1) * size) + " / " + all.length;
      prev.onclick = () => { if (page > 0) { page--; showPage(); } };
      next.onclick = () => { if ((page + 1) * size < all.length) { page++; showPage(); } };
      pager.append(prev, label, next);
    }
    switchGroup = view => { activeView = view; sortFor(view); page = 0; showPage(); };
    showPage();
  }
}
return {
  start,
  setRotation,
  locate(id) {
    const row = D.find(r => String(r[2]) === id);
    if (!row) return;
    [a,b] = row;
    if (mode === 2) {
      era = periodIndex(row[6]);
    }
    draw();
  },
  pickMaterial(index) { if (mode===0 && b!==index) { b=index; draw(); } },
  dispose() {
    disposed = true; octet.stop(); cursor.set(null); landscape.stop(); paintFlower = null;
    mutations.disconnect(); imageObserver.disconnect();
    for (const el of [...imageStates.keys()]) releaseImage(el);
    window.removeEventListener("resize", resize);
    for(const type of ["click","input","change"]) $root.removeEventListener(type, delegate);
    if(ac) void ac.close();
  }
};
}
`;
writeFileSync(resolve(out, "controller.js"), header + code + footer);

const css = ["overview.css", "atlas.css", "navigation.css"].map(read).join("\n");
const sheet = postcss.parse(css);
sheet.walkRules(rule => {
  if (rule.parent?.type === "atrule" && /keyframes/i.test(rule.parent.name)) return;
  rule.selectors = rule.selectors.map(s => {
    if (s === "body") return ".exhibit";
    if (s.startsWith("body ")) return ".exhibit" + s.slice(4);
    return ".exhibit " + s;
  });
});
writeFileSync(resolve(out, "exhibition.css"), "/* Generated from the retained exhibition styles. */\n" + sheet.toString());
