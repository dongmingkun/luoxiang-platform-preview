/**
 * 络象经纬 · 全国“挑战杯”5 分钟答辩接力导览条
 * 仅在 URL 包含 ?defense=1 时激活；零 localStorage / sessionStorage，零外网请求。
 * 跨站计时通过 URL 查询参数 &t=<秒> 无状态传递，不影响任何离线与存储测试契约。
 */

const TOTAL_BUDGET_SEC = 300;

const STATIONS = [
  {
    id: "structure",
    page: "structure.html",
    title: "空间结构观察",
    budgetSec: 45,
    cue: "演示分层显隐、实时横断面/矢状面断层剖切与网格尺寸参考，说明三维资产独立分仓交付。",
    url: "structure.html?defense=1",
  },
  {
    id: "dataset",
    page: "dataset.html",
    title: "导入数据与核验",
    budgetSec: 80,
    cue: "导入教学文件，找回一个原始采样点，再定位两点之间的线性插值。展示校验异常文件的提示，本段聚焦数据来源与容错。",
    url: "dataset.html?demo=1&defense=1",
  },
  {
    id: "herbs",
    page: "herbs.html",
    title: "原文溯源与经典方",
    budgetSec: 40,
    cue: "演示 50,854 条原行号、SHA-256 校验、同名差异与教学经典方反查，声明不荐药无剂量。",
    url: "herbs.html?q=%E9%BB%84%E8%8A%AA&defense=1",
  },
  {
    id: "yangqi",
    page: "lab.html",
    title: "换位复点与讲评",
    budgetSec: 70,
    cue: "辨认金色示教点，交给观众换位复点并回答经文次序。提交后比较两点，并说明相对距离的计算方法。",
    url: "lab.html?defense=1",
  },
  {
    id: "judge",
    page: "judge.html",
    title: "证据矩阵与边界",
    budgetSec: 65,
    cue: "展示四项答辩核验、101 列研究契约与已验证/待采集/不可声称三色边界并准时收束。",
    url: "judge.html?defense=1#defense-workbench",
  },
];

