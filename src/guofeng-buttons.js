/**
 * 络象经纬 · 全站高级物理微交互引擎（弹簧流体滑块 + 光标聚光 + 磁吸 + 水墨涟漪）
 * 零外部依赖、零存储写入、严格遵守 prefers-reduced-motion：
 * 1) 全站分段控制器自动挂载弹簧流体滑块 (.gf-seg-glide)
 * 2) 按钮/卡片光标实时聚光 (--bx, --by)
 * 3) 旗舰主按钮弹性磁吸跟随 (--mag-x, --mag-y)
 * 4) 点击瞬间水墨金玉涟漪扩散 (.gf-ink-ripple)
 */

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const BTN_SELECTOR = [
  "button",
  ".cs-btn-gold",
  ".cs-btn-jade",
  ".cs-quick-btn",
  ".cs-header-cta",
  ".cs-diamond-cue",
  ".nc-jump",
  ".lx-btn",
  ".btn",
  ".clinic-entry",
  ".open-file",
  ".back",
  ".hud-btn-primary",
  ".hud-btn-ghost",
  ".hud-action-btn",
  ".mode-pill",
  ".gp-plaque-gold",
  ".gp-plaque-jade",
  ".gp-slip-dark",
  ".r-btn",
  ".r-btn-primary",
].join(", ");

const MAGNETIC_SELECTOR = [
  ".cs-btn-gold",
  ".cs-btn-jade",
  ".cs-header-cta",
  ".cs-diamond-cue",
  ".gp-plaque-gold",
  ".gp-plaque-jade",
  ".lx-btn.primary",
  ".btn.primary",
  ".lab-main .primary",
  ".lab-main .clinic-entry",
  ".clinic-main .open-file",
  ".clinic-main .primary",
  ".studio-body #stage-play",
  ".studio-body .btn.send",
  ".hud-btn-primary",
  ".r-btn.primary",
  ".r-btn-primary",
].join(", ");

/* 全站支持流体弹簧滑块的分段控件宿主 */
const SEGMENT_HOST_SELECTOR = [
  ".sex-switch",
  ".preset-segmented",
  ".slicer-modes",
  ".inspector-tabs",
  ".drag-tools",
  ".cs-filter-tabs",
  ".lab-main .sex-toggle",
  ".lesson-switch",
].join(", ");

function findActiveSegmentItem(host) {
  const items = [...host.querySelectorAll(":scope > button, :scope > a")];
  return (
    items.find(
      el =>
        el.getAttribute("aria-selected") === "true" ||
        el.getAttribute("aria-pressed") === "true" ||
        el.classList.contains("is-active") ||
        el.classList.contains("is-on") ||
        el.classList.contains("active"),
    ) || null
  );
}

function initFluidSegments() {
  const hosts = document.querySelectorAll(SEGMENT_HOST_SELECTOR);
  for (const host of hosts) {
    if (host.dataset.gfSegInit) continue;
    host.dataset.gfSegInit = "1";
    host.classList.add("gf-seg-host");

    const glide = document.createElement("span");
    glide.className = "gf-seg-glide";
    glide.setAttribute("aria-hidden", "true");
    host.prepend(glide);

    let firstSync = true;
    const sync = () => {
      const active = findActiveSegmentItem(host);
      if (!active || !active.offsetWidth || !active.offsetHeight) {
        glide.style.opacity = "0";
        return;
      }
      if (firstSync) {
        glide.style.transition = "none";
      }
      glide.style.width = `${active.offsetWidth}px`;
      glide.style.height = `${active.offsetHeight}px`;
      glide.style.transform = `translate3d(${active.offsetLeft}px, ${active.offsetTop}px, 0)`;
      glide.style.opacity = "1";
      if (firstSync) {
        void glide.offsetWidth;
        glide.style.transition = "";
        firstSync = false;
      }
    };

    requestAnimationFrame(sync);
    setTimeout(sync, 180);

    host.addEventListener("click", () => requestAnimationFrame(sync));

    if ("MutationObserver" in window) {
      const mo = new MutationObserver(() => requestAnimationFrame(sync));
      mo.observe(host, {
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "aria-selected", "aria-pressed"],
      });
    }
    if ("ResizeObserver" in window) {
      new ResizeObserver(() => requestAnimationFrame(sync)).observe(host);
    }
    window.addEventListener("resize", () => requestAnimationFrame(sync), { passive: true });
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initFluidSegments, { once: true });
} else {
  initFluidSegments();
}

if (!reduceMotion) {
  let activeMagnet = null;

  document.addEventListener(
    "pointermove",
    e => {
      const target = e.target?.closest?.(BTN_SELECTOR);
      if (activeMagnet && activeMagnet !== target) {
        activeMagnet.style.removeProperty("--mag-x");
        activeMagnet.style.removeProperty("--mag-y");
        activeMagnet = null;
      }
      if (!target || target.disabled) return;

      const rect = target.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const rx = ((e.clientX - rect.left) / rect.width) * 100;
      const ry = ((e.clientY - rect.top) / rect.height) * 100;
      target.style.setProperty("--bx", `${rx.toFixed(1)}%`);
      target.style.setProperty("--by", `${ry.toFixed(1)}%`);

      if (target.matches(MAGNETIC_SELECTOR)) {
        const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 6.5;
        const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 4.5;
        target.style.setProperty("--mag-x", `${dx.toFixed(2)}px`);
        target.style.setProperty("--mag-y", `${dy.toFixed(2)}px`);
        activeMagnet = target;
      }
    },
    { passive: true },
  );

  document.addEventListener("pointerleave", () => {
    if (activeMagnet) {
      activeMagnet.style.removeProperty("--mag-x");
      activeMagnet.style.removeProperty("--mag-y");
      activeMagnet = null;
    }
  });

  document.addEventListener("pointerdown", e => {
    const btn = e.target?.closest?.(BTN_SELECTOR);
    if (!btn || btn.disabled) return;
    if (btn.closest(".gf-seg-host")) return; // 分段控件已由流体滑块承载反馈，避免双重叠加
    const style = getComputedStyle(btn);
    if (style.position === "static" || style.overflow === "visible") return;

    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 1.35;
    const ripple = document.createElement("span");
    ripple.className = "gf-ink-ripple";
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
    btn.appendChild(ripple);
    setTimeout(() => ripple.remove(), 660);
  });
}
