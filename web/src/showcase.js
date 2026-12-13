import { showRelease } from "./model-release.js";
import { LESSONS } from "./yangqi-lessons.js";
import { TASKS } from "./teaching-library.js";
import { PATTERNS, FORMULAS } from "./knowledge.js";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* 1. 模型 SHA-256 指纹核验 + 真实数据规模 */
showRelease(document.getElementById("model-release"));

function setStat(id, count) {
  const el = document.getElementById("stat-" + id);
  if (!el || !Number.isSafeInteger(count)) return;
  el.textContent = count.toLocaleString("zh-CN");
}
setStat("tools", document.querySelectorAll(".dir-row").length);
setStat("lessons", Object.keys(LESSONS).length);
setStat("points", [...TASKS.values()].filter(t => t.id !== "wei").length);
setStat("patterns", Object.keys(PATTERNS).length);
setStat("formulas", Object.keys(FORMULAS).length);
fetch("./data/herbs/quality.json")
  .then(r => (r.ok ? r.json() : null))
  .then(q => {
    if (Number.isSafeInteger(q?.row_count)) {
      setStat("herbs", q.row_count);
      document.getElementById("stat-profile").textContent = q.profile === "synthetic"
        ? "条虚构样例 · 检索演练" : "条内部记录 · 许可待核";
    }
  })
  .catch(() => {});

/* 2. 顶部滚动条与首屏/正文顶栏色彩切换 */
const progressBar = document.getElementById("scroll-progress");
const headerEl = document.getElementById("cs-header");
const portalEl = document.getElementById("cs-portal");
function updateScroll() {
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const pct = Math.min(100, Math.max(0, (window.scrollY / max) * 100));
  if (progressBar) progressBar.style.width = `${pct.toFixed(2)}%`;
  const threshold = Math.max(80, (portalEl?.offsetHeight || 680) - 84);
  if (headerEl) headerEl.classList.toggle("is-scrolled", window.scrollY > threshold);
}
window.addEventListener("scroll", updateScroll, { passive: true });
window.addEventListener("resize", updateScroll, { passive: true });
updateScroll();

/* 2.1 顶栏导航丝滑流金游标 */
function initNavGlide() {
  const nav = document.getElementById("cs-nav");
  const glide = document.getElementById("cs-nav-glide");
  if (!nav || !glide) return;
  const links = [...nav.querySelectorAll("a")];
  function moveTo(link) {
    const left = link.offsetLeft;
    glide.style.width = `${link.offsetWidth}px`;
    glide.style.transform = `translateX(${left}px)`;
    glide.style.opacity = "1";
  }
  for (const link of links) {
    link.addEventListener("pointerenter", () => moveTo(link));
    link.addEventListener("focus", () => moveTo(link));
  }
  nav.addEventListener("pointerleave", () => {
    glide.style.opacity = "0";
  });
  nav.addEventListener("focusout", e => {
    if (!nav.contains(e.relatedTarget)) glide.style.opacity = "0";
  });
}
initNavGlide();

/* 2.2 底部滤镜坞弹簧流金滑块 */
function moveLensSlider(activeBtn) {
  const slider = document.getElementById("cs-lens-slider");
  if (!slider || !activeBtn) return;
  slider.style.width = `${activeBtn.offsetWidth}px`;
  slider.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
}
function syncLensSlider() {
  const active = document.querySelector(".cs-lens.is-active");
  if (active) moveLensSlider(active);
}
window.addEventListener("resize", () => requestAnimationFrame(syncLensSlider));
const lensTabsEl = document.getElementById("cs-lens-tabs");
if (lensTabsEl && "ResizeObserver" in window) {
  new ResizeObserver(() => syncLensSlider()).observe(lensTabsEl);
}
requestAnimationFrame(syncLensSlider);

/* 2.4 实时子午流注 · 按本机时钟计算当前时辰与当令经脉 */
const SHICHEN_DUTY = [
  ["子时", "足少阳胆经当令"],
  ["丑时", "足厥阴肝经当令"],
  ["寅时", "手太阴肺经当令"],
  ["卯时", "手阳明大肠经当令"],
  ["辰时", "足阳明胃经当令"],
  ["巳时", "足太阴脾经当令"],
  ["午时", "手少阴心经当令"],
  ["未时", "手太阳小肠经当令"],
  ["申时", "足太阳膀胱经当令"],
  ["酉时", "足少阴肾经当令"],
  ["戌时", "手厥阴心包经当令"],
  ["亥时", "手少阳三焦经当令"],
];
const shichenEl = document.getElementById("cs-shichen-text");
if (shichenEl) {
  const hour = new Date().getHours();
  const idx = Math.floor(((hour + 1) % 24) / 2);
  const [name, duty] = SHICHEN_DUTY[idx] || SHICHEN_DUTY[0];
  shichenEl.textContent = `${name} · ${duty}`;
}