function formatTime(sec) {
  const safe = Math.max(0, Math.floor(sec));
  const m = String(Math.floor(safe / 60)).padStart(2, "0");
  const s = String(safe % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function getCurrentPageName() {
  const path = window.location.pathname || "";
  const seg = path.split("/").filter(Boolean).pop() || "index.html";
  return seg.toLowerCase();
}

function buildStationHref(rawUrl, elapsedSec, dragPos = null) {
  const [baseAndQuery, hash] = rawUrl.split("#");
  const [page, query = ""] = baseAndQuery.split("?");
  const params = new URLSearchParams(query);
  params.set("defense", "1");
  params.set("t", String(Math.max(0, Math.floor(elapsedSec))));
  if (dragPos && Number.isFinite(dragPos.x) && Number.isFinite(dragPos.y)) {
    params.set("dx", String(Math.round(dragPos.x)));
    params.set("dy", String(Math.round(dragPos.y)));
  }
  return `${page}?${params.toString()}${hash ? `#${hash}` : ""}`;
}

function buildExitHref() {
  const url = new URL(window.location.href);
  url.searchParams.delete("defense");
  url.searchParams.delete("t");
  url.searchParams.delete("dx");
  url.searchParams.delete("dy");
  return url.toString();
}

function navigate(href) {
  const url = new URL(href, window.location.href).href;
  const allowed = document.dispatchEvent(new CustomEvent("tcm:navigate", { cancelable: true, detail: { url } }));
  if (allowed) window.location.href = url;
}

function injectStyles() {
  if (document.getElementById("defense-relay-style")) return;
  const style = document.createElement("style");
  style.id = "defense-relay-style";
  style.textContent = `
    .defense-relay-bar {
      position: fixed;
      left: 50%;
      bottom: 8px;
      transform: translateX(-50%);
      z-index: 9999;
      display: flex;
      align-items: center;
      gap: 8px;
      max-width: calc(100vw - 20px);
      padding: 6px 10px;
      border-radius: 12px;
      background: rgba(12, 31, 27, 0.94);
      border: 1px solid rgba(52, 211, 153, 0.42);
      box-shadow: 0 12px 30px rgba(6, 18, 15, 0.46), 0 0 0 1px rgba(255, 255, 255, 0.06) inset;
      color: #f3f4ef;
      font-family: "PingFang SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif;
      font-size: 12px;
      line-height: 1.2;
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      cursor: grab;
      user-select: none;
      -webkit-user-select: none;
      touch-action: none;
    }
    .defense-relay-bar.is-positioned {
      bottom: auto;
      transform: none;
    }
    .defense-relay-bar.is-dragging {
      cursor: grabbing;
      border-color: rgba(235, 198, 122, 0.78);
      box-shadow: 0 18px 40px rgba(6, 18, 15, 0.62), 0 0 0 1px rgba(235, 198, 122, 0.25) inset;
    }
    .dr-drag-handle {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 24px;
      margin-left: -2px;
      border-radius: 6px;
      color: rgba(235, 198, 122, 0.78);
      cursor: grab;
      flex-shrink: 0;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .dr-drag-handle:hover {
      background: rgba(255, 255, 255, 0.1);
      color: #fae3ab;
    }
    .defense-relay-bar.is-dragging .dr-drag-handle {
      cursor: grabbing;
    }
    .defense-relay-bar.is-collapsed {
      padding: 5px 9px;
      gap: 6px;
    }
    .defense-relay-bar.is-collapsed .dr-head,
    .defense-relay-bar.is-collapsed .dr-dots,
    .defense-relay-bar.is-collapsed .dr-nav,
    .defense-relay-bar.is-collapsed .dr-cue-pop {
      display: none !important;
    }
    .dr-cue-pop {
      position: absolute;
      left: 50%;
      bottom: calc(100% + 8px);
      transform: translateX(-50%);
      width: min(560px, calc(100vw - 28px));
      padding: 9px 12px;
      border-radius: 10px;
      background: rgba(12, 31, 27, 0.96);
      border: 1px solid rgba(52, 211, 153, 0.45);
      box-shadow: 0 10px 26px rgba(6, 18, 15, 0.45);
      color: #e6f2ed;
      font-size: 12px;
      line-height: 1.5;
      cursor: default;
      user-select: text;
    }
    .defense-relay-bar.is-cue-below .dr-cue-pop {
      bottom: auto;
      top: calc(100% + 8px);
    }
    .dr-cue-pop b {
      color: #6ee7b7;
      margin-right: 6px;
    }
    .dr-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 8px;
      border-radius: 999px;
      background: rgba(27, 107, 88, 0.48);
      border: 1px solid rgba(52, 211, 153, 0.45);
      color: #a7f3d0;
      font-weight: 700;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .dr-dot-live {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #34d399;
      box-shadow: 0 0 8px #34d399;
      flex-shrink: 0;
    }
    .dr-head {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .dr-title {
      font-weight: 700;
      color: #ffffff;
    }
    .dr-budget {
      font-size: 11px;
      color: #9dd4c3;
    }
    .dr-dots {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }
    .dr-station-dot {
      width: 21px;
      height: 21px;
      border-radius: 999px;
      border: 1px solid rgba(167, 243, 208, 0.28);
      background: rgba(255, 255, 255, 0.06);
      color: #c5dad3;
      font-size: 11px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease;
    }
    .dr-station-dot:hover {
      background: rgba(52, 211, 153, 0.22);
      border-color: rgba(52, 211, 153, 0.7);
      color: #ffffff;
    }
    .dr-station-dot.is-current {
      background: #1b6b58;
      border-color: #6ee7b7;
      color: #ffffff;
      box-shadow: 0 0 0 2px rgba(52, 211, 153, 0.25);
    }
    .dr-timer-wrap {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 7px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.07);
      border: 1px solid rgba(255, 255, 255, 0.12);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .dr-timer-wrap.is-warn {
      border-color: rgba(251, 191, 36, 0.65);
      color: #fde68a;
    }
    .dr-timer-wrap.is-over {
      border-color: rgba(248, 113, 113, 0.75);
      background: rgba(127, 29, 29, 0.45);
      color: #fecaca;
    }
    .dr-time {
      font-weight: 700;
      font-size: 12.5px;
      letter-spacing: 0.02em;
    }
    .dr-btn {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.18);
      background: rgba(255, 255, 255, 0.08);
      color: #f3f4ef;
      border-radius: 7px;
      padding: 4px 8px;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: background 0.16s ease, border-color 0.16s ease;
    }
    .dr-btn:hover {
      background: rgba(255, 255, 255, 0.16);
      border-color: rgba(167, 243, 208, 0.55);
    }
    .dr-btn.is-on {
      background: rgba(52, 211, 153, 0.22);
      border-color: rgba(110, 231, 183, 0.65);
      color: #a7f3d0;
    }
    .dr-btn:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
    .dr-btn-primary {
      background: #1b6b58;
      border-color: #34d399;
      color: #ffffff;
    }
    .dr-btn-primary:hover {
      background: #23836c;
    }
    .dr-nav,
    .dr-utils {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      flex-shrink: 0;
    }
    @media (max-width: 1020px) {
      .dr-dots, .dr-budget { display: none; }
    }
    @media print {
      .defense-relay-bar { display: none !important; }
    }
  `;
  document.head.appendChild(style);
}

function initDefenseGuide() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("defense") !== "1") return;

  injectStyles();

  const page = getCurrentPageName();
  let currentIndex = STATIONS.findIndex((s) => s.page === (page === "yangqi.html" ? "lab.html" : page));
  if (currentIndex < 0) currentIndex = 0;
  const station = STATIONS[currentIndex];

  let elapsedSec = Number(params.get("t"));
  if (!Number.isFinite(elapsedSec) || elapsedSec < 0) elapsedSec = 0;
  let paused = false;
  let collapsed = false;
  let cueOpen = false;
  let dragPos = null;
  const initDx = params.get("dx");
  const initDy = params.get("dy");
  if (initDx !== null && initDy !== null && Number.isFinite(Number(initDx)) && Number.isFinite(Number(initDy))) {
    dragPos = { x: Number(initDx), y: Number(initDy) };
  }

  const bar = document.createElement("aside");
  bar.id = "defense-relay-bar";
  bar.className = "defense-relay-bar";
  bar.setAttribute("aria-label", "5 分钟国赛答辩接力导览（可拖动）");

  const dragHandle = document.createElement("span");
  dragHandle.className = "dr-drag-handle";
  dragHandle.title = "按住拖移答辩接力条，双击恢复默认居中";
  dragHandle.setAttribute("aria-label", "拖动答辩接力条");
  dragHandle.innerHTML =
    '<svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor" aria-hidden="true">' +
    '<circle cx="2.5" cy="2.5" r="1.25"/><circle cx="7.5" cy="2.5" r="1.25"/>' +
    '<circle cx="2.5" cy="7" r="1.25"/><circle cx="7.5" cy="7" r="1.25"/>' +
    '<circle cx="2.5" cy="11.5" r="1.25"/><circle cx="7.5" cy="11.5" r="1.25"/></svg>';

  const cuePop = document.createElement("div");
  cuePop.className = "dr-cue-pop";
  cuePop.hidden = true;
  const cueLabel = document.createElement("b");
  cueLabel.textContent = `第 ${currentIndex + 1} 站要点（建议 ${station.budgetSec}s）`;
  const cueText = document.createElement("span");
  cueText.textContent = station.cue;
  cuePop.append(cueLabel, cueText);

  const badge = document.createElement("span");
  badge.className = "dr-badge";
  const liveDot = document.createElement("span");
  liveDot.className = "dr-dot-live";
  const badgeText = document.createElement("span");
  badgeText.textContent = `答辩接力 ${currentIndex + 1}/${STATIONS.length}`;
  badge.append(liveDot, badgeText);

  const head = document.createElement("div");
  head.className = "dr-head";
  const titleEl = document.createElement("span");
  titleEl.className = "dr-title";
  titleEl.textContent = station.title;
  const budgetEl = document.createElement("span");
  budgetEl.className = "dr-budget";
  budgetEl.textContent = `${station.budgetSec}s`;
  head.append(titleEl, budgetEl);

  const dots = document.createElement("div");
  dots.className = "dr-dots";
  STATIONS.forEach((st, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `dr-station-dot${idx === currentIndex ? " is-current" : ""}`;
    btn.textContent = String(idx + 1);
    btn.title = `第 ${idx + 1} 站：${st.title}（建议 ${st.budgetSec}s）`;
    btn.addEventListener("click", () => {
      navigate(buildStationHref(st.url, elapsedSec, dragPos));
    });
    dots.appendChild(btn);
  });

  const timerWrap = document.createElement("div");
  timerWrap.className = "dr-timer-wrap";
  const timeEl = document.createElement("span");
  timeEl.className = "dr-time";
  timeEl.id = "dr-timer-readout";
  const pauseBtn = document.createElement("button");
  pauseBtn.type = "button";
  pauseBtn.className = "dr-btn";
  pauseBtn.textContent = "暂停";
  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "dr-btn";
  resetBtn.textContent = "归零";
  resetBtn.title = "重置 5 分钟总计时";
  timerWrap.append(timeEl, pauseBtn, resetBtn);

  const nav = document.createElement("div");
  nav.className = "dr-nav";
  const prevBtn = document.createElement("button");
  prevBtn.type = "button";
  prevBtn.className = "dr-btn";
  prevBtn.textContent = "← 上一站";
  prevBtn.disabled = currentIndex === 0;
  prevBtn.addEventListener("click", () => {
    if (currentIndex > 0) {
      navigate(buildStationHref(STATIONS[currentIndex - 1].url, elapsedSec, dragPos));
    }
  });

  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "dr-btn dr-btn-primary";
  const hasNext = currentIndex < STATIONS.length - 1;
  nextBtn.textContent = hasNext ? `下一站：${STATIONS[currentIndex + 1].title} →` : "答辩收束 ✓";
  nextBtn.addEventListener("click", () => {
    if (hasNext) {
      navigate(buildStationHref(STATIONS[currentIndex + 1].url, elapsedSec, dragPos));
    } else {
      navigate(buildExitHref());
    }
  });
  nav.append(prevBtn, nextBtn);

  const utils = document.createElement("div");
  utils.className = "dr-utils";
  const cueBtn = document.createElement("button");
  cueBtn.type = "button";
  cueBtn.className = "dr-btn";
  cueBtn.textContent = "要点";
  cueBtn.title = station.cue;
  cueBtn.addEventListener("click", () => {
    cueOpen = !cueOpen;
    cuePop.hidden = !cueOpen;
    cueBtn.classList.toggle("is-on", cueOpen);
  });

  const collapseBtn = document.createElement("button");
  collapseBtn.type = "button";
  collapseBtn.className = "dr-btn";
  collapseBtn.textContent = "收起";
  collapseBtn.addEventListener("click", () => {
    collapsed = !collapsed;
    bar.classList.toggle("is-collapsed", collapsed);
    collapseBtn.textContent = collapsed ? "展开" : "收起";
    if (dragPos) clampAndApplyPos(dragPos.x, dragPos.y);
  });

  const exitBtn = document.createElement("button");
  exitBtn.type = "button";
  exitBtn.className = "dr-btn";
  exitBtn.textContent = "退出";
  exitBtn.title = "退出答辩接力条，返回常规页面";
  exitBtn.addEventListener("click", () => {
    navigate(buildExitHref());
  });
  utils.append(cueBtn, collapseBtn, exitBtn);

  bar.append(cuePop, dragHandle, badge, head, dots, timerWrap, nav, utils);
  document.body.appendChild(bar);

  function clampAndApplyPos(x, y) {
    const pad = 8;
    const rect = bar.getBoundingClientRect();
    const maxX = Math.max(pad, window.innerWidth - rect.width - pad);
    const maxY = Math.max(pad, window.innerHeight - rect.height - pad);
    const cx = Math.min(Math.max(pad, x), maxX);
    const cy = Math.min(Math.max(pad, y), maxY);
    dragPos = { x: cx, y: cy };
    bar.classList.add("is-positioned");
    bar.style.left = `${cx}px`;
    bar.style.top = `${cy}px`;
    bar.classList.toggle("is-cue-below", cy < 150);
  }

  function resetPos() {
    dragPos = null;
    bar.classList.remove("is-positioned", "is-cue-below");
    bar.style.left = "";
    bar.style.top = "";
  }

  if (dragPos) {
    clampAndApplyPos(dragPos.x, dragPos.y);
  }

  let dragState = null;
  bar.addEventListener("pointerdown", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest("button, a, input, select, textarea, .dr-cue-pop")) return;
    const rect = bar.getBoundingClientRect();
    dragState = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: rect.left,
      originY: rect.top,
      moved: false,
    };
    try {
      bar.setPointerCapture(e.pointerId);
    } catch {}
  });

  bar.addEventListener("pointermove", (e) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (!dragState.moved && Math.hypot(dx, dy) < 3) return;
    if (!dragState.moved) {
      dragState.moved = true;
      bar.classList.add("is-dragging");
    }
    clampAndApplyPos(dragState.originX + dx, dragState.originY + dy);
  });

  function endDrag(e) {
    if (!dragState || (e.pointerId !== undefined && e.pointerId !== dragState.pointerId)) return;
    bar.classList.remove("is-dragging");
    try {
      if (bar.hasPointerCapture(dragState.pointerId)) bar.releasePointerCapture(dragState.pointerId);
    } catch {}
    dragState = null;
  }

  bar.addEventListener("pointerup", endDrag);
  bar.addEventListener("pointercancel", endDrag);
  dragHandle.addEventListener("dblclick", resetPos);
  window.addEventListener("resize", () => {
    if (dragPos) clampAndApplyPos(dragPos.x, dragPos.y);
  });

  function renderTimer() {
    timeEl.textContent = `${formatTime(elapsedSec)} / ${formatTime(TOTAL_BUDGET_SEC)}`;
    timerWrap.classList.toggle("is-warn", elapsedSec >= 270 && elapsedSec <= TOTAL_BUDGET_SEC);
    timerWrap.classList.toggle("is-over", elapsedSec > TOTAL_BUDGET_SEC);
  }

  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "继续" : "暂停";
  });

  resetBtn.addEventListener("click", () => {
    elapsedSec = 0;
    renderTimer();
  });

  renderTimer();
  window.setInterval(() => {
    if (!paused) {
      elapsedSec += 1;
      renderTimer();
    }
  }, 1000);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initDefenseGuide, { once: true });
} else {
  initDefenseGuide();
}
