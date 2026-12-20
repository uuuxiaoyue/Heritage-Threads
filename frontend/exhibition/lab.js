const mediaTypes = ["陶瓷", "丝织", "金属", "玉石", "绘画版画", "漆木", "牙雕", "其他 / 未知"],
  materials = [
    2, 0, 1, 3, 0, 0, 4, 0, 4, 6, 0, 4, 0, 0, 1, 0, 0, 1, 0, 0, 2, 1, 0, 1, 5,
    4, 3, 5, 3, 2, 1, 0, 4, 0, 1, 0,
  ];
const crafts =
  "画珐琅 釉下彩 彩绘 雕刻 釉下彩 施釉 木刻 釉下彩 彩绘 雕刻 釉下彩 设色 釉上彩 釉下彩 织造 施釉 釉下彩 织造 釉上彩 彩绘 鎏金 织造 镶嵌 刺绣 镶嵌 水墨 雕刻 雕刻 雕刻 铸造 刺绣 施釉 设色 彩绘 织造 施釉".split(
    " ",
  );
let symbolsOn = false,
  labMode = 0,
  caseNo = 3,
  peerNo = 4,
  labA = 10,
  labB = 15;
const ringColors = ["#f9c474", "#e89389", "#65e3cd", "#b5a3f4", "#a9d990"];
function glyph(x, i) {
  let n = materials[i] + 4,
    u = 360 / n,
    c = pigments[x.t[0]],
    floral = "";
  for (let j = 0; j < n; j++) {
    let b = (30 / n) * 2.25;
    floral += `<g transform="rotate(${j * u})"><path d="M0 -6 Q${-b} -20 0 -36 Q${b} -20 0 -6" fill="${c}35" stroke="${c}" stroke-width="1.4"/><path d="M0 -12L0 -32M-4 -22L0 -27L4 -22" stroke="${c}" fill="none"/><circle cy="-36" r="1.4" fill="#ffe3aa"/></g>`;
  }
  return `<svg viewBox="-50 -50 100 100"><circle r="48" fill="#121c24" stroke="${c}"/><circle r="39" stroke="#e7cda965" fill="none" stroke-dasharray="1 2"/>${floral}<circle r="8" fill="${c}"/><circle r="4" fill="#0a1923"/>${motifs.map((_, k) => `<path transform="rotate(${(k * 360) / 7})" d="M-16 -40Q0 -47 16 -40" stroke="${x.t.includes(k) ? pigments[k] : "#ffffff18"}" stroke-width="4" fill="none"/>`).join("")}<path transform="rotate(${((x.lo - 25) / 1986) * 315})" d="M0 -49L-3 -39H3Z" fill="#fff6d8"/></svg>`;
}
function flipSymbols() {
  symbolsOn = !symbolsOn;
  $("flip").textContent = symbolsOn ? "看实物" : "器物基因谱";
  $("board").classList.toggle("engraved", symbolsOn);
  tiles.forEach((el, i) => {
    if (!el.querySelector(".glyph"))
      el.insertAdjacentHTML(
        "beforeend",
        '<span class="glyph">' + glyph(items[i], i) + "</span>",
      );
  });
  $("glyphHint").hidden = !symbolsOn;
  choose(pick);
}
function showLab(v) {
  labMode = v;
  $("guidance").textContent = [
    "点击彩弦，追到一件器物。虚线保留馆方的推测。",
    "横向为制作年代，色带截取断代区间，宽度不代表数量。",
    "点选节点追踪共同属性。每条线代表一件器物，交叉不代表传播。",
    "滑动对照照片，或提取边缘（左青、右橙）。按画幅对齐，含背景与纹理。",
  ][v];
  if (v < 2) {
    $("caseRail").innerHTML = cases
      .map(
        (q, k) =>
          `<button style="--tone:${ringColors[k]}" aria-pressed="${k === caseNo}" onclick="caseChange(${k})"><img loading="lazy" src="${q.img || q.o + ".jpg"}" alt="${q.n}"><span>${q.type}</span></button>`,
      )
      .join("") + `<button class="outline" onclick="topicNavigate(-1)" ${topicPage === 0 ? "disabled" : ""}>上一组</button><small>${topicPage + 1} / ${Math.ceil(topicRecords.length / topicSize)}</small><button class="outline" onclick="topicNavigate(1)" ${(topicPage + 1) * topicSize >= topicRecords.length ? "disabled" : ""}>下一组</button><input type="number" min="1" max="${Math.ceil(topicRecords.length / topicSize)}" aria-label="跳转组号" placeholder="组号" onchange="topicJump(this.value)">`;
    $("labscene").innerHTML = v ? riverLab() : chord();
    let q = cases[caseNo];
    $("labside").innerHTML =
      `<div class="labphoto"><img alt="${q.n}" src="${q.img || q.o + ".jpg"}"></div><h3>${q.n}</h3><small>${q.era}　·　${q.o}</small><p>${q.zh}</p><div class="row"><button class="outline" onclick="viewObject()">放大实物</button><button class="gold" onclick="switchExplore(4)">叠图对照</button></div>`;
  } else if (v === 2) weave();
  else reconstruct();
}
function caseChange(i) {
  caseNo = i;
  labA = items.findIndex((x) => x.core === i);
  showLab(labMode);
}
const graph = (s, h = 515) =>
  `<svg class="diagram" viewBox="0 0 800 ${h}" xmlns="http://www.w3.org/2000/svg">${s}</svg>`;
