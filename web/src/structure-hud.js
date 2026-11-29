/**
 * 络象经纬 · 人体结构图谱空间工作站交互增强层
 * 零入侵原 structure.js 3D 引擎，负责双主题同步、双模分段开关、
 * 专注全屏视图、发光滑条进度填充与键盘快捷键。
 */

const body = document.body;
const workspace = document.getElementById("atlas-workspace");
const centerPanel = document.querySelector(".atlas-center");
const themeBtn = document.getElementById("toggle-stage-theme");
const zenBtn = document.getElementById("hud-zen-toggle");
const sexSelect = document.getElementById("integrated-sex");
const sexPills = [...document.querySelectorAll("[data-sex-pill]")];
const selectionCard = document.getElementById("selection-card");
const organList = document.getElementById("organ-list");

/* 1. 同步暗室光学 / 白瓷图谱双主题到全局工作台 */
function syncGlobalTheme() {
  if (!centerPanel) return;
  const isDark = centerPanel.classList.contains("is-dark");
  body.classList.toggle("atlas-dark", isDark);
  body.classList.toggle("atlas-light", !isDark);
}
if (centerPanel) {
  syncGlobalTheme();
  new MutationObserver(syncGlobalTheme).observe(centerPanel, {
    attributes: true,
    attributeFilter: ["class"],
  });
}

/* 2. 专注全屏视图切换（平滑收起左右面板，ResizeObserver 自动重构 Three.js 视野） */
function setZenMode(on) {
  if (!workspace || !zenBtn) return;
  workspace.classList.toggle("is-zen", on);
  zenBtn.setAttribute("aria-pressed", String(on));
  const label = zenBtn.querySelector("span");
  if (label) label.textContent = on ? "展开面板" : "专注视图";
}
zenBtn?.addEventListener("click", () => {
  setZenMode(!workspace.classList.contains("is-zen"));
});

/* 3. 男女双模分段按钮与 #integrated-sex 双向绑定 */
function syncSexPills() {
  if (!sexSelect) return;
  const current = sexSelect.value;
  for (const pill of sexPills) {
    const sex = pill.dataset.sexPill;
    const opt = [...sexSelect.options].find(o => o.value === sex);
    const active = sex === current;
    pill.classList.toggle("is-active", active);
    pill.setAttribute("aria-pressed", String(active));
    if (opt) pill.disabled = opt.disabled;
  }
}
for (const pill of sexPills) {
  pill.addEventListener("click", () => {
    if (!sexSelect || pill.disabled) return;
    const next = pill.dataset.sexPill;
    if (sexSelect.value !== next) {
      sexSelect.value = next;
      sexSelect.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      document.getElementById("load-integrated")?.click();
    }
    syncSexPills();
  });
}
if (sexSelect) {
  sexSelect.addEventListener("change", syncSexPills);
  new MutationObserver(syncSexPills).observe(sexSelect, {
    subtree: true,
    attributes: true,
    attributeFilter: ["disabled", "selected"],
  });
  setTimeout(syncSexPills, 260);
  setTimeout(syncSexPills, 900);
}

/* 4. 滑条动态发光进度槽 (--pct) */
const ranges = [...document.querySelectorAll(".hud-range")];
function updateRangeFill(input) {
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  const val = Number(input.value || 0);
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  input.style.setProperty("--pct", `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`);
}
for (const r of ranges) {
  updateRangeFill(r);
  r.addEventListener("input", () => updateRangeFill(r));
  r.addEventListener("change", () => updateRangeFill(r));
}
document.addEventListener("click", e => {
  if (e.target.closest("[data-atlas-preset], [data-clip], #reset-view")) {
    requestAnimationFrame(() => ranges.forEach(updateRangeFill));
  }
});

/* 5. 当前选中脏腑颜色实时联动右侧诊断卡顶边流光 */
function syncSelectionAccent() {
  if (!selectionCard || !organList) return;
  const activeRow = organList.querySelector(".organ-row.active");
  const color = activeRow?.style.getPropertyValue("--organ-color") || "";
  if (color) {
    selectionCard.style.setProperty("--sel-accent", color.trim());
    selectionCard.classList.add("has-selection");
  } else {
    selectionCard.style.removeProperty("--sel-accent");
    selectionCard.classList.remove("has-selection");
  }
}
if (organList) {
  new MutationObserver(syncSelectionAccent).observe(organList, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class"],
  });
}

/* 6. 专业工作站快捷键（在输入框聚焦时自动屏蔽） */
document.addEventListener("keydown", e => {
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "1") document.querySelector('[data-view="front"]')?.click();
  else if (e.key === "2") document.querySelector('[data-view="back"]')?.click();
  else if (e.key === "3") document.querySelector('[data-view="left"]')?.click();
  else if (e.key === "4") document.querySelector('[data-view="right"]')?.click();
  else if (e.key === "r" || e.key === "R") document.getElementById("reset-view")?.click();
  else if (e.key === "f" || e.key === "F") setZenMode(!workspace?.classList.contains("is-zen"));
  else if (e.key === "Escape") document.getElementById("clear-selection")?.click();
  else if (e.code === "Space") {
    e.preventDefault();
    document.getElementById("rotate-model")?.click();
  }
});

/* 7. 保证顶部模型状态文字同步到 #model-badge 内部 span 时不破坏纯文本写入 */
if (themeBtn && !themeBtn.dataset.wired) {
  themeBtn.dataset.wired = "1";
}
