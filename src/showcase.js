import { showRelease } from "./model-release.js";
import { LESSONS } from "./yangqi-lessons.js";
import { TASKS } from "./teaching-library.js";
import { PATTERNS, FORMULAS } from "./knowledge.js";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* 1. 模型完整性指纹自检 */
showRelease(document.getElementById("model-release"));

/* 2. 真实内容计数 + 滚动到位平滑数字滚表 */
const statTargets = new Map();
function registerStat(id, count) {
  const el = document.getElementById("stat-" + id);
  if (!el || !Number.isSafeInteger(count)) return;
  statTargets.set(el, count);
  el.textContent = count.toLocaleString("zh-CN");
}

registerStat("tools", document.querySelectorAll(".show-modules .show-module").length);
registerStat("lessons", Object.keys(LESSONS).length);
registerStat("points", [...TASKS.values()].filter(task => task.id !== "wei").length);
registerStat("patterns", Object.keys(PATTERNS).length);
registerStat("formulas", Object.keys(FORMULAS).length);
fetch("./data/herbs/quality.json")
  .then(r => (r.ok ? r.json() : null))
  .then(q => {
    if (Number.isSafeInteger(q?.row_count)) registerStat("herbs", q.row_count);
  })
  .catch(() => {});

function animateCounters() {
  if (reduceMotion) return;
  const duration = 900;
  const startTime = performance.now();
  const entries = [...statTargets.entries()].map(([el, target]) => ({
    el,
    from: Math.max(0, Math.floor(target * 0.68)),
    target,
  }));
  const tick = now => {
    const t = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    for (const item of entries) {
      const val = Math.round(item.from + (item.target - item.from) * eased);
      item.el.textContent = val.toLocaleString("zh-CN");
    }
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* 3. 顶部滚动进度条 + 导航玻璃态阴影 */
const progressBar = document.getElementById("scroll-progress");
const topbar = document.getElementById("show-topbar");
function updateScrollUI() {
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const pct = Math.min(100, Math.max(0, (window.scrollY / max) * 100));
  if (progressBar) progressBar.style.width = `${pct.toFixed(2)}%`;
  if (topbar) topbar.classList.toggle("is-scrolled", window.scrollY > 18);
}
window.addEventListener("scroll", updateScrollUI, { passive: true });
updateScrollUI();

/* 4. 英雄剧场：Live Canvas 阴阳二气经脉流动粒子背景 */
function initQiCanvas() {
  const canvas = document.getElementById("qi-canvas");
  if (!canvas || reduceMotion) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let w = 0;
  let h = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  const mouse = { x: -999, y: -999, active: false };

  const particles = Array.from({ length: 46 }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    vx: (Math.random() - 0.5) * 0.00035,
    vy: -0.00018 - Math.random() * 0.00045,
    r: 1.2 + Math.random() * 2.2,
    warm: i % 3 === 0,
    phase: Math.random() * Math.PI * 2,
  }));

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    w = Math.max(1, rect.width);
    h = Math.max(1, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);

  const theater = canvas.parentElement;
  theater.addEventListener("pointermove", e => {
    const rect = theater.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
    mouse.active = true;
  });
  theater.addEventListener("pointerleave", () => {
    mouse.active = false;
  });

  function drawRibbon(t, baseY, amp, freq, color, width) {
    ctx.beginPath();
    for (let x = 0; x <= w; x += 24) {
      const y = baseY + Math.sin(x * freq + t) * amp + Math.cos(x * freq * 0.5 - t * 0.7) * (amp * 0.45);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  let raf = 0;
  function frame(now) {
    const t = now * 0.00075;
    ctx.clearRect(0, 0, w, h);

    // 三道柔润流光经脉曲线
    drawRibbon(t, h * 0.28, 28, 0.0042, "rgba(110, 231, 183, 0.10)", 1.3);
    drawRibbon(-t * 0.85 + 1.4, h * 0.58, 34, 0.0036, "rgba(242, 196, 109, 0.11)", 1.4);
    drawRibbon(t * 0.65 + 2.6, h * 0.78, 22, 0.0048, "rgba(82, 214, 255, 0.08)", 1.1);

    // 游动气血微粒与柔和连线
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
      if (p.x < -0.05) p.x = 1.05;
      if (p.x > 1.05) p.x = -0.05;

      const px = p.x * w;
      const py = p.y * h;
      const glow = 0.45 + 0.45 * Math.sin(t * 3 + p.phase);

      // 鼠标磁场微连线
      if (mouse.active) {
        const dist = Math.hypot(px - mouse.x, py - mouse.y);
        if (dist < 150) {
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.strokeStyle = p.warm
            ? `rgba(242, 196, 109, ${(1 - dist / 150) * 0.22})`
            : `rgba(110, 231, 183, ${(1 - dist / 150) * 0.22})`;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      }

      ctx.beginPath();
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.warm
        ? `rgba(245, 206, 122, ${0.32 + glow * 0.48})`
        : `rgba(104, 232, 186, ${0.28 + glow * 0.46})`;
      ctx.fill();
    }

    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else raf = requestAnimationFrame(frame);
  });
}
initQiCanvas();

/* 5. 右侧剧场：3D 鼠标透视倾角 + 双实拍画面自动/点击切换 */
const SLIDES = [
  {
    chrome: "络象经纬 · 临床带教台",
    href: "lab.html#LU9",
    img: "media/clinical-teaching.jpg",
    alt: "临床带教台实拍：太渊 LU9 腕部体表局部示教与经脉参照",
    left: "浏览器实时渲染 · 教师示教",
    right: "太渊 LU9 · 腕部体表",
  },
  {
    chrome: "络象经纬 · 三维教学工作台",
    href: "index.html?demo=1&case=kidneyYang",
    img: "assets/showcase-demo.jpg",
    alt: "三维教学工作台实拍：双侧脏腑标注、经络流注与标准案例",
    left: "十四经 26 曲线 · 标准案例",
    right: "阳虚怕冷案 · 肾阳虚示例",
  },
];

function initHeroStage() {
  const stage = document.getElementById("hero-tilt-stage");
  const glare = document.getElementById("screen-glare");
  const viewport = document.getElementById("stage-link");
  const img = document.getElementById("stage-img");
  const chromeTitle = document.getElementById("stage-chrome-title");
  const barLeft = document.getElementById("stage-bar-left");
  const barRight = document.getElementById("stage-bar-right");
  const buttons = [...document.querySelectorAll(".stage-switcher button")];
  if (!stage || !img || !buttons.length) return;

  let current = 0;
  let timer = 0;

  function showSlide(idx) {
    current = (idx + SLIDES.length) % SLIDES.length;
    const s = SLIDES[current];
    buttons.forEach((b, i) => b.setAttribute("aria-selected", String(i === current)));
    viewport.classList.add("is-switching");
    setTimeout(() => {
      viewport.href = s.href;
      img.src = s.img;
      img.alt = s.alt;
      if (chromeTitle) chromeTitle.textContent = s.chrome;
      if (barLeft) barLeft.innerHTML = `<i></i> ${s.left}`;
      if (barRight) barRight.textContent = s.right;
      viewport.classList.remove("is-switching");
    }, 150);
  }

  buttons.forEach(btn => {
    btn.addEventListener("click", () => {
      clearInterval(timer);
      showSlide(Number(btn.dataset.slide));
    });
  });

  if (!reduceMotion) {
    timer = setInterval(() => showSlide(current + 1), 5200);
    stage.addEventListener("pointerenter", () => clearInterval(timer));

    stage.addEventListener("pointermove", e => {
      const rect = stage.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      const rx = (0.5 - ny) * 7.5;
      const ry = (nx - 0.5) * 9;
      stage.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      if (glare) {
        glare.style.setProperty("--gx", `${(nx * 100).toFixed(1)}%`);
        glare.style.setProperty("--gy", `${(ny * 100).toFixed(1)}%`);
      }
    });
    stage.addEventListener("pointerleave", () => {
      stage.style.transform = "rotateX(0deg) rotateY(0deg)";
    });
  }
}
initHeroStage();

/* 6. 聚光灯卡片鼠标追踪微光 */
if (!reduceMotion) {
  document.querySelectorAll(".spotlight-card").forEach(card => {
    card.addEventListener("pointermove", e => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${(e.clientX - rect.left).toFixed(1)}px`);
      card.style.setProperty("--my", `${(e.clientY - rect.top).toFixed(1)}px`);
    });
  });
}

/* 7. 滚动交错入场编排 */
const revealSections = document.querySelectorAll(".show-stats, .show-section, .show-boundary");
revealSections.forEach(sec => {
  sec.classList.add("show-reveal");
  const children = sec.querySelectorAll(".show-step, .show-module, .evidence-card");
  children.forEach((child, idx) => {
    child.classList.add("show-reveal-item");
    child.style.setProperty("--stagger", `${Math.min(idx, 8) * 55}ms`);
  });
});

let countersStarted = false;
if (reduceMotion || !("IntersectionObserver" in window)) {
  revealSections.forEach(sec => sec.classList.add("is-in"));
} else {
  const observer = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          if (entry.target.classList.contains("show-stats") && !countersStarted) {
            countersStarted = true;
            setTimeout(animateCounters, 120);
          }
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.06 },
  );
  revealSections.forEach(sec => observer.observe(sec));
}
