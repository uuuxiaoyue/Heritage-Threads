const $ = (id) => document.getElementById(id),
  M = [
    "V&A",
    "卢浮宫",
    "北京故宫",
    "大都会",
    "京都国立",
    "台北故宫",
    "澳大利亚国博",
    "正仓院",
  ],
  K = ["丝织", "其他纤维", "陶瓷", "金属", "玻璃玉石等", "其他", "未标明"],
  C = [
    "#f4ae65",
    "#e98086",
    "#57d5c8",
    "#f6dc88",
    "#87b3f8",
    "#ac92ec",
    "#83939f",
  ],
  F = [
    [
      5,
      130981,
      "青釉莲花尊",
      "北朝",
      "一层层莲瓣从器腹翻起。样表的材质栏却是空的。试试定位，看看同馆还有多少记录缺少材质。",
    ],
    [
      1,
      491359,
      "牡丹纹织物",
      "17 世纪初",
      "花叶间绣入金线。英文材质同时提到丝与金，按本图的归类顺序，这件织物落在丝织组。",
    ],
    [
      12,
      401221,
      "鸟纹织物",
      "约 500–599 年",
      "一只鸟被织进亚麻与羊毛之间。沿着粉色线束，看看哪些馆也记录了这类纤维。",
    ],
    [
      29,
      136178,
      "攀岩龙",
      "元代",
      "这件龙形小雕刻的材质写作 amber（琥珀），在图中归入玻璃玉石等一组。",
    ],
    [
      28,
      131009,
      "蓝料彩山水图碗",
      "清雍正",
      "图中的山水沿碗壁展开。材质字段未填，图中保留了这处空白。",
    ],
    [
      8,
      492551,
      "圣约瑟裹尸布",
      "10 世纪",
      "看边缘反复出现的图案。它和牡丹纹织物相隔数百年，材质记录里都出现了 silk。",
    ],
  ];
for (let i = 0; i < 8; i++)
  $("mark").innerHTML +=
    '<ellipse cx="18" cy="20" rx="7" ry="16" fill="none" stroke="#edc38c" stroke-width=".85" transform="rotate(' +
    i * 22.5 +
    ' 18 20)"/>';
let D = [],
  a = -1,
  b = -1,
  f = 0,
  sel = [],
  ac,
  match,
  n,
  buttons = [];
const cv = document.querySelector("canvas"),
  ctx = cv.getContext("2d"),
  count = (x) => x.toLocaleString("en-US");
let mode = 0,
  run = !matchMedia("(prefers-reduced-motion: reduce)").matches,
  clock = 0,
  last = 0,
  tracks = [],
  probe = null;
const fx = $("motion"),
  g = fx.getContext("2d"),
  tau = Math.PI * 2,
  css = ["八馆藏珍，共绽一花", "一线一物，织见八馆", "时间流过，器物留下"],
  tips = [
    "每瓣一馆，彩弧表示馆内已分组藏品的材质占比。点花瓣选馆，再点材质筛选。",
    "点选馆名或材质，看看同一种材料在哪些馆藏里相遇。",
    "每 200 年一段，河流厚度表示件数，筛选后纵向自适应。轻触查看起始年分布。",
  ];
function switchTo(i) {
  mode = i;
  document
    .querySelectorAll("#views button")
    .forEach((e, j) => e.setAttribute("aria-pressed", j === i));
  document.querySelector("#overview h1").textContent = css[i];
  document.querySelector("#overview .lead p").textContent = tips[i];
  draw();
  if (run && i !== 0)
    cv.animate(
      [
        {
          opacity: 0.1,
          transform: "scale(.95)",
        },
        { opacity: 1, transform: "none" },
      ],
      { duration: 720, easing: "ease-out" },
    );
}
function pause() {
  $("pause").textContent = run ? "Ⅱ　暂停" : "▷　播放";
}
$("pause").onclick = () => {
  run = !run;
  pause();
};
pause();
document
  .querySelectorAll("#views button")
  .forEach((e, i) => (e.onclick = () => switchTo(i)));
