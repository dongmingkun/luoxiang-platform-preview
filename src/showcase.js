import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { showRelease, readRelease, verifiedAssets, canLoad } from "./model-release.js";
import { createBodySurface } from "./body-paths.js";
import { createMeridianSystem } from "./meridians.js?v=20261127inspect";
import { LESSONS } from "./yangqi-lessons.js";
import { TASKS } from "./teaching-library.js";
import { PATTERNS, FORMULAS } from "./knowledge.js";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ==========================================================================
 * 1. 模型完整性 SHA-256 指纹核验 + 真实数据计数
 * ========================================================================== */
showRelease(document.getElementById("model-release"));

const statTargets = new Map();
function registerStat(id, count) {
  const el = document.getElementById("stat-" + id);
  if (!el || !Number.isSafeInteger(count)) return;
  statTargets.set(el, count);
  el.textContent = count.toLocaleString("zh-CN");
}
registerStat("tools", document.querySelectorAll(".dir-row").length);
registerStat("lessons", Object.keys(LESSONS).length);
registerStat("points", [...TASKS.values()].filter(t => t.id !== "wei").length);
registerStat("patterns", Object.keys(PATTERNS).length);
registerStat("formulas", Object.keys(FORMULAS).length);
fetch("./data/herbs/quality.json")
  .then(r => (r.ok ? r.json() : null))
  .then(q => {
    if (Number.isSafeInteger(q?.row_count)) registerStat("herbs", q.row_count);
  })
  .catch(() => {});

/* 顶部进度条 & 导航滚动态 */
const progressBar = document.getElementById("scroll-progress");
const headerEl = document.getElementById("ex-header");
function onScroll() {
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const pct = Math.min(100, Math.max(0, (window.scrollY / max) * 100));
  if (progressBar) progressBar.style.width = `${pct.toFixed(2)}%`;
  if (headerEl) headerEl.classList.toggle("is-scrolled", window.scrollY > 24);
}
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

/* 背景景深大字鼠标细微视差 */
const heroSec = document.getElementById("ex-hero");
const backdropWord = document.getElementById("ex-backdrop-word");
if (heroSec && backdropWord && !reduceMotion) {
  heroSec.addEventListener("pointermove", e => {
    const r = heroSec.getBoundingClientRect();
    const dx = ((e.clientX - r.left) / r.width - 0.5) * -18;
    const dy = ((e.clientY - r.top) / r.height - 0.5) * -12;
    backdropWord.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
  });
}

/* ==========================================================================
 * 2. 首屏实时 Three.js 3D 人体解剖与十四经流注展厅雕塑
 * ========================================================================== */
const ORGAN_STYLE = {
  Brain: ["#7b62a8", [-0.28, 0.10, 0.14]],
  Trachea: ["#4aa39a", [0.16, 0.10, 0.08]],
  Airways: ["#328a86", [0.18, 0.14, 0.06]],
  Lungs: ["#3d9990", [0.34, 0.04, 0.10]],
  Heart: ["#c74b44", [-0.36, 0.08, 0.12]],
  Liver: ["#a96e3b", [-0.40, 0.09, 0.04]],
  Stomach: ["#ce814e", [0.38, 0.13, 0.04]],
  Spleen: ["#a64f80", [0.42, 0.04, -0.09]],
  Pancreas: ["#bf963a", [0.32, 0.16, -0.12]],
  Gallbladder: ["#5d8b46", [-0.34, 0.18, -0.14]],
  Kidneys: ["#4376ba", [-0.32, -0.08, -0.13]],
  LargeIntestine: ["#996852", [-0.32, 0.16, -0.24]],
  SmallIntestine: ["#bc7c58", [0.32, 0.18, -0.22]],
  Bladder: ["#3f8ea8", [0.20, 0.10, -0.32]],
};