/* 2.5 中医经典精神箴言动态轮播 */
const TCM_MOTTOS = [
  { text: "阴平阳秘 · 精神乃治", src: "《素问·生气通天论》" },
  { text: "大医精诚 · 观形循络", src: "《备急千金要方》" },
  { text: "天人相应 · 气机圆融", src: "《灵枢·岁露论》" },
  { text: "法于阴阳 · 和于术数", src: "《素问·上古天真论》" },
];
const mottoPill = document.querySelector(".cs-motto-pill");
const mottoText = document.getElementById("cs-spirit-motto");
const mottoSrc = document.getElementById("cs-spirit-src");
if (mottoPill && mottoText && mottoSrc && !reduceMotion) {
  let mIdx = 0;
  setInterval(() => {
    mIdx = (mIdx + 1) % TCM_MOTTOS.length;
    mottoPill.classList.add("is-fading");
    setTimeout(() => {
      mottoText.textContent = TCM_MOTTOS[mIdx].text;
      mottoSrc.textContent = TCM_MOTTOS[mIdx].src;
      mottoPill.classList.remove("is-fading");
    }, 340);
  }, 4600);
}

/* ==========================================================================
 * 3. 全屏宇宙星空 × 交互式中医知识星图 Canvas 引擎
 *    - 3D 视差微星背景 + 天球经纬轨道环
 *    - 真实中医知识图谱语义星点（经络/腧穴/脏腑/证型/经典方/药材）
 *    - 环绕中央星门自由排布，避开中心文字区，支持悬停高亮、拖动与点击查阅
 * ========================================================================== */
