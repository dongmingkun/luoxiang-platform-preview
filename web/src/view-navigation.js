import { MOUSE, TOUCH } from "three";

// Flush the last drag's damping before applying an absolute saved view.
export function settleViewMotion(controls) {
  const damping=controls.enableDamping;
  controls.enableDamping=false;
  controls.update();
  controls.enableDamping=damping;
}

// Each viewer has one camera and one visible drag selector. Pan translates camera
// and target together, keeping model coordinates, labels and teaching records fixed.
export function mountViewNavigation(controls, stopOrbit) {
  const canvas = controls.domElement;
  const buttons = [...document.querySelectorAll("button[data-drag-mode]")];
  const hint = document.querySelector("[data-drag-hint]");
  const rotateHint = hint?.textContent;
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.mouseButtons.RIGHT = MOUSE.PAN;
  controls.touches.TWO = TOUCH.DOLLY_PAN;
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", "三维观察区，可用方向键平移");
  controls.listenToKeyEvents(canvas);
  function setMode(mode) {
    const pan = mode === "pan";
    canvas.dataset.dragMode = mode;
    controls.mouseButtons.LEFT = pan ? MOUSE.PAN : MOUSE.ROTATE;
    controls.touches.ONE = pan ? TOUCH.PAN : TOUCH.ROTATE;
    if (pan) stopOrbit();
    for (const button of buttons) {
      const active = button.dataset.dragMode === mode;
      button.setAttribute("aria-pressed", String(active));
      button.classList.toggle("is-on", active);
    }
    if (hint) hint.textContent = pan ? "拖动平移 · 滚轮或双指缩放" : rotateHint;
    canvas.dispatchEvent(new CustomEvent("tcm:drag-mode", {bubbles:true, detail:mode}));
  }
  function setAvailable(available) {
    for (const button of buttons) button.disabled = !available;
  }
  for (const button of buttons) button.addEventListener("click", () => setMode(button.dataset.dragMode));
  canvas.addEventListener("pointerdown", event => {
    if (controls.autoRotate && (canvas.dataset.dragMode === "pan" || event.button===2 || event.shiftKey || event.ctrlKey || event.metaKey)) stopOrbit();
  });
  setMode("rotate");
  return {setMode, setAvailable};
}

// Track the whole gesture. A drag that ends back at its starting point and a
// two-finger pinch must never produce an organ selection or a student's answer.
export function onModelTap(canvas, select) {
  let start = null;
  function moved(event) {
    return Math.hypot(event.clientX-start.x, event.clientY-start.y) > 5;
  }
  canvas.addEventListener("pointerdown", event => {
    start = !start && event.isPrimary && event.button===0 && !event.shiftKey && !event.ctrlKey && !event.metaKey
      ? {id:event.pointerId, x:event.clientX, y:event.clientY} : null;
  });
  canvas.addEventListener("pointermove", event => {
    if (start?.id===event.pointerId && moved(event)) start=null;
  });
  canvas.addEventListener("pointercancel", () => { start=null; });
  canvas.addEventListener("pointerup", event => {
    const tap = start?.id===event.pointerId && !moved(event) && !event.defaultPrevented;
    start=null;
    if (tap) select(event);
  });
}
