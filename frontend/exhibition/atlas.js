const pigments = [
    "#db907d",
    "#75c4b5",
    "#d9b56f",
    "#81a8d4",
    "#c7a3cd",
    "#a9bd75",
    "#e0a668", "#83939f",
  ],
  motifs = motifNames;
let items = [],
  view = 0,
  pick = 0,
  filter = -1,
  tiles = [];
const intros = [
  "一格一器，底色标出主题，角上的小圆点标出共现元素。",
  "按制作地重排。选一种纹样，看它在哪些地区出现。",
  "横向看年代，细线表示断代范围。上下错开以免重叠。",
  "选一件器物，放大原图，寻找同纹藏品。",
];
function seal(k) {
  let stamp = [
    "M0 0 Q-13 -9 0 -18 Q13 -9 0 0",
    "M0 0 Q-16 -15 -3 -15 Q-9 -10 0 0",
    "M0 0 L-9 -10 L0 -17 L9 -10 Z",
    "M0 0 Q-12 -12 0 -14 Q-6 -8 0 0",
    "M0 0 Q-10 -13 0 -12 Q10 -13 0 0",
    "M0 0H-9V-10H0V-18",
    "M0 0 Q-2 -18 9 -13 Q11 -4 0 0",
  ][k] || "M0 0 L-9 -9 L0 -17 L9 -9 Z";
  return (
    '<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke="#101e28" stroke-width="1.1" opacity=".7">' +
    [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ]
      .map(
        ([x, y], j) =>
          '<g transform="translate(' +
          x +
          " " +
          y +
          ") rotate(" +
          j * 90 +
          ')"><path d="M4 29V4H29 M8 8L20 8 8 20Z"/><path transform="translate(3 3) rotate(135) scale(1.6)" d="' +
          stamp +
          '"/></g>',
      )
      .join("") +
    '<circle cx="50" cy="50" r="43"/><circle cx="50" cy="50" r="46" stroke-dasharray="1 3" stroke-width="2"/></g></svg>'
  );
}
function setupAtlas(data) {
  items = data;
  pick = Math.max(0, items.findIndex((x) => x.id == 59802));
  if (!items.length) { $("allcount").textContent = "暂无记录"; return; }
  initTopics();
  if (selectedSource !== "curated") {
    materials.splice(0, materials.length, ...items.map(x => x.material ?? 7));
    crafts.splice(0, crafts.length, ...items.map(x => x.craft || "未知"));
  }
  tiles = items.map((x, i) => {
    let el = document.createElement("button");
    el.className = "tile";
    el.style.setProperty("--tone", pigments[x.t[0]]);
    el.title = x.n + " · " + x.p + " · " + x.date;
    el.ariaLabel = el.title;
    el.innerHTML = `<span class="disc">${seal(x.t[0])}${x.hasImage !== false && x.img ? `<img alt="" loading="lazy" src="${x.thumb || x.img}">` : ""}<b>${x.t
      .slice(1)
      .map((k) => '<i style="background:' + pigments[k] + '"></i>')
      .join("")}</b></span>`;
    el.onclick = () => {
      if (view === 3 || pick === i) {
        choose(i);
        openObject();
      } else {
        choose(i);
        arrange();
        if (innerWidth <= 900)
          $("previewBox").scrollIntoView({
            block: "nearest",
            behavior: "smooth",
          });
      }
    };
    $("board").append(el);
    return el;
  });
  $("allcount").textContent = items.length.toLocaleString() + " 件 · 馆藏";
  choose(pick);
  switchExplore(0);
}
function colorFilter(k) {
  if (k >= 0 && !items.some(x => x.t.includes(k))) return;
  extraTag = -1;
  filter = filter === k ? -1 : k;
  if (filter >= 0 && !items[pick].t.includes(filter))
    pick = items.findIndex((x) => x.t.includes(filter));
  choose(pick);
  arrange();
}
function choose(i) {
  pick = i;
  let x = items[i];
  if (!x.t.includes(extraTag)) extraTag = -1;
  if (!x.t.includes(filter)) filter = -1;
  $("swatches").innerHTML = ["全部", ...motifs]
    .map(
      (name, j) =>
        `<button aria-pressed="${filter === j - 1}" style="--tone:${pigments[j - 1] || "#dfcba9"}" onclick="colorFilter(${j - 1})">${j ? "<i></i>" : ""}${name} <em>${j ? items.filter((z) => z.t.includes(j - 1)).length : items.length}</em></button>`,
    )
    .join("");
  $("swatches").insertAdjacentHTML(
    "beforeend",
    '<button id="flip" onclick="flipSymbols()">' +
      (symbolsOn ? "看实物" : "器物基因谱") +
      "</button>",
  );
  tiles.forEach((el, j) => {
    el.setAttribute("aria-pressed", j === i);
    el.style.opacity = fit(items[j]) ? 1 : 0.14;
  });
  $("previewBox").innerHTML =
    `<div><div class="row cap"><span class="gold">器物拾光</span><small>O${x.o}</small></div><button id="inspect" onclick="openObject()" aria-label="放大${x.n}"><img alt="${x.n}" src="${x.img}"></button></div><div><h3>${x.n}</h3><small>${x.p}　·　${x.date}</small><div id="chips">${x.t.map((k) => `<button style="--tone:${pigments[k]}" onclick="colorFilter(${k})"><i></i>${motifs[k]}</button>`).join("")}</div><div class="row"><button class="outline" onclick="openObject()">观物 · 放大</button>${x.core >= 0 ? '<button class="gold" onclick="deep()">万花筒</button>' : `<a target="_blank" rel="noopener" href="${source(x)}">馆藏原页</a>`}</div><div class="row" style="margin-top:14px"><button class="gold" onclick="switchExplore(3)">织网 · ${mediaTypes[materials[i]]}</button><button class="gold" onclick="switchExplore(4)">纹样重构</button></div><div id="cardnote">${filter >= 0 ? coPanel(filter) : x.core >= 0 ? cases[x.core].ask : ""}</div></div>`;
}
function deep() {
  if ($("single").open) $("single").close();
  switchExplore(5);
}
function openObject() {
  let x = items[pick],
    near = items
      .map((v, j) => [j, v.t.filter((k) => x.t.includes(k)).length])
      .filter(([j, n]) => n && j !== pick)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7);
  $("objectInfo").innerHTML =
    `<div class="row"><h3>${x.n}</h3><small>${x.p} · ${x.date} · Main_ID ${x.id}</small></div><div class="imageWindow"><img onclick="this.classList.toggle('enlarge')" alt="${x.n}" src="${x.img}"></div><div class="row"><small>点击图片缩放　© Victoria and Albert Museum, London</small><a href="${source(x)}" target="_blank" rel="noopener">V&A · O${x.o}</a></div><p>${x.t.map((k) => motifs[k]).join(" / ")}　${x.core >= 0 ? '<button class="outline gold" onclick="deep()">在万花筒中查看</button>' : ""}</p><small>同纹器物 · 点击替换</small><div class="other">${near.map(([j]) => `<button title="${items[j].n}" onclick="choose(${j});arrange();openObject()"><img alt="${items[j].n}" src="${items[j].img}"></button>`).join("")}</div>`;
  if (!$("single").open) $("single").showModal();
  $("single").scrollTop = 0;
}
function fit(x) {
  return (
    (filter < 0 || x.t.includes(filter)) &&
    (extraTag < 0 || x.t.includes(extraTag))
  );
}
function arrange() {
  if (!tiles.length || $("atlas").hidden) return;
  const wall = $("board"),
    W = wall.clientWidth,
    mobile = W < 580,
    N = items.length;
  let H = 0,
    lines = "",
    ids = items.map((x, i) => i);
  function place(i, x, y, s) {
    let el = tiles[i];
    el.style.transform = "translate(" + x + "px," + y + "px)";
    el.style.width = el.style.height = s + "px";
  }
  function note(x, y, txt, cls = "", extra = "") {
    lines += `<div class="${cls}" style="left:${x}px;top:${y}px;${extra}">${txt}</div>`;
  }
  if (view === 0 || view === 3) {
    ids.sort((i, j) =>
      view === 0
        ? items[i].t[0] - items[j].t[0] || items[j].t.length - items[i].t.length
        : items[i].n.localeCompare(items[j].n, "zh"),
    );
    let cols = mobile ? 6 : 9,
      cell = W / cols;
    H = Math.ceil(N / cols) * cell;
    ids.forEach((i, j) =>
      place(
        i,
        (j % cols) * cell + 4,
        Math.floor(j / cols) * cell + 4,
        cell - 8,
      ),
    );
  } else if (view === 1) {
    let groups = [...new Set(items.map((x) => x.g))]
      .map((name) => [name, ids.filter((i) => items[i].g === name)])
      .sort((a, b) => b[1].length - a[1].length);
    let cols = mobile ? 5 : 12,
      cell = W / cols,
      at = 0,
      row = 0;
    for (let [name, list] of groups) {
      let rows = Math.ceil(list.length / cols),
        width = Math.min(cols, list.length);
      if (rows > 1 || at + width > cols) {
        if (at) row++;
        at = 0;
      }
      let top = row * (cell + 32);
      let n = list.filter((i) => fit(items[i])).length;
      note(
        at * cell + 3,
        top,
        (name === "朝鲜" ? "朝鲜半岛" : name) +
          " " +
          (filter < 0 || width === 1 ? n : n + "/" + list.length),
        "",
        `border-top:1px solid #ffffff38;width:${width * cell - 7}px;white-space:nowrap;font-size:${width === 1 ? 12 : 14}px;padding-top:3px`,
      );
      list.forEach((i, j) =>
        place(
          i,
          (at + (j % cols)) * cell + 4,
          top + 30 + Math.floor(j / cols) * (cell + 32),
          cell - 8,
        ),
      );
      row += rows - 1;
      at += width;
      H = (row + 1) * (cell + 32);
    }
  } else {
    const dated = items.filter(x => x.lo != null && x.hi != null);
    let lo = dated.length ? Math.min(...dated.map(x => x.lo)) : 0,
      hi = dated.length ? Math.max(lo + 1, ...dated.map(x => x.hi)) : 1,
      s = mobile ? 25 : 36,
      ends = [],
      px = (n) => s * 0.5 + ((W - s) * (n - lo)) / (hi - lo);
    ids.sort((i, j) => (items[i].lo ?? Infinity) - (items[j].lo ?? Infinity));
    let step = mobile ? 500 : 250;
    for (let yr = Math.ceil(lo / step) * step; yr <= hi; yr += step)
      note(
        Math.min(W - 30, px(yr)),
        0,
        yr < 0 ? "前" + -yr : yr === 0 ? "公元初" : yr,
        "division",
      );
    ids.filter(i => items[i].lo != null && items[i].hi != null).forEach((i) => {
      let x = items[i],
        left = px(x.lo),
        right = px(x.hi),
        lane = ends.findIndex((end) => end < left - s / 2 - 4);
      if (lane < 0) lane = ends.length;
      ends[lane] = right + s / 2;
      let y = 32 + lane * (s + 5);
      place(i, left - s / 2, y, s);
      note(
        left,
        y + s + 1,
        "",
        "",
        `height:2px;width:${Math.max(2, right - left)}px;background:${pigments[x.t[0]]};opacity:${fit(x) ? 1 : 0.1}`,
      );
      note(
        left,
        y + s / 2 - 2,
        "",
        "",
        `height:4px;width:${Math.max(1, right - left)}px;background:${pigments[x.t[0]]};opacity:${fit(x) ? 1 : 0.1};border-radius:2px`,
      );
    });
    H = ends.length * (s + 5) + 39;
    const undated = ids.filter(i => items[i].lo == null || items[i].hi == null);
    if (undated.length) {
      note(4, H, "年代未知", "division");
      H += 26;
      const cols = Math.max(1, Math.floor(W / (s + 5)));
      undated.forEach((i, j) => place(i, (j % cols) * (s + 5), H + Math.floor(j / cols) * (s + 5), s));
      H += Math.ceil(undated.length / cols) * (s + 5);
    }
  }
  $("gridlines").innerHTML = lines;
  wall.style.height = H + "px";
  $("readout").textContent =
    filter < 0
      ? "每格一件 · " + N + " 件"
      : motifs[filter] +
        (extraTag < 0 ? "" : " × " + motifs[extraTag]) +
        " · " +
        items.filter(fit).length +
        " 件 / " +
        new Set(items.filter(fit).map((x) => x.g)).size +
        " 个分组";
}
window.addEventListener("resize", arrange);