const GRAPH_NODES = [
  // 左翼 · 经络与腧穴星群（故宫青绿重彩矿物质星辉：石绿/泥金/瓷蓝/朱砂/紫檀）
  { id: "LU", label: "手太阴肺经", cat: "meridian", type: "十二正经", color: "#5ce6c4", rx: 0.14, ry: 0.28, r: 7.5, href: "lab.html#LU9", desc: "起于中焦，下络大肠，循臂内上骨下廉入寸口，主宣发肃降。", links: ["太渊 LU9", "肺 · 右降", "黄芪"] },
  { id: "LU9", label: "太渊 LU9", cat: "meridian", type: "国标经穴", color: "#f3cb74", rx: 0.22, ry: 0.19, r: 6.2, href: "lab.html#LU9", desc: "手太阴肺经原穴、脉会，位于腕前区桡骨茎突与舟状骨之间。", links: ["手太阴肺经", "临床带教台", "GB/T 12346"] },
  { id: "LI4", label: "合谷 LI4", cat: "meridian", type: "国标经穴", color: "#f3cb74", rx: 0.09, ry: 0.44, r: 5.8, href: "lab.html", desc: "手阳明大肠经原穴，位于手背第 2 掌骨桡侧中点。", links: ["手太阴肺经", "临床带教台"] },
  { id: "ST36", label: "足三里 ST36", cat: "meridian", type: "国标经穴", color: "#f3cb74", rx: 0.16, ry: 0.62, r: 6.6, href: "lab.html", desc: "足阳明胃经合穴，外膝眼下 3 寸，中焦运化要穴。", links: ["脾胃居中", "黄芪", "补中益气汤例"] },
  { id: "SP6", label: "三阴交 SP6", cat: "meridian", type: "国标经穴", color: "#5ce6c4", rx: 0.11, ry: 0.77, r: 5.8, href: "lab.html", desc: "足太阴、少阴、厥阴三阴经交会穴，内踝尖上 3 寸。", links: ["足少阴肾经", "肾阳虚"] },
  { id: "KI3", label: "太溪 KI3", cat: "meridian", type: "国标经穴", color: "#7ec8f8", rx: 0.24, ry: 0.79, r: 6.4, href: "clinic.html", desc: "足少阴肾经原穴，内踝尖与跟腱之间凹陷中。", links: ["足少阴肾经", "肾阳虚", "复诊方药"] },

  // 顶部与底部星弧 · 脏腑气机星群
  { id: "LUNG", label: "肺 · 右降", cat: "organ", type: "脏腑枢机", color: "#6ef0cf", rx: 0.36, ry: 0.16, r: 7.0, href: "yangqi.html", desc: "《素问·刺禁论》肺藏于右，主气司呼吸、主宣发肃降。", links: ["手太阴肺经", "左肝右肺", "卫气昼夜"] },
  { id: "LIVER", label: "肝 · 左升", cat: "organ", type: "脏腑枢机", color: "#6ef0cf", rx: 0.64, ry: 0.16, r: 7.0, href: "yangqi.html", desc: "《素问·刺禁论》肝生于左，主疏泄调畅全身气机升降。", links: ["左肝右肺", "脾胃居中", "人体结构"] },
  { id: "PIVOT", label: "左肝右肺", cat: "organ", type: "阳气课堂", color: "#5ce6c4", rx: 0.50, ry: 0.13, r: 7.6, href: "yangqi.html", desc: "气机圆运动纲领：肝木左升、肺金右降，脾胃居中斡旋。", links: ["肺 · 右降", "肝 · 左升", "脾胃居中"] },
  { id: "SPLEEN", label: "脾胃居中", cat: "organ", type: "中焦枢纽", color: "#f4c86a", rx: 0.37, ry: 0.82, r: 6.8, href: "structure.html", desc: "后天之本、气血生化之源，升降之枢机。", links: ["足三里 ST36", "补中益气汤例", "左肝右肺"] },
  { id: "WEIQI", label: "卫气昼夜", cat: "organ", type: "十二时辰", color: "#f4c86a", rx: 0.63, ry: 0.82, r: 6.8, href: "yangqi.html", desc: "《灵枢·卫气行》昼行阳分三阳经，夜行阴分五脏相传。", links: ["肺 · 右降", "肾阳虚", "阳气课堂"] },

  // 右翼 · 证型、经典方与药材星群
  { id: "KIDNEY_M", label: "足少阴肾经", cat: "meridian", type: "十二正经", color: "#7ec8f8", rx: 0.84, ry: 0.25, r: 7.2, href: "index.html?demo=1", desc: "起于足小趾之下，贯脊属肾络膀胱，内寓元阴元阳。", links: ["太溪 KI3", "命门 GV4", "肾阳虚"] },
  { id: "GV4", label: "命门 GV4", cat: "meridian", type: "督脉要穴", color: "#f3cb74", rx: 0.76, ry: 0.19, r: 5.8, href: "index.html?demo=1", desc: "督脉温阳枢要，位于第 2 腰椎棘突下凹陷中。", links: ["足少阴肾经", "肾阳虚"] },
  { id: "YANG_DEF", label: "肾阳虚", cat: "formula", type: "教学证型", color: "#f27c63", rx: 0.88, ry: 0.44, r: 7.6, href: "index.html?demo=1&case=kidneyYang", desc: "教学标准证型案例：畏寒肢冷、腰膝酸软、舌淡脉沉弱。", links: ["金匮肾气丸例", "太溪 KI3", "命门 GV4", "复诊对照"] },
  { id: "JINKUI", label: "金匮肾气丸例", cat: "formula", type: "经典方示例", color: "#cfa6f7", rx: 0.82, ry: 0.62, r: 6.8, href: "clinic.html", desc: "温补肾阳经典教学方例（仅作理论与组方对照，无剂量）。", links: ["肾阳虚", "肉桂 / 附子", "复诊对照"] },
  { id: "BUZHONG", label: "补中益气汤例", cat: "formula", type: "经典方示例", color: "#cfa6f7", rx: 0.77, ry: 0.78, r: 6.2, href: "herbs.html?q=%E9%BB%84%E8%8A%AA", desc: "补中升阳经典教学方例，与黄芪、升麻等目录条目双向反查。", links: ["黄芪", "脾胃居中", "足三里 ST36"] },
  { id: "HUANGQI", label: "黄芪", cat: "formula", type: "药材目录", color: "#5ce6c4", rx: 0.90, ry: 0.74, r: 6.2, href: "herbs.html?q=%E9%BB%84%E8%8A%AA", desc: "查看当前目录的行号、同名记录与校验状态。", links: ["补中益气汤例", "手太阴肺经", "足三里 ST36"] },
];

const GRAPH_EDGES = [
  ["LU", "LU9"], ["LU", "LI4"], ["LU", "LUNG"], ["LU9", "LUNG"],
  ["LUNG", "PIVOT"], ["LIVER", "PIVOT"], ["LIVER", "KIDNEY_M"],
  ["PIVOT", "GV4"], ["ST36", "SPLEEN"], ["ST36", "SP6"], ["SP6", "KI3"],
  ["SPLEEN", "KI3"], ["SPLEEN", "WEIQI"], ["WEIQI", "BUZHONG"],
  ["KIDNEY_M", "GV4"], ["KIDNEY_M", "YANG_DEF"], ["GV4", "YANG_DEF"],
  ["YANG_DEF", "JINKUI"], ["JINKUI", "BUZHONG"], ["JINKUI", "HUANGQI"],
  ["BUZHONG", "HUANGQI"], ["LU", "ST36"], ["KI3", "YANG_DEF"],
];

