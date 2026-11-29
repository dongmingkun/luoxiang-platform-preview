/**
 * 络象经纬 · 全站国潮动态按钮与水墨微交互引擎
 * 零外部依赖、零存储写入、严格遵守 prefers-reduced-motion：
 * 1) 按钮内鼠标追踪流光 (--bx, --by)
 * 2) 主功能按钮弹性磁吸跟随
 * 3) 点击瞬间水墨金玉涟漪扩散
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
  ".r-btn",
  ".r-btn-primary",
].join(", ");

const MAGNETIC_SELECTOR = [
  ".cs-btn-gold",
  ".cs-btn-jade",
  ".cs-header-cta",
  ".cs-diamond-cue",
  ".lx-btn.primary",
  ".btn.primary",
  ".lab-main .primary",
  ".lab-main .clinic-entry",
  ".clinic-main .open-file",
  ".clinic-main .primary",
  ".studio-body #stage-play",
  ".hud-btn-primary",
].join(", ");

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
        const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 7;
        const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 5;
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
    const style = getComputedStyle(btn);
    if (style.position === "static") return;

    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 1.4;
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
