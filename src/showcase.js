import { showRelease } from "./model-release.js";
import { LESSONS } from "./yangqi-lessons.js";
import { TASKS } from "./teaching-library.js";
import { PATTERNS, FORMULAS } from "./knowledge.js";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* 1. 模型完整性 SHA-256 指纹核验 + 真实内容计数 */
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
    if (Number.isSafeInteger(q?.row_count)) setStat("herbs", q.row_count);
  })
  .catch(() => {});

/* 2. 顶部滚动进度条与导航态 */
const progressBar = document.getElementById("scroll-progress");
const headerEl = document.getElementById("dm-header");
function updateScroll() {
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const pct = Math.min(100, Math.max(0, (window.scrollY / max) * 100));
  if (progressBar) progressBar.style.width = `${pct.toFixed(2)}%`;
  if (headerEl) headerEl.classList.toggle("is-scrolled", window.scrollY > 20);
}
window.addEventListener("scroll", updateScroll, { passive: true });
updateScroll();

/* 3. 四幕 Design-to-Motion 活态产品剧场轮播控制 */
const theater = document.getElementById("dm-theater");
const sceneTabs = [...document.querySelectorAll(".dm-tab")];
const scenePanels = [...document.querySelectorAll("[data-scene-panel]")];
const CYCLE_MS = 6000;
let activeScene = 0;
let cycleTimer = 0;
let isHovered = false;

function activateScene(idx) {
  activeScene = (idx + scenePanels.length) % scenePanels.length;
  sceneTabs.forEach((tab, i) => {
    const on = i === activeScene;
    tab.classList.remove("is-active");
    tab.setAttribute("aria-selected", String(on));
    if (on) {
      // 重置进度线动画
      void tab.offsetWidth;
      tab.classList.add("is-active");
    }
  });
  scenePanels.forEach((panel, i) => {
    panel.classList.toggle("is-active", i === activeScene);
  });
}

function scheduleNext() {
  clearTimeout(cycleTimer);
  if (reduceMotion || isHovered) return;
  cycleTimer = setTimeout(() => {
    activateScene(activeScene + 1);
    scheduleNext();
  }, CYCLE_MS);
}

sceneTabs.forEach(tab => {
  tab.addEventListener("click", () => {
    activateScene(Number(tab.dataset.scene));
    scheduleNext();
  });
});

if (theater && !reduceMotion) {
  theater.addEventListener("pointerenter", () => {
    isHovered = true;
    theater.classList.add("is-paused");
    clearTimeout(cycleTimer);
  });
  theater.addEventListener("pointerleave", () => {
    isHovered = false;
    theater.classList.remove("is-paused");
    scheduleNext();
  });
  scheduleNext();
}

/* 4. 模块目录实时分类筛选 */
const filterTabs = [...document.querySelectorAll(".dm-filter-tabs button")];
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

/* 5. 四步课堂闭环：交互式动感时间轨 */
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

/* 6. 滚动显隐编排 */
const revealEls = document.querySelectorAll(".dm-section");
if (reduceMotion || !("IntersectionObserver" in window)) {
  revealEls.forEach(el => el.classList.add("is-in"));
} else {
  revealEls.forEach(el => el.classList.add("dm-reveal"));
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