const xy = (deg, r = 190) => [
  400 + r * Math.cos((deg * Math.PI) / 180),
  255 + r * Math.sin((deg * Math.PI) / 180),
];
function chord() {
  if (topicPage > 0 || cases.some(c => c.img)) {
    return graph(cases.map((q, i) => {
      const [x, y] = xy(-90 + i * 360 / cases.length, 155);
      return `<g class="action" onclick="caseChange(${i})"><circle cx="${x}" cy="${y}" r="34" fill="#17232b" stroke="${ringColors[i]}" stroke-width="${i === caseNo ? 4 : 1}"/><image href="${q.img || q.o + ".jpg"}" x="${x-25}" y="${y-25}" width="50" height="50"/><text x="${x}" y="${y+51}" text-anchor="middle" fill="${ringColors[i]}">${q.n.slice(0, 12)}</text></g>`;
    }).join(""));
  }
  let s =
    '<g fill="none" stroke="#e8c89466"><circle cx="400" cy="255" r="192"/><circle cx="400" cy="255" r="201" stroke-width="6" stroke-dasharray="1 4"/><circle cx="400" cy="255" r="209"/><circle cx="400" cy="255" r="225" stroke-dasharray="1 9"/></g>';
  let sources = [
      "中国西邻金属器",
      "波斯银器",
      "萨珊银器",
      "叙利亚陶瓷",
      "欧洲图像",
      "中国 · 玉珠？",
      "欧美 · 金扣？",
    ],
    conn = [0, 1, 1, 2, 3, 4, 4],
    labels = "";
  sources.forEach((name, j) => {
    let i = conn[j],
      color = ringColors[i],
      a = 240 - j * 20,
      b = -60 + i * 30,
      [x, y] = xy(a),
      [tx, ty] = xy(b),
      active = caseNo === i;
    let path = (a1, b1, d) => {
      let [x1, y1] = xy(a1),
        [x2, y2] = xy(b1);
      return (
        "M" +
        x1 +
        " " +
        y1 +
        " C" +
        (x1 + 145) +
        " " +
        (255 + d) +
        " " +
        (x2 - 145) +
        " " +
        (255 + d) +
        " " +
        x2 +
        " " +
        y2
      );
    };
    let main = path(a, b, (j - 3) * -29);
    s += `<g class="action" onclick="caseChange(${i})" opacity="${active ? 1 : 0.59}"><path d="${main}" fill="none" stroke="transparent" stroke-width="24"/>`;
    for (let k = -14; k <= 14; k++) {
      s += `<path d="${path(a + k * 0.48, b - k * 0.56, (j - 3) * -29 + k * 2.7)}" stroke="${color}" stroke-width=".9" fill="none" opacity="${k === 0 ? 1 : 0.42}" ${i === 4 ? 'stroke-dasharray="4 5"' : ""}/>`;
    }
    s += `<circle r="${active ? 4 : 2.5}" fill="#fff6d7"><animateMotion dur="${4 + j * 0.36}s" repeatCount="indefinite" path="${main}"/></circle></g>`;
    let [lx, ly] = xy(a, 235);
    labels += `<g onclick="caseChange(${i})" class="action"><path d="M${xy(a - 7)} A190 190 0 0 1 ${xy(a + 7)}" stroke="${color}" fill="none" stroke-width="7"/><text x="${lx - 5}" y="${ly + 6}" text-anchor="end" fill="${color}">${name}</text></g>`;
  });
  cases.forEach((q, i) => {
    let [x, y] = xy(-60 + i * 30),
      c = ringColors[i],
      on = i === caseNo;
    labels += `<g class="action" onclick="caseChange(${i})"><clipPath id="clip${i}"><circle cx="${x}" cy="${y}" r="27"/></clipPath><circle cx="${x}" cy="${y}" r="31" fill="#101920" stroke="${c}" stroke-width="${on ? 4 : 1}"/><image href="${q.o}.jpg" x="${x - 27}" y="${y - 27}" width="54" height="54" preserveAspectRatio="xMidYMid slice" clip-path="url(#clip${i})"/><text x="${x + 52}" y="${y + 6}" fill="${c}">${q.type}</text></g>`;
  });
  return graph(s + labels);
}
function riverLab() {
  if (topicPage > 0 || cases.some(c => c.img)) {
    return graph(cases.map((q, i) => {
      const x = items.find(v => String(v.id) === String(q.id));
      return `<g class="action" onclick="caseChange(${i})"><path d="M55 ${95+i*81}H741" stroke="${ringColors[i]}" stroke-width="${i === caseNo ? 4 : 2}"/><text x="55" y="${78+i*81}" fill="${ringColors[i]}">${q.n.slice(0, 24)} · ${x.date}</text></g>`;
    }).join(""));
  }
  let start = (y) => 55 + (y - 600) * 0.49,
    s = "";
  for (let y = 600; y <= 2000; y += 200)
    s += `<path d="M${start(y)} 52v403" stroke="#fff2" stroke-dasharray="3 6"/><text x="${start(y)}" y="33" fill="#bbc5ca" text-anchor="middle">${y}</text>`;
  cases.forEach((q, i) => {
    let x = items.find((x) => x.core === i),
      p = start(x.lo),
      end = start(x.hi),
      c = ringColors[i],
      y = 95 + 81 * i;
    s += `<g class="action" onclick="caseChange(${i})"><path d="M55 ${y}H741" stroke="#ffffff15"/><rect x="30" y="${y - 37}" width="740" height="73" fill="transparent"/>`;
    for (let j = -15; j <= 15; j++) {
      let path = `M${p} ${y + j * 0.4} Q${(p + end) / 2} ${y + j * 2.3} ${end} ${y + j * 0.4}`;
      s += `<path d="${path}" fill="none" stroke="${c}" stroke-width="1.1" opacity="${i === caseNo ? 1 : 0.65}"/>`;
      if (j % 7 === 0)
        s += `<circle r="2" fill="white"><animateMotion dur="${3 + j * 0.08}s" repeatCount="indefinite" path="${path}"/></circle>`;
    }
    s += `<text x="${p + (p > 500 ? -13 : 0)}" text-anchor="${p > 500 ? "end" : "start"}" y="${y - 23}" fill="${c}">${q.type}　${q.era}</text><path d="M${p} ${y - 13}v26M${end} ${y - 13}v26" stroke="${c}" stroke-width="2"/></g>`;
  });
  return graph(s);
}
let webPick = null, railPage = 0;
const railSize = 36;
function railControls(total) {
  return `<button class="outline" onclick="railMove(-1)" ${railPage === 0 ? "disabled" : ""}>上一组</button><small>${railPage+1} / ${Math.max(1, Math.ceil(total/railSize))}</small><button class="outline" onclick="railMove(1)" ${(railPage+1)*railSize >= total ? "disabled" : ""}>下一组</button>`;
}
function railMove(delta) {
  railPage = Math.max(0, railPage + delta);
  if (labMode === 2) weave(); else reconstruct();
}
function weave() {
  let rows = items.map((x, i) => [
      x.g,
      mediaTypes[materials[i]],
      crafts[i],
      motifs[x.t[0]],
    ]),
    cols = [0, 1, 2, 3].map((k) => [...new Set(rows.map((r) => r[k]))]),
    pos = [74, 295, 506, 723],
      Y = (k, name) => 65 + (426 * cols[k].indexOf(name)) / Math.max(1, cols[k].length - 1);
  let matches = rows
    .map((r, i) => i)
    .filter((i) => !webPick || rows[i][webPick[0]] === webPick[1]);
  if (!matches.includes(labA)) labA = matches[0];
  let s = "";
  const shown = [...matches.slice(railPage * railSize, (railPage + 1) * railSize)];
  for (let i of [...shown.filter(i => i !== labA), labA]) {
    let row = rows[i],
      sel = i === labA,
      d = "M74 " + Y(0, row[0]);
    for (let j = 1; j < 4; j++) {
      let mid = (pos[j] + pos[j - 1]) / 2;
      d += ` C${mid} ${Y(j - 1, row[j - 1]) + Math.sin(i) * 22} ${mid} ${Y(j, row[j]) + Math.cos(i) * 22} ${pos[j]} ${Y(j, row[j])}`;
    }
    s += `<path stroke="${pigments[items[i].t[0]]}" stroke-width="${sel ? 4 : 1.7}" opacity="${sel ? 1 : matches.includes(i) ? 0.52 : 0.06}" d="${d}" fill="none"/>`;
    if (sel && s.endsWith("/>"))
      s += `<circle r="4" fill="#fff"><animateMotion dur="5s" path="${d}" repeatCount="indefinite"/></circle>`;
  }
  cols.forEach((col, k) => {
    s += `<text x="${pos[k]}" y="23" text-anchor="middle" fill="#eac891">${["制作地", "材质组", "工艺", "主题"][k]}</text>`;
    col.forEach((name, j) => {
      let y = Y(k, name),
        on = rows[labA][k] === name;
      s += `<g class="action" onclick="webSelect(${k},'${encodeURIComponent(name).replace(/'/g, "%27")}')"><rect x="${pos[k] - 54}" y="${y - 13}" width="108" height="26" rx="12" fill="${on ? "#deb884" : "#172a35"}" stroke="#ccb98955"/><text x="${pos[k]}" y="${y + 6}" text-anchor="middle" fill="${on ? "#10171a" : "#eee"}">${name} ${rows.filter((r) => r[k] === name).length}</text></g>`;
    });
  });
  $("labscene").innerHTML = graph(s, 520);
  $("caseRail").innerHTML =
    '<button class="outline" onclick="webPick=null;weave()">全部</button>' +
    railControls(matches.length) + shown
      .map(
        (i) =>
          `<button title="${items[i].n}" aria-pressed="${i === labA}" onclick="labA=${i};weave()"><img src="${items[i].img}" alt="${items[i].n}"></button>`,
      )
      .join("");
  $("labside").innerHTML =
    `<div class="labphoto"><img src="${items[labA].img}"></div><h3>${items[labA].n}</h3><p>${rows[labA].join(" · ")}</p><small>每件取一项代表工艺与主题，节点数字为样本件数。</small><p><button class="outline" onclick="choose(labA);openObject()">看实物</button></p>`;
}
function webSelect(k, n) {
  n = decodeURIComponent(n);
  railPage = 0;
  webPick = webPick && webPick[0] === k && webPick[1] === n ? null : [k, n];
  weave();
}
function reconstruct() {
  let a = items[labA],
    b = items[labB];
  $("labscene").innerHTML =
    `<div class="stack"><img src="${a.img}" alt="${a.n}"><img id="toplayer" src="${b.img}" alt="${b.n}"><div id="seam"></div></div><div class="row"><span>${a.n}</span><span>${b.n}</span></div><input id="slide" aria-label="划开两幅原图" type="range" min="0" max="100" value="50" oninput="splitLayer()"><div class="row"><button class="outline" onclick="blend=!blend;splitLayer()" id="blend">透明叠加</button><button class="outline" id="edges" onclick="showContours()">提取边缘</button><button class="outline" onclick="[labA,labB]=[labB,labA];reconstruct()">左右互换</button></div>`;
  $("caseRail").innerHTML = railControls(items.length) + items
    .slice(railPage * railSize, (railPage + 1) * railSize)
    .map(
      (x, j) =>
        `<button title="更换右图 · ${x.n}" ${labA === j + railPage * railSize ? "disabled" : ""} aria-pressed="${labB === j + railPage * railSize}" onclick="labB=${j + railPage * railSize};reconstruct()"><img loading="lazy" src="${x.img}" alt="${x.n}"></button>`,
    )
    .join("");
  $("labside").innerHTML =
    [a, b]
      .map(
        (x, i) =>
          `<div class="palette"><small>${i ? "右图" : "左图"} · ${x.date}</small><h3>${x.n}</h3><div id="colors${i}"></div><p>${x.t.map((k) => motifs[k]).join(" · ")}</p><a target="_blank" rel="noopener" href="${source(x)}">V&A · O${x.o}</a></div>`,
      )
      .join("") +
    "<small>取自照片中央区域的五组常见色，包含背景和光照。点下方缩略图更换右图。</small>";
  blend = false;
  splitLayer();
  document.querySelectorAll(".stack img").forEach((el, i) => {
    let sample = () => {
      let canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      let ctx = canvas.getContext("2d");
      ctx.drawImage(
        el,
        el.naturalWidth * 0.22,
        el.naturalHeight * 0.22,
        el.naturalWidth * 0.56,
        el.naturalHeight * 0.56,
        0,
        0,
        64,
        64,
      );
      let pixels = ctx.getImageData(0, 0, 64, 64).data,
        h = {};
      for (let k = 0; k < pixels.length; k += 4) {
        let key = [
          pixels[k] >> 5,
          pixels[k + 1] >> 5,
          pixels[k + 2] >> 5,
        ].join();
        let v = (h[key] ??= [0, 0, 0, 0]);
        v[0]++;
        for (let j = 1; j <= 3; j++) v[j] += pixels[k + j - 1];
      }
      let target = $("colors" + i);
      if (target && el.isConnected)
        target.innerHTML = Object.values(h)
          .sort((a, b) => b[0] - a[0])
          .slice(0, 5)
          .map((v) => {
            let rgb = v
              .slice(1)
              .map((z) => Math.round(z / v[0]))
              .join(",");
            return `<i style="background:rgb(${rgb})" title="RGB ${rgb}"></i>`;
          })
          .join("");
    };
    if (el.complete && el.naturalWidth) sample();
    else el.onload = sample;
  });
}
let blend = false;
function splitLayer() {
  let n = $("slide").value,
    e = $("toplayer");
  e.style.clipPath = blend ? "none" : "inset(0 0 0 " + n + "%)";
  e.style.opacity = blend ? n / 100 : 1;
  $("seam").hidden = blend;
  $("seam").style.left = n + "%";
  $("blend").textContent = blend ? "滑动分割" : "透明叠加";
}
function coPanel(k) {
  let group = items.filter((x) => x.t.includes(k)),
    counts = motifs
      .map((name, i) => [name, i, group.filter((x) => x.t.includes(i)).length])
      .filter((x) => x[1] !== k && x[2])
      .sort((a, b) => b[2] - a[2]);
  return (
    '<div class="co"><small>' +
    motifs[k] +
    " · 同件共现 / " +
    group.length +
    " 件</small>" +
    counts
      .map(
        ([name, i, n]) =>
          `<button title="点选突出这 ${n} 件" style="color:${extraTag === i ? "#ffd388" : ""}" onclick="both(${k},${i},this)"><span>${name}</span><i style="background:linear-gradient(to right,${pigments[i]} ${(100 * n) / group.length}%,#ffffff17 0)"></i>${n}</button>`,
      )
      .join("") +
    "</div>"
  );
}
let extraTag = -1;
function both(k, i, button) {
  extraTag = extraTag === i ? -1 : i;
  choose(fit(items[pick]) ? pick : items.findIndex(fit));
  arrange();
}
function showContours() {
  let stage = document.querySelector(".stack"),
    ox = stage.querySelector("canvas");
  if ([...stage.querySelectorAll("img")].some((el) => !el.naturalWidth)) return;
  if (ox) {
    ox.remove();
    $("edges").textContent = "提取边缘";
    return;
  }
  let canvas = document.createElement("canvas"),
    w = (canvas.width = Math.round(stage.clientWidth * 1.5)),
    h = (canvas.height = Math.round(stage.clientHeight * 1.5)),
    ct = canvas.getContext("2d", { willReadFrequently: true });
  let output = ct.createImageData(w, h),
    dst = output.data;
  for (let p = 3; p < dst.length; p += 4) dst[p] = 255;
  stage.querySelectorAll("img").forEach((im, index) => {
    let ratio = Math.min(w / im.naturalWidth, h / im.naturalHeight),
      u = Math.round(im.naturalWidth * ratio),
      v = Math.round(im.naturalHeight * ratio),
      a = Math.round((w - u) / 2),
      b = Math.round((h - v) / 2);
    ct.clearRect(0, 0, w, h);
    ct.drawImage(im, a, b, u, v);
    let data = ct.getImageData(0, 0, w, h).data,
      L = new Float32Array(w * h);
    for (let j = 0; j < L.length; j++)
      L[j] =
        data[4 * j] * 0.299 + data[4 * j + 1] * 0.587 + data[4 * j + 2] * 0.114;
    for (let y = b + 2; y < b + v - 2; y++)
      for (let x = a + 2; x < a + u - 2; x++) {
        let p = x + y * w,
          gx =
            L[p + 1 - w] +
            2 * L[p + 1] +
            L[p + 1 + w] -
            L[p - 1 - w] -
            2 * L[p - 1] -
            L[p - 1 + w],
          gy =
            L[p + w - 1] +
            2 * L[p + w] +
            L[p + w + 1] -
            L[p - w - 1] -
            2 * L[p - w] -
            L[p - w + 1],
          z = Math.max(0, Math.sqrt(gx * gx + gy * gy) - 24) * 1.35;
        dst[p * 4] += z * (index ? 1 : 0.22);
        dst[p * 4 + 1] += z * (index ? 0.47 : 1);
        dst[p * 4 + 2] += z * (index ? 0.26 : 0.95);
      }
  });
  ct.putImageData(output, 0, 0);
  stage.append(canvas);
  $("edges").textContent = "返回照片";
}