function initHero3D() {
  const stage = document.getElementById("hero-3d-stage");
  const loaderEl = document.getElementById("hero-3d-loader");
  const loaderText = document.getElementById("hero-3d-loader-text");
  if (!stage) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    if (loaderText) loaderText.textContent = "当前浏览器未开启 WebGL";
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  camera.position.set(0.35, 0.96, 3.65);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.enableZoom = false; // 保留页面自然纵滚体验，专注 360° 拖动旋转
  controls.autoRotate = !reduceMotion;
  controls.autoRotateSpeed = 0.72;
  controls.minPolarAngle = Math.PI * 0.24;
  controls.maxPolarAngle = Math.PI * 0.76;
  controls.target.set(0, 0.88, 0);

  // 展厅柔光布光（适配温润宣纸底色）
  scene.add(new THREE.HemisphereLight(0xfffdf7, 0x6b7c74, 2.15));
  const key = new THREE.DirectionalLight(0xfffaf0, 2.35);
  key.position.set(2.4, 4.2, 4.6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x7cc8b8, 1.35);
  rim.position.set(-3.2, 2.2, -3.0);
  scene.add(rim);

  // 展厅地面精密同心圆刻度底座
  const plinth = new THREE.Group();
  const ringMatOuter = new THREE.LineBasicMaterial({ color: 0x121614, transparent: true, opacity: 0.16 });
  const ringMatInner = new THREE.LineBasicMaterial({ color: 0xb83b2a, transparent: true, opacity: 0.28 });
  function makeCircle(radius, mat, seg = 96) {
    const pts = [];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
  }
  const outerRing = makeCircle(0.62, ringMatOuter);
  const innerRing = makeCircle(0.42, ringMatInner);
  plinth.add(outerRing, innerRing);
  plinth.position.y = 0.02;
  scene.add(plinth);

  let modelRoot = null;
  let meridianNet = null;
  let skins = [];
  let bones = [];
  let organEntries = [];
  let heroMode = "meridian"; // meridian | explode | xray
  let currentExplode = 0;
  let targetExplode = 0;
  let entranceScale = 0.92;
  let loadSeq = 0;

  function disposeTree(obj) {
    if (!obj) return;
    const geos = new Set();
    const mats = new Set();
    obj.traverse(n => {
      if (n.geometry) geos.add(n.geometry);
      if (n.material) {
        const arr = Array.isArray(n.material) ? n.material : [n.material];
        arr.forEach(m => mats.add(m));
      }
    });
    geos.forEach(g => g.dispose());
    mats.forEach(m => m.dispose());
  }

  function applyHeroMode(mode) {
    heroMode = mode;
    targetExplode = mode === "explode" ? 0.68 : 0;

    document.querySelectorAll("[data-hero-mode]").forEach(btn => {
      const on = btn.dataset.heroMode === mode;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    });

    for (const s of skins) {
      const op = mode === "meridian" ? 0.19 : mode === "xray" ? 0.08 : 0.05;
      s.visible = true;
      s.material.opacity = op;
      s.material.transparent = true;
      s.material.depthWrite = false;
      s.material.needsUpdate = true;
    }
    for (const b of bones) {
      b.visible = mode !== "explode";
      b.material.opacity = mode === "xray" ? 0.78 : 0.24;
      b.material.transparent = true;
      b.material.depthWrite = mode === "xray";
      b.material.needsUpdate = true;
    }
    for (const o of organEntries) {
      o.mesh.visible = true;
      o.mesh.material.opacity = mode === "xray" ? 0.34 : 0.96;
      o.mesh.material.transparent = mode === "xray";
      o.mesh.material.depthWrite = mode !== "xray";
      o.mesh.material.needsUpdate = true;
    }
    if (meridianNet) {
      meridianNet.setVisible(mode === "meridian");
    }
  }

  async function loadSculpture(sex = "male") {
    const seq = ++loadSeq;
    if (loaderEl) loaderEl.classList.remove("is-hidden");
    if (loaderText) loaderText.textContent = sex === "female" ? "正在装载女性比例三维模型…" : "正在装载实时三维经络雕塑…";

    try {
      const release = await readRelease();
      let glbBuf;
      let meridianData = null;

      if (release?.mode === "local" && canLoad(release, sex)) {
        const pair = await verifiedAssets(release, sex);
        glbBuf = pair.anatomy;
        meridianData = pair.meridians;
      } else {
        const glbName = `anatomy_${sex}.glb`;
        const merName = sex === "female" ? "meridians_female.json" : "meridians.json";
        const [glbRes, merRes] = await Promise.all([
          fetch(`./assets/${glbName}`),
          fetch(`./assets/${merName}`).catch(() => null),
        ]);
        if (!glbRes.ok) throw new Error("三维模型文件未就绪");
        glbBuf = await glbRes.arrayBuffer();
        if (merRes?.ok) meridianData = await merRes.json();
      }

      const parsed = await new GLTFLoader().parseAsync(glbBuf, "");
      if (seq !== loadSeq) {
        disposeTree(parsed.scene);
        return;
      }

      if (modelRoot) {
        scene.remove(modelRoot);
        disposeTree(modelRoot);
      }
      if (meridianNet) {
        scene.remove(meridianNet.group);
        disposeTree(meridianNet.group);
        meridianNet = null;
      }

      modelRoot = parsed.scene;
      skins = [];
      bones = [];
      organEntries = [];

      modelRoot.traverse(mesh => {
        if (!mesh.isMesh) return;
        const key = mesh.name.replace(/^ORGAN_/, "");
        const old = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        old.forEach(m => m?.dispose?.());

        if (ORGAN_STYLE[key]) {
          mesh.material = new THREE.MeshStandardMaterial({
            color: ORGAN_STYLE[key][0],
            roughness: 0.52,
            metalness: 0.04,
            side: THREE.DoubleSide,
          });
          organEntries.push({
            mesh,
            home: mesh.position.clone(),
            vec: new THREE.Vector3(...ORGAN_STYLE[key][1]),
          });
        } else if (mesh.name.startsWith("TCM_Body")) {
          mesh.material = new THREE.MeshStandardMaterial({
            color: "#6b857e",
            roughness: 0.55,
            metalness: 0.02,
            transparent: true,
            opacity: 0.19,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          skins.push(mesh);
        } else if (mesh.name.includes("Skeleton")) {
          mesh.material = new THREE.MeshStandardMaterial({
            color: "#cbbda2",
            roughness: 0.65,
            metalness: 0.02,
            transparent: true,
            opacity: 0.24,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          bones.push(mesh);
        } else {
          mesh.material = new THREE.MeshStandardMaterial({
            color: "#9aa8a2",
            roughness: 0.65,
            transparent: true,
            opacity: 0.2,
          });
        }
      });

      const box = new THREE.Box3().setFromObject(modelRoot);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const height = Math.max(0.1, size.y);
      plinth.position.y = box.min.y + 0.01;
      controls.target.set(center.x, box.min.y + height * 0.485, center.z);
      camera.position.set(center.x + 0.46, box.min.y + height * 0.54, height * 2.32);

      scene.add(modelRoot);
      modelRoot.updateWorldMatrix(true, true);

      if (meridianData && skins.length) {
        meridianNet = createMeridianSystem(meridianData, createBodySurface(skins[0]));
        scene.add(meridianNet.group);
        meridianNet.setVesselsVisible(false);
        meridianNet.update({ qi: 1.0, blood: 0.9, yin: 1.0, yang: 1.0, stagnation: 0, inflammation: 0 });
      }

      entranceScale = 0.93;
      applyHeroMode(heroMode);
      if (loaderEl) loaderEl.classList.add("is-hidden");
    } catch {
      if (seq === loadSeq && loaderText) {
        loaderText.textContent = "三维雕塑等待本地模型就绪";
      }
    }
  }

  function resize() {
    const w = stage.clientWidth || 1;
    const h = stage.clientHeight || 1;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  document.querySelectorAll("[data-hero-mode]").forEach(btn => {
    btn.addEventListener("click", () => applyHeroMode(btn.dataset.heroMode));
  });
  document.querySelectorAll("[data-hero-sex]").forEach(btn => {
    btn.addEventListener("click", () => {
      const sex = btn.dataset.heroSex;
      document.querySelectorAll("[data-hero-sex]").forEach(b => {
        const on = b === btn;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", String(on));
      });
      loadSculpture(sex);
    });
  });

  let raf = 0;
  function tick() {
    raf = requestAnimationFrame(tick);
    const nowSec = performance.now() * 0.001;

    // 柔和入场缩放与脏腑平滑展开动画
    if (modelRoot) {
      if (entranceScale < 0.999) {
        entranceScale += (1 - entranceScale) * 0.09;
        modelRoot.scale.setScalar(entranceScale);
      }
      if (Math.abs(targetExplode - currentExplode) > 0.001) {
        currentExplode += (targetExplode - currentExplode) * 0.11;
        for (const o of organEntries) {
          o.mesh.position.copy(o.home).addScaledVector(o.vec, currentExplode);
        }
      }
    }

    if (!reduceMotion) {
      outerRing.rotation.y = nowSec * 0.09;
      innerRing.rotation.y = -nowSec * 0.16;
    }

    if (meridianNet?.group.visible) {
      meridianNet.tick(nowSec);
    }

    controls.update();
    renderer.render(scene, camera);
  }
  tick();

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else tick();
  });

  loadSculpture("male");
}
initHero3D();

/* ==========================================================================
 * 3. 模块目录实时分类筛选
 * ========================================================================== */
const filterTabs = [...document.querySelectorAll(".ex-filter-tabs button")];
const dirRows = [...document.querySelectorAll(".dir-row")];
filterTabs.forEach(tab => {
  tab.addEventListener("click", () => {
    const cat = tab.dataset.filter;
    filterTabs.forEach(t => t.setAttribute("aria-selected", String(t === tab)));
    dirRows.forEach(row => {
      const show = cat === "all" || row.dataset.cat === cat;
      row.hidden = !show;
    });
  });
});

/* ==========================================================================
 * 4. 四步课堂闭环：交互式动感时间轨
 * ========================================================================== */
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
    kicker: "STEP 02 · 学生换视角三维独立复点",
    heading: "隐藏教师示教标，自由旋转体表完成空间取穴考核",
    desc: "学生在不同视角下于 3D 人体体表独立复点，并作答经脉流注次序；提交后自动同屏对比两点空间相对距离与经典原文出处。",
    val: "361",
    label: "条国标经穴定位出处核对",
    href: "lab.html#LU9",
    cta: "体验换视角复点",
  },
  {
    kicker: "STEP 03 · 脱敏病例首诊与复诊并排核查",
    heading: "四诊演变、选穴调整与经典方药加减同屏对照",
    desc: "基于 HL7 FHIR R4 脱敏教学病例，将首诊与复诊状态并排拆解，联动 50,854 条药材目录原行号校验，培养辨证与复诊思辨能力。",
    val: "10",
    label: "首经典教学方剂示例对照",
    href: "clinic.html",
    cta: "打开复诊方药工作台",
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

/* ==========================================================================
 * 5. 滚动显隐编排
 * ========================================================================== */
const revealEls = document.querySelectorAll(".ex-section");
if (reduceMotion || !("IntersectionObserver" in window)) {
  revealEls.forEach(el => el.classList.add("is-in"));
} else {
  revealEls.forEach(el => el.classList.add("ex-reveal"));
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