function frame(t) {
  if (run && mode !== 0 && !$("overview").hidden && t - last > 24) {
    clock += Math.min(t - last, 60) * 0.001;
    last = t;
    g.clearRect(0, 0, fx.width, fx.height);
    tracks.forEach((fn) => fn(clock));
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
function dot(x, y, c, r = 1) {
  g.fillStyle = c;
  g.globalAlpha = 0.18;
  g.beginPath();
  g.arc(x, y, r * 3.3, 0, tau);
  g.fill();
  g.globalAlpha = 0.96;
  g.beginPath();
  g.arc(x, y, r, 0, tau);
  g.fill();
  g.globalAlpha = 1;
}
// Rebuild intricate embroidery only for a new filter or canvas size.
let paintFlower = null, rotationAngle = 0;
function setRotation(radians) {
  rotationAngle = radians;
  if (mode === 0) paintFlower?.();
}
function polar(w, h) {
  const cache = document.createElement("canvas");
  cache.width = cv.width;
  cache.height = cv.height;
  const ink = cache.getContext("2d");
  ink.scale(cache.width / w, cache.height / h);
  const x = w / 2,
    y = h / 2,
    r = Math.min(h * 0.46, w * (w < 510 ? 0.46 : 0.34)),
    step = tau / 8;
  ink.save();
  ink.translate(x, y);
  ink.scale(r, r);
  function ring(rad, col, l = 0.002, start = 0, end = tau) {
    ink.strokeStyle = col;
    ink.lineWidth = l;
    ink.beginPath();
    ink.arc(0, 0, rad, start, end);
    ink.stroke();
  }
  for (let z of [0.232, 0.255, 0.815, 0.837, 0.942, 0.956, 1])
    ring(z, "#cca76f99");
  for (let i = 0; i < 160; i++)
    ring(
      i % 5 ? 0.977 : 0.986,
      "#e9ce97a8",
      i % 5 ? 0.012 : 0.029,
      (i * tau) / 160,
      (i * tau) / 160 + 0.003,
    );
  for (let j = 0; j < 12; j++) {
    ink.beginPath();
    for (let i = 0; i <= 1000; i++) {
      let u = (i * tau) / 1000,
        rr = 0.89 + 0.042 * Math.cos(32 * u + j * 0.3);
      ink.lineTo(rr * Math.cos(u), rr * Math.sin(u));
    }
    ink.strokeStyle = "#deb87955";
    ink.lineWidth = 0.002;
    ink.stroke();
  }
  M.forEach((name, i) => {
    let phi = step * i - Math.PI / 2,
      rows = D.filter(row => row[0] === i && row[1] >= 0).sort((x,y) => x[1]-y[1]);
    ink.save();
    ink.rotate(phi);
    ink.globalAlpha = a < 0 || a === i ? 1 : 0.17;
    let u = -step / 2 + 0.02;
    K.forEach((_, k) => {
      let angle =
        ((step - 0.04) * rows.filter((row) => row[1] === k).length) /
        rows.length;
      if (angle)
        ring(0.802, b < 0 || b === k ? C[k] : "#29343d", 0.023, u, u + angle);
      u += angle;
    });
    for (let j = 0; j < 150; j++) {
      let q = (j + 0.5) / 150,
        k = rows[Math.floor(q * rows.length)][1],
        ang = (q - 0.5) * (step - 0.05);
      ink.beginPath();
      ink.moveTo(0.255 * Math.cos(ang), 0.255 * Math.sin(ang));
      ink.bezierCurveTo(
        0.37,
        ang * 1.14,
        0.61,
        ang * 0.94,
        0.77 * Math.cos(ang * 0.64),
        ang * 0.51,
      );
      ink.bezierCurveTo(0.68, -ang * 0.18, 0.5, -ang * 0.41, 0.255, ang * 0.19);
      ink.lineWidth = 0.0027;
      ink.strokeStyle = C[k] + (b < 0 || b === k ? "85" : "09");
      ink.stroke();
    }
    for (let s of [-1, 1]) {
      ink.beginPath();
      ink.moveTo(0.24, 0);
      ink.bezierCurveTo(0.46, 0.32 * s, 0.66, 0.23 * s, 0.785, 0);
      ink.strokeStyle = "#f4d19cb0";
      ink.lineWidth = 0.003;
      ink.stroke();
    }
    ink.restore();
  });
  ink.restore();
  paintFlower = () => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotationAngle);
    ctx.drawImage(cache, -x, -y, w, h);
    ctx.restore();
    ctx.fillStyle = "#f5d6a1";
    ctx.textAlign = "center";
    ctx.font = Math.max(13, Math.round(r * 0.14)) + "px Georgia";
    ctx.fillText(count(sel.length), x, y + 3);
    if (r > 92) {
      ctx.font = "12px sans-serif";
      ctx.fillText("件 藏 品", x, y + 20);
    }
  };
  paintFlower();
  probe = (px, py) => {
    const distance = Math.hypot(px-x, py-y);
    if (distance < 0.25*r || distance > r) return;
    const local = Math.atan2(py-y, px-x) - rotationAngle + Math.PI/2 + step/2;
    const i = Math.floor(((local % tau + tau) % tau) / step);
    return [M[i] + " · " + count(D.filter(v => v[0] === i && (b < 0 || b === v[1])).length) + " 件", i];
  };
}
function river(w, h) {
  let left = w < 510 ? 9 : Math.min(120, w * 0.17),
    width = w - 2 * left,
    cy = h * 0.49,
    rows = Array.from({ length: 29 }, () => Array(K.length + 1).fill(0)),
    n = 0;
  sel.forEach((v) => {
    if (v[6] != null) {
      rows[Math.floor((v[6] + 3600) / 200)][v[1] < 0 ? K.length : v[1]]++;
      n++;
    }
  });
  let sums = rows.map((row) => row.reduce((a, b) => a + b, 0)),
    max = Math.max(1, ...sums),
    sc = (h * 0.69) / max,
    dx = width / 28;
  function point(p, k) {
    let i = Math.min(27, Math.floor(p)),
      q = (1 - Math.cos(Math.PI * (p - i))) / 2;
    let v = (j) => rows[j].slice(0, k).reduce((a, b) => a + b, 0) - sums[j] / 2;
    return cy + sc * (v(i) * (1 - q) + v(i + 1) * q);
  }
  ctx.textAlign = "center";
  ctx.font = "12px sans-serif";
  ctx.fillStyle = "#b5c4ca";
  for (let i = 0; i <= 28; i += w < 600 ? 8 : 4) {
    let x = left + i * dx,
      yr = i * 200 - 3600;
    ctx.fillRect(x, 38, 0.4, h - 87);
    ctx.fillText(
      yr <= 0 ? "前" + (1 - yr) : yr,
      x < 30 ? 30 : Math.min(x, w - 22),
      h - 26,
    );
  }
  ctx.fillText(
    "起始年可用 " + count(n) + " 件   ·   缺失 " + (sel.length - n) + " 件",
    w / 2,
    18,
  );
  [...K, null].forEach((_, k) => {
    const color = C[k] ?? "#76838c";
    ctx.fillStyle = color + "ac";
    ctx.beginPath();
    for (let i = 0; i <= 560; i++)
      ctx.lineTo(left + (i * dx) / 20, point(i / 20, k));
    for (let i = 560; i >= 0; i--)
      ctx.lineTo(left + (i * dx) / 20, point(i / 20, k + 1));
    ctx.closePath();
    ctx.fill();
    for (let j = 0; j < 16; j++) {
      let q = j / 16;
      ctx.beginPath();
      for (let i = 0; i <= 560; i++) {
        let p = i / 20,
          v = point(p, k),
          diff = point(p, k + 1) - v;
        if (diff < 0.2) ctx.moveTo(left + p * dx, v);
        else ctx.lineTo(left + p * dx, v + diff * q);
      }
      ctx.strokeStyle = color + "85";
      ctx.lineWidth = 0.65;
      ctx.stroke();
      tracks.push((t) => {
        let p = ((t * (0.033 + j * 0.00075) + j * 0.618 + k * 0.1) % 1) * 28,
          v = point(p, k),
          diff = point(p, k + 1) - v;
        if (diff > 1) dot(left + p * dx, v + q * diff, "#fffdeb", 1.1);
      });
    }
  });
  let year = (v) => (v <= 0 ? "前" + (1 - v) : v);
  probe = (px, py) => {
    let i = Math.round((px - left) / dx);
    if (i < 0 || i > 28) return;
    let z = i * 200 - 3600;
    return [
      year(z) +
        " – " +
        year(z + 199) +
        " 年 · " +
        sums[i] +
        " 件" +
        rows[i].map((v, k) => (v ? "\n" + (K[k] ?? "仅计年代") + "　" + v : "")).join(""),
    ];
  };
}
function inspect(ev, click) {
  if (!probe) return;
  let hit = probe(ev.offsetX, ev.offsetY),
    el = $("hint");
  el.hidden = !hit;
  if (!hit) return;
  el.textContent = hit[0];
  el.style.left =
    Math.max(0, Math.min(cv.clientWidth - el.offsetWidth, ev.offsetX + 8)) +
    "px";
  el.style.top = Math.max(0, ev.offsetY - el.offsetHeight - 5) + "px";
  if (click && mode === 0) {
    a = a === hit[1] ? -1 : hit[1];
    draw();
  }
}
cv.onpointermove = (e) => inspect(e, false);
cv.onclick = (e) => inspect(e, true);
cv.onpointerleave = () => ($("hint").hidden = true);