function initCosmosGraph() {
  const canvas = document.getElementById("cosmos-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const nodeCard = document.getElementById("cs-node-card");
  const ncType = document.getElementById("nc-type");
  const ncTitle = document.getElementById("nc-title");
  const ncDesc = document.getElementById("nc-desc");
  const ncLinks = document.getElementById("nc-links");
  const ncJump = document.getElementById("nc-jump");
  const ncClose = document.getElementById("nc-close");

  let w = 0;
  let h = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let activeLens = "all";
  let hoveredNode = null;
  let selectedNode = null;
  let draggingNode = null;

  const pointer = { x: 0, y: 0, nx: 0, ny: 0, active: false };
  const smoothMouse = { nx: 0, ny: 0 };

  // 故宫青绿星幕上的金玉微星（三层景深）
  const stars = Array.from({ length: 145 }, () => ({
    x: Math.random(),
    y: Math.random(),
    z: 0.25 + Math.random() * 0.95,
    r: 0.7 + Math.random() * 1.45,
    alpha: 0.22 + Math.random() * 0.44,
    phase: Math.random() * Math.PI * 2,
    tint: Math.random() > 0.55 ? "#f5d488" : Math.random() > 0.35 ? "#72e8ca" : "#fff7e4",
  }));

  // 缓慢上升的金玉气机微尘（清阳上升动感）
  const qiMotes = Array.from({ length: 38 }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    vy: 0.00018 + Math.random() * 0.00032,
    r: 1.2 + Math.random() * 1.9,
    gold: i % 2 === 0,
    phase: Math.random() * Math.PI * 2,
  }));

  // 知识星图运行态节点
  const nodes = GRAPH_NODES.map(n => ({
    ...n,
    x: 0,
    y: 0,
    bx: 0,
    by: 0,
    ox: 0,
    oy: 0,
    vx: 0,
    vy: 0,
    phase: Math.random() * Math.PI * 2,
  }));
  const nodeById = new Map(nodes.map(n => [n.id, n]));
  const edges = GRAPH_EDGES.map(([a, b]) => ({ a: nodeById.get(a), b: nodeById.get(b) })).filter(e => e.a && e.b);

  function layoutNodes() {
    const compact = w < 760;
    for (const n of nodes) {
      n.bx = n.rx * w;
      n.by = compact ? 74 + n.ry * (h - 160) : 64 + n.ry * (h - 128);
      if (!n.x) {
        n.x = n.bx;
        n.y = n.by;
      }
    }
  }

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    w = Math.max(1, rect.width);
    h = Math.max(1, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layoutNodes();
  }
  resize();
  window.addEventListener("resize", resize);

  const cardPos = { x: 0, y: 0, ready: false };
  const ripples = [];

  function findLinkedNode(labelText) {
    return nodes.find(n => n.label === labelText || n.label.startsWith(labelText) || labelText.startsWith(n.label));
  }

  function computeCardTarget(node) {
    const cw = nodeCard?.offsetWidth || 292;
    const ch = nodeCard?.offsetHeight || 210;
    const gap = 30;
    let tx;
    let side;
    if (w < 640) {
      tx = Math.max(12, Math.min(w - cw - 12, node.x - cw * 0.5));
      side = node.y < h * 0.5 ? "bottom" : "top";
    } else {
      // 优先向远离屏幕中央“络象经纬”的外侧展开，若靠边缘则自动翻向内侧
      const preferLeft = node.x < w * 0.5;
      const canLeft = node.x - cw - gap >= 16;
      const canRight = node.x + gap + cw <= w - 16;
      if (preferLeft) {
        if (canLeft) { tx = node.x - cw - gap; side = "left"; }
        else { tx = node.x + gap; side = "right"; }
      } else {
        if (canRight) { tx = node.x + gap; side = "right"; }
        else { tx = node.x - cw - gap; side = "left"; }
      }
    }
    tx = Math.max(16, Math.min(w - cw - 16, tx));
    let ty = w < 640
      ? (side === "bottom" ? node.y + 34 : node.y - ch - 34)
      : node.y - ch * 0.36;
    ty = Math.max(74, Math.min(h - ch - 84, ty));
    return { tx, ty, cw, ch, side };
  }

  function openNodeCard(node) {
    const wasOpen = Boolean(selectedNode && nodeCard && !nodeCard.hidden);
    selectedNode = node;
    if (!nodeCard || !node) return;
    nodeCard.style.setProperty("--node-color", node.color || "#5eead4");
    ncType.textContent = node.type;
    ncTitle.textContent = node.label;
    ncDesc.textContent = node.desc;
    ncJump.href = node.href;
    ncLinks.replaceChildren();
    for (const lk of node.links || []) {
      const targetNode = findLinkedNode(lk);
      if (targetNode && targetNode !== node) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = lk + " →";
        btn.addEventListener("click", () => openNodeCard(targetNode));
        ncLinks.append(btn);
      } else {
        const s = document.createElement("span");
        s.textContent = lk;
        ncLinks.append(s);
      }
    }
    nodeCard.hidden = false;
    nodeCard.classList.remove("is-entering");
    void nodeCard.offsetWidth;
    nodeCard.classList.add("is-entering");

    // 首次点击从该星点坐标弹性弹出；切换关联星点时则从旧位置平滑飞向新星点
    const { tx, ty } = computeCardTarget(node);
    if (!wasOpen || !cardPos.ready) {
      cardPos.x = node.x + (tx >= node.x ? 10 : -40);
      cardPos.y = node.y - 24;
      cardPos.ready = true;
    }
    if (reduceMotion) {
      cardPos.x = tx;
      cardPos.y = ty;
      nodeCard.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0)`;
    }

    // 触发星点涟漪脉冲波纹
    ripples.push({ node, start: performance.now(), color: node.color || "#5eead4" });
    if (reduceMotion) render(performance.now());
  }

  function closeNodeCard() {
    selectedNode = null;
    cardPos.ready = false;
    if (nodeCard) nodeCard.hidden = true;
    if (reduceMotion) render(performance.now());
  }
  ncClose?.addEventListener("click", closeNodeCard);

  function hitTest(px, py) {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      if (Math.hypot(px - n.x, py - n.y) <= Math.max(20, n.r + 14)) return n;
    }
    return null;
  }

  let downPos = null;
  canvas.addEventListener("pointermove", e => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = e.clientX - rect.left;
    pointer.y = e.clientY - rect.top;
    pointer.nx = (pointer.x / w - 0.5) * 2;
    pointer.ny = (pointer.y / h - 0.5) * 2;
    pointer.active = true;

    if (draggingNode) {
      draggingNode.ox = pointer.x - draggingNode.bx;
      draggingNode.oy = pointer.y - draggingNode.by;
      return;
    }
    hoveredNode = hitTest(pointer.x, pointer.y);
    canvas.style.cursor = hoveredNode ? "pointer" : "default";
  });

  canvas.addEventListener("pointerdown", e => {
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    downPos = { x: px, y: py };
    const hit = hitTest(px, py);
    if (hit) {
      draggingNode = hit;
      canvas.setPointerCapture?.(e.pointerId);
    }
  });

  canvas.addEventListener("pointerup", e => {
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const moved = downPos ? Math.hypot(px - downPos.x, py - downPos.y) : 99;
    if (draggingNode && moved < 6) {
      openNodeCard(draggingNode);
    } else if (!draggingNode && moved < 6 && selectedNode) {
      closeNodeCard();
    }
    draggingNode = null;
    downPos = null;
  });

  canvas.addEventListener("pointerleave", () => {
    pointer.active = false;
    hoveredNode = null;
    draggingNode = null;
  });

  document.querySelectorAll("[data-lens]").forEach(btn => {
    btn.addEventListener("click", () => {
      activeLens = btn.dataset.lens;
      document.querySelectorAll("[data-lens]").forEach(b => {
        const on = b === btn;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-selected", String(on));
      });
      moveLensSlider(btn);
    });
  });

  function isRelated(node, focus) {
    if (!focus) return false;
    if (node === focus) return true;
    return edges.some(e => (e.a === focus && e.b === node) || (e.b === focus && e.a === node));
  }

  let raf = 0;
  function render(now) {
    const t = now * 0.001;
    ctx.clearRect(0, 0, w, h);

    // 平滑视差跟踪
    smoothMouse.nx += ((pointer.active ? pointer.nx : 0) - smoothMouse.nx) * 0.05;
    smoothMouse.ny += ((pointer.active ? pointer.ny : 0) - smoothMouse.ny) * 0.05;

    // 1. 绘制深空微星与 3D 视差漂移
    for (const s of stars) {
      const sx = ((s.x * w - smoothMouse.nx * 26 * s.z) % w + w) % w;
      const sy = ((s.y * h - smoothMouse.ny * 18 * s.z) % h + h) % h;
      const twinkle = reduceMotion ? 0.8 : 0.55 + 0.45 * Math.sin(t * 1.4 + s.phase);
      ctx.globalAlpha = s.alpha * twinkle;
      ctx.fillStyle = s.tint;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 1.5 上升金玉气机微尘
    if (!reduceMotion) {
      for (const m of qiMotes) {
        m.y -= m.vy;
        if (m.y < -0.04) { m.y = 1.04; m.x = Math.random(); }
        const mx = m.x * w + Math.sin(t * 0.8 + m.phase) * 14 - smoothMouse.nx * 14;
        const my = m.y * h - smoothMouse.ny * 10;
        const fade = Math.sin(Math.max(0, Math.min(1, m.y)) * Math.PI);
        ctx.globalAlpha = fade * 0.56;
        ctx.fillStyle = m.gold ? "#f5d488" : "#6be4c6";
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 2. 绘制东方古天文「浑天仪 · 十二地支星轨」（鎏金星轨 + 缓慢自转时辰刻度）
    const cx = w * 0.5 - smoothMouse.nx * 10;
    const cy = h * 0.48 - smoothMouse.ny * 8;
    const baseR = Math.min(w, h) * 0.36;
    const outerR = baseR * 1.24;
    const shichen = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

    ctx.save();
    ctx.translate(cx, cy);

    // 内环鎏金线
    ctx.strokeStyle = "rgba(236, 198, 122, 0.28)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, baseR, 0, Math.PI * 2);
    ctx.stroke();

    // 青玉十二方位刻度线
    ctx.strokeStyle = "rgba(107, 228, 198, 0.30)";
    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * Math.PI * 2 + (reduceMotion ? 0 : t * 0.02);
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * (baseR - 6), Math.sin(ang) * (baseR - 6));
      ctx.lineTo(Math.cos(ang) * (baseR + 6), Math.sin(ang) * (baseR + 6));
      ctx.stroke();
    }

    // 外环旋转星轨与十二地支篆韵时辰字
    ctx.save();
    const rot = reduceMotion ? 0 : t * 0.028;
    ctx.rotate(rot);
    ctx.strokeStyle = "rgba(236, 198, 122, 0.32)";
    ctx.setLineDash([5, 11]);
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (w >= 760) {
      ctx.font = '700 12.5px "Songti SC", "STSong", "SimSun", serif';
      ctx.fillStyle = "rgba(245, 214, 146, 0.68)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2 - Math.PI / 2;
        const tx = Math.cos(ang) * (outerR + 15);
        const ty = Math.sin(ang) * (outerR + 15);
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(-rot);
        ctx.fillText(shichen[k], 0, 0);
        ctx.restore();
      }
    }
    ctx.restore();
    ctx.restore();

    // 3. 更新中医知识星点弹性物理位置
    for (const n of nodes) {
      if (n !== draggingNode) {
        n.ox *= 0.94;
        n.oy *= 0.94;
      }
      const floatX = reduceMotion ? 0 : Math.sin(t * 0.75 + n.phase) * 7;
      const floatY = reduceMotion ? 0 : Math.cos(t * 0.65 + n.phase * 1.3) * 6;
      const targetX = n.bx + n.ox + floatX - smoothMouse.nx * 16;
      const targetY = n.by + n.oy + floatY - smoothMouse.ny * 12;
      n.x += (targetX - n.x) * 0.14;
      n.y += (targetY - n.y) * 0.14;
    }

    const focus = hoveredNode || selectedNode;

    // 4. 绘制星图脉络连线与沿线金玉气脉脉冲
    for (let i = 0; i < edges.length; i++) {
      const { a, b } = edges[i];
      const matchLens = activeLens === "all" || a.cat === activeLens || b.cat === activeLens;
      const matchFocus = !focus || a === focus || b === focus;

      let alpha = 0.28;
      if (!matchLens) alpha = 0.06;
      else if (focus) alpha = matchFocus ? 0.85 : 0.08;

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = matchFocus && focus
        ? `rgba(107, 228, 198, ${alpha})`
        : `rgba(235, 198, 122, ${alpha})`;
      ctx.lineWidth = matchFocus && focus ? 1.85 : 1.05;
      ctx.stroke();

      // 沿线流金/石绿气脉微脉冲
      if (!reduceMotion && matchLens && (!focus || matchFocus)) {
        const u = (t * 0.24 + i * 0.17) % 1;
        const px = a.x + (b.x - a.x) * u;
        const py = a.y + (b.y - a.y) * u;
        ctx.beginPath();
        ctx.arc(px, py, 2.3, 0, Math.PI * 2);
        ctx.fillStyle = focus ? `rgba(255, 240, 190, 0.96)` : `rgba(243, 203, 116, 0.78)`;
        ctx.fill();
      }
    }

    // 5. 绘制知识图谱星点与象牙金清晰标签
    const showLabels = w >= 640;
    for (const n of nodes) {
      const matchLens = activeLens === "all" || n.cat === activeLens;
      const focused = isRelated(n, focus);
      const isPrimary = n === focus;
      const dim = (!matchLens) || (focus && !focused);

      // 外围宝石星辉晕染
      const glowR = isPrimary ? n.r * 3.8 : n.r * 2.5;
      const grad = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, glowR);
      grad.addColorStop(0, n.color);
      grad.addColorStop(1, "rgba(18, 52, 46, 0)");
      ctx.globalAlpha = dim ? 0.08 : isPrimary ? 0.56 : 0.34;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(n.x, n.y, glowR, 0, Math.PI * 2);
      ctx.fill();

      // 核心矿物质宝石星点（鎏金象牙边圈）
      ctx.globalAlpha = dim ? 0.24 : 1;
      ctx.fillStyle = n.color;
      ctx.beginPath();
      ctx.arc(n.x, n.y, isPrimary ? n.r + 2.2 : n.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 249, 232, 0.90)";
      ctx.lineWidth = isPrimary ? 2.2 : 1.35;
      ctx.stroke();

      if (isPrimary) {
        ctx.strokeStyle = "#f5d488";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 8, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 象牙白星点标签（带深黛青细描边，在任何光晕下都清晰锐利）
      if (showLabels && (!dim || isPrimary)) {
        ctx.font = `${isPrimary ? "700 13.5px" : "600 12px"} "PingFang SC", "Microsoft YaHei", sans-serif`;
        ctx.textAlign = "center";
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = "rgba(10, 32, 28, 0.78)";
        ctx.strokeText(n.label, n.x, n.y + n.r + 17);
        ctx.fillStyle = isPrimary ? "#fff9eb" : "rgba(251, 244, 228, 0.92)";
        ctx.fillText(n.label, n.x, n.y + n.r + 17);
      }
    }
    ctx.globalAlpha = 1;

    // 6. 绘制点击星点扩散涟漪波纹
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      const prog = (now - rp.start) / 950;
      if (prog >= 1) {
        ripples.splice(i, 1);
        continue;
      }
      const easeOut = 1 - Math.pow(1 - prog, 3);
      ctx.save();
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = (1 - prog) * 0.72;
      ctx.lineWidth = 2 * (1 - prog * 0.6);
      ctx.beginPath();
      ctx.arc(rp.node.x, rp.node.y, rp.node.r + easeOut * 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 7. 选中星点卡片动态弹性跟随 + 实时光束系绳连线
    if (selectedNode && nodeCard && !nodeCard.hidden) {
      const { tx, ty, cw, ch, side } = computeCardTarget(selectedNode);
      if (reduceMotion) {
        cardPos.x = tx;
        cardPos.y = ty;
      } else {
        cardPos.x += (tx - cardPos.x) * 0.16;
        cardPos.y += (ty - cardPos.y) * 0.16;
      }
      nodeCard.style.transform = `translate3d(${cardPos.x.toFixed(1)}px, ${cardPos.y.toFixed(1)}px, 0)`;

      // 计算系绳落点（吸附到卡片面向星点的一侧边缘）
      let ax = cardPos.x;
      let ay = Math.max(cardPos.y + 24, Math.min(cardPos.y + ch - 24, selectedNode.y));
      if (side === "left") ax = cardPos.x + cw;
      else if (side === "right") ax = cardPos.x;
      else {
        ax = Math.max(cardPos.x + 24, Math.min(cardPos.x + cw - 24, selectedNode.x));
        ay = side === "bottom" ? cardPos.y : cardPos.y + ch;
      }

      // 柔和弯折光束系绳（从星点直连卡片锚点）
      const mx = selectedNode.x + (ax - selectedNode.x) * 0.45;
      const my = selectedNode.y;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(selectedNode.x, selectedNode.y);
      ctx.quadraticCurveTo(mx, my, ax, ay);
      ctx.strokeStyle = selectedNode.color || "#5eead4";
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = reduceMotion ? 0 : -t * 28;
      ctx.stroke();
      ctx.setLineDash([]);

      // 卡片边缘发光锚点
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = selectedNode.color || "#5eead4";
      ctx.beginPath();
      ctx.arc(ax, ay, 3.6, 0, Math.PI * 2);
      ctx.fill();

      // 沿系绳流向卡片的动态星火
      if (!reduceMotion) {
        const u = (t * 0.85) % 1;
        const inv = 1 - u;
        const sx = inv * inv * selectedNode.x + 2 * inv * u * mx + u * u * ax;
        const sy = inv * inv * selectedNode.y + 2 * inv * u * my + u * u * ay;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (!reduceMotion) {
      raf = requestAnimationFrame(render);
    }
  }

  raf = requestAnimationFrame(render);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else if (!reduceMotion) raf = requestAnimationFrame(render);
  });
}
initCosmosGraph();

/* 4. 模块目录分类筛选 */
const filterTabs = [...document.querySelectorAll(".cs-filter-tabs button")];
const dirRows = [...document.querySelectorAll(".dir-row")];
filterTabs.forEach(tab => {
  tab.addEventListener("click", () => {
    const cat = tab.dataset.filter;
    filterTabs.forEach(t => t.setAttribute("aria-selected", String(t === tab)));
    dirRows.forEach(row => {
      row.hidden = !(cat === "all" || row.dataset.cat === cat);
    });
  });
});

/* 5. 四步课堂闭环：光轨时间轴 */
const LOOP_STAGES = [
  {
    kicker: "STEP 01 · 教师端三维局灶标定",
    heading: "按体表与经脉选定局灶示教点，一键进入学生视口",
    desc: "依托 390 条结构化备课素材与 361 条 GB/T 12346 经穴出处，带教教师在三维解剖实体上标定示教点并附经典条文，无需手绘平面示意图。",
    val: "390",
    label: "条结构化三维备课素材",
    href: "lab.html",
    cta: "进入临床带教台",
  },
  {
    kicker: "STEP 02 · 学生换视角空间记忆复点",
    heading: "隐藏教师示教标，自由旋转体表完成空间转换评测",
    desc: "学生在不同视角下于 3D 人体体表独立复点，系统计算空间记忆与视角转换相对偏差并对照 361 条十四经国标出处（临床取穴准度基准待针灸教师先审十四经代表穴后确立）。",
    val: "361",
    label: "条十四经国标经穴出处核对",
    href: "lab.html#LU9",
    cta: "体验换视角复点",
  },
  {
    kicker: "STEP 03 · 复诊教学演练（假设病例 · 无剂量）",
    heading: "基于假设/脱敏教学病例并排演练四诊演变与药味增删",
    desc: "辅助辨证思辨演练：将假设病例初诊与复诊状态并排拆解，联动本地目录原行号校验；草稿区已移除剂量输入，严守非 EMR 与非处方辅助边界。",
    val: "10",
    label: "首经典教学方剂示例对照",
    href: "clinic.html",
    cta: "打开复诊教学演练",
  },
  {
    kicker: "STEP 04 · 班级点穴 CSV 汇总与薄弱项诊断",
    heading: "纯本地零上传汇总课堂偏差，驱动精准讲评复盘",
    desc: "导入学生本地导出的考核记录 CSV，自动识别班级高频偏离穴位并生成教学复盘视图，同时支持 101 列教研对照实验契约导出。",
    val: "101",
    label: "列教学对照研究数据契约",
    href: "teacher.html#pilot",
    cta: "打开教师备课与讲评端",
  },
];

const loopNodes = [...document.querySelectorAll(".loop-node")];
const loopRailFill = document.getElementById("loop-rail-fill");
const loopPanel = document.getElementById("loop-stage-panel");
function setLoopStage(idx) {
  const s = LOOP_STAGES[idx];
  if (!s) return;
  loopNodes.forEach((n, i) => {
    const on = i === idx;
    n.classList.toggle("is-active", on);
    n.setAttribute("aria-selected", String(on));
  });
  if (loopRailFill) loopRailFill.style.width = `${((idx + 1) / LOOP_STAGES.length) * 100}%`;
  if (!loopPanel) return;
  loopPanel.classList.add("is-switching");
  setTimeout(() => {
    document.getElementById("loop-kicker").textContent = s.kicker;
    document.getElementById("loop-heading").textContent = s.heading;
    document.getElementById("loop-desc").textContent = s.desc;
    document.getElementById("loop-metric-val").textContent = s.val;
    document.getElementById("loop-metric-label").textContent = s.label;
    document.getElementById("loop-cta").href = s.href;
    document.getElementById("loop-cta-text").textContent = s.cta;
    loopPanel.classList.remove("is-switching");
  }, 120);
}
loopNodes.forEach(node => {
  node.addEventListener("click", () => setLoopStage(Number(node.dataset.loop)));
});

/* 6. 滚动显隐 */
const revealEls = document.querySelectorAll(".cs-reveal-band");
if (reduceMotion || !("IntersectionObserver" in window)) {
  revealEls.forEach(el => el.classList.add("is-in"));
} else {
  revealEls.forEach(el => el.classList.add("cs-reveal"));
  const io = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.08 },
  );
  revealEls.forEach(el => io.observe(el));
}