function draw() {
  $("chart").dataset.mode = mode;
  tracks = [];
  paintFlower = null;
  probe = null;
  $("hint").hidden = true;

  let w = cv.clientWidth,
    h = cv.clientHeight,
    d = 2,
    L = w < 510 ? 89 : Math.min(139, w * 0.19),
    R = w - (w < 510 ? 90 : Math.min(131, w * 0.19));
  fx.width = w * d;
  fx.height = h * d;
  g.scale(d, d);
  cv.width = w * d;
  cv.height = h * d;
  ctx.scale(d, d);
  let y = (i, j) => 26 + (i * (h - 52)) / ((j ? K : M).length - 1),
    val = (j, i) =>
      D.filter((r) => r[j] == i && ((j ? a : b) < 0 || r[1 - j] == (j ? a : b)))
        .length;
  buttons.forEach(([el, j, i]) => {
    let k = j ? b : a;
    el.style.top = y(i, j) - 21 + "px";
    el.className =
      "node " +
      (j ? "right " : "") +
      (k === i ? "active" : k >= 0 ? "dim" : "");
    el.lastChild.textContent = count(val(j, i));
  });
  sel = D.filter((r) => (a < 0 || r[0] == a) && (b < 0 || r[1] == b));
  const scope = $("materialScope");
  if (scope) {
    const grouped = sel.filter(r => r[1] >= 0).length;
    scope.textContent = mode === 2
      ? "按起始年统计 · 灰色仅计年代，不作材质归类"
      : count(grouped) + " 件有材质分组" + (grouped < sel.length ? " · 另 " + count(sel.length-grouped) + " 件仅计馆藏" : "");
  }
  $("summary").innerHTML =
    (M[a] || "全部馆藏") +
    (b < 0 ? "" : " × " + K[b]) +
    "　<strong>" +
    count(sel.length) +
    "</strong> 件";
  if (mode === 0) return polar(w, h);
  if (mode === 2) return river(w, h);
  const linked = D.filter(r => r[1] >= 0);
  let idx = [M.map(() => 0), K.map(() => 0)],
    size = [M, K].map((arr, j) =>
      arr.map((_, i) => linked.filter((r) => r[j] == i).length),
    );
  function span(j, i) {
    return Math.min(43, Math.sqrt(size[j][i]) * 0.85 + 1);
  }
  function pos(i, j) {
    return y(i, j) + ((idx[j][i]++ + 0.5) / size[j][i] - 0.5) * span(j, i);
  }
  let paths = linked.map(([i, k], t) => [pos(i, 0), pos(k, 1), i, k, t]).sort(
    (p, q) => +selMatch(p) - +selMatch(q),
  );
  function selMatch([x, z, i, k]) {
    return (a < 0 || a === i) && (b < 0 || b === k);
  }
  ctx.globalCompositeOperation = "lighter";
  for (let p of paths) {
    let [x, z, i, k, t] = p,
      ok = selMatch(p),
      u = R - L,
      r = Math.sin(t * 32.773),
      v = Math.cos(t * 74.321);
    ctx.strokeStyle = C[k];
    ctx.globalAlpha = ok
      ? Math.min(
          0.76,
          0.026 + 0.65 / Math.sqrt(size[0][i]) + (sel.length < 50 ? 0.42 : 0),
        )
      : 0.002;
    ctx.lineWidth = ok && sel.length < 50 ? 1.6 : 0.75;
    if (ok && (sel.length < 90 || t % Math.ceil(sel.length / 95) === 0))
      tracks.push((time) => {
        let q = (time * (0.12 + 0.04 * r) + t * 0.618) % 1,
          j = 1 - q,
          A = 3 * j * j * q,
          B = 3 * j * q * q;
        dot(
          L + u * (A * (0.39 + 0.28 * r) + B * (0.61 - 0.27 * v) + q * q * q),
          x * j * j * j + A * (x + v * 59) + B * (z + r * 59) + z * q * q * q,
          C[k],
          1.35,
        );
      });
    ctx.beginPath();
    ctx.moveTo(L, x);
    ctx.bezierCurveTo(
      L + u * (0.39 + 0.28 * r),
      x + v * 59,
      R - u * (0.39 + 0.27 * v),
      z + r * 59,
      R,
      z,
    );
    ctx.stroke();
  }
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  size.forEach((arr, j) =>
    arr.forEach((s, i) => {
      let l = span(j, i);
      ctx.fillStyle = j ? C[i] : "#dfc7a1";
      ctx.fillRect(j ? R : L - 3, y(i, j) - l / 2, 3, l);
    }),
  );
}
function feature(i) {
  f = i;
  let [pic, id, title, year, note] = F[i],
    r = D.find((x) => x[2] == id);
  $("pic").src = pic + ".jpg";
  $("pic").alt = title;
  $("name").textContent = title;
  $("meta").textContent = M[r[0]] + "　·　" + year + "　 /　" + id;
  $("note").textContent = note;
  [...$("dots").children].forEach(
    (el, k) => (el.className = i === k ? "on" : ""),
  );
}
function play() {
  ac ??= new AudioContext();
  ac.resume();
  K.forEach((_, k) => {
    let len = sel.filter((x) => x[1] === k).length;
    if (!len || k >= 7) return;
    let o = ac.createOscillator(),
      g = ac.createGain(),
      t = ac.currentTime + 0.23 * k;
    o.frequency.value = [293.66, 330, 392, 440, 493.88, 587.33, 660][k];
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(
      0.04 + 0.15 * Math.sqrt(len / sel.length),
      t + 0.02,
    );
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + 1.5);
    let el = buttons[8 + k][0];
    setTimeout(
      () => el.animate([{ color: C[k], transform: "scale(1.1)" }, {}], 600),
      230 * k,
    );
  });
}
function lookup() {
  match = sel.filter((r) =>
    (r.slice(2).join(" ") + (items.find((q) => q.id == r[2])?.n || ""))
      .toLowerCase()
      .includes($("search").value.toLowerCase()),
  );
  n = 0;
  $("total").textContent = count(match.length) + " 条记录";
  $("list").replaceChildren();
  moreRows();
}
function moreRows() {
  for (let [i, k, id, cn, s, en, yr] of match.slice(n, n + 35)) {
    let el = document.createElement("article");
    el.textContent = (!cn || cn === "——" ? en : cn) || "未题名";
    let sm = document.createElement("small");
    sm.textContent =
      M[i] +
      " · " +
      id +
      "　" +
      en +
      "　/　" +
      s +
      "　·　起始年 " +
      (yr ?? "未知");
    el.append(sm);
    let index = items.findIndex((q) => q.id == id);
    if (index >= 0) {
      let btn = document.createElement("button");
      btn.className = "outline";
      btn.textContent = "互鉴 · " + items[index].n;
      btn.onclick = () => {
        $("records").close();
        enterAtlas();
        switchExplore(0);
        choose(index);
        arrange();
      };
      el.append(btn);
    }
    $("list").append(el);
  }
  n += 35;
  $("more").hidden = n >= match.length;
}
Promise.all(
  ["data.json", "objects.json"].map((url) => fetch(url).then((r) => r.json())),
).then(async ([data, rows]) => {
  D = data.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  [M, K].forEach((arr, j) =>
    arr.forEach((str, i) => {
      let el = document.createElement("button");
      el.innerHTML =
        str +
        (j ? '<span class="bar" style="background:' + C[i] + '"></span>' : "") +
        "<i></i>";
      el.onclick = () => {
        if (j) b = b === i ? -1 : i;
        else a = a === i ? -1 : i;
        draw();
      };
      $("chart").append(el);
      buttons.push([el, j, i]);
    }),
  );
  F.forEach((x, i) => {
    let e = document.createElement("button");
    e.ariaLabel = x[2];
    e.innerHTML = "<i></i>";
    e.onclick = () => feature(i);
    $("dots").append(e);
  });
  $("next").onclick = () => feature((f + 1) % F.length);
  $("locate").onclick = () => {
    [a, b] = D.find((r) => r[2] == F[f][1]);
    draw();
    $("chart").scrollIntoView({ block: "center", behavior: "smooth" });
  };
  $("reset").onclick = () => {
    a = b = -1;
    draw();
  };
  $("open").onclick = () => {
    $("search").value = "";
    lookup();
    $("records").showModal();
  };
  $("search").oninput = lookup;
  $("more").onclick = moreRows;
  $("audio").onclick = play;
  feature(0);
  enterAtlas();
  const records = await loadExhibitionRecords(rows);
  setupAtlas(records.map((x) => ({ ...x, core: cases.findIndex((q) => String(q.id) === String(x.id)) })));
  window.dispatchEvent(new Event("heritage:ready"));
  window.onresize = () => {
    if (!$("overview").hidden) draw();
  };
}).catch((error) => {
  $("allcount").textContent = error.message;
  $("guidance").textContent = error.message;
});
