export function mountStudioNotes(host, scene) {
  const toggle = document.getElementById("btn-ink");
  const tools = document.getElementById("ink-tools");
  const input = document.getElementById("ink-text");
  const status = document.getElementById("ink-status");
  const dialog = document.getElementById("ink-dialog");
  const undo = tools.querySelector("[data-ink-undo]");
  const save = tools.querySelector("[data-ink-save]");
  const modeButtons = [...tools.querySelectorAll("[data-ink-mode]")];
  const layer = document.createElement("canvas");
  layer.className = "stage-ink";
  layer.hidden = true;
  layer.setAttribute("aria-label", "画笔与文字标注画布");
  host.append(layer);
  const context = layer.getContext("2d");
  let mode = "pen", marks = [], photo, stroke, dirty = false, destination;

  function redraw() {
    if (!photo) return;
    const width = layer.width, height = layer.height;
    context.clearRect(0, 0, width, height);
    context.drawImage(photo, 0, 0, width, height);
    const scale = width / Math.max(1, layer.clientWidth);
    context.lineWidth = 3.2 * scale;
    context.lineCap = context.lineJoin = "round";
    context.fillStyle = context.strokeStyle = "#ffcf71";
    for (const mark of marks) {
      context.beginPath();
      if (mark.type === "text") {
        context.font = `bold ${15 * scale}px system-ui, sans-serif`;
        context.textBaseline = "top";
        const x = Math.min(width - 68 * scale, mark.x * width);
        const y = Math.min(height - 23 * scale, mark.y * height);
        const limit = Math.max(58 * scale, width - x - 12 * scale);
        const boxWidth = Math.min(context.measureText(mark.text).width, limit) + 8 * scale;
        context.fillStyle = "#10271ff5";
        context.fillRect(x - 4 * scale, y - 3 * scale, boxWidth, 22 * scale);
        context.fillStyle = "#ffdc90";
        context.fillText(mark.text, x, y, limit);
        continue;
      }
      const [first, ...rest] = mark.points;
      context.moveTo(first.x * width, first.y * height);
      for (const point of rest) context.lineTo(point.x * width, point.y * height);
      if (rest.length) context.stroke();
      else {
        context.arc(first.x * width, first.y * height, context.lineWidth / 2, 0, Math.PI * 2);
        context.fill();
      }
    }
    undo.disabled = save.disabled = !marks.length;
  }

  function snapshot() {
    const { renderer, camera } = scene;
    const source = renderer.domElement;
    layer.width = source.width;
    layer.height = source.height;
    photo = document.createElement("canvas");
    photo.width = source.width;
    photo.height = source.height;
    const frame = photo.getContext("2d");
    const light = frame.createRadialGradient(photo.width / 2, photo.height / 2, 0, photo.width / 2, photo.height / 2, Math.max(photo.width, photo.height) * 0.65);
    light.addColorStop(0, "#224b41");
    light.addColorStop(1, "#091b18");
    frame.fillStyle = light;
    frame.fillRect(0, 0, photo.width, photo.height);
    renderer.render(scene.scene, camera);
    frame.drawImage(source, 0, 0);
    const fontSize = Math.max(10, Math.round(photo.width / 85));
    frame.font = `${fontSize}px system-ui, sans-serif`;
    frame.fillStyle = "#c2dbd1";
    frame.fillText("BodyParts3D © DBCLS · CC BY 4.0 / 教学网格 BY-SA 2.1 JP", fontSize, photo.height - fontSize);
  }

  function setOpen(open) {
    toggle.setAttribute("aria-pressed", String(open));
    layer.hidden = tools.hidden = !open;
    host.classList.toggle("ink-active", open);
    scene.controls.enabled = !open;
    scene.navigation.setAvailable(!open);
    if (open) {
      scene.setAutoRotate(false);
      if (!marks.length) snapshot();
      redraw();
    }
  }

  function pointAt(event) {
    const box = layer.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)),
      y: Math.max(0, Math.min(1, (event.clientY - box.top) / box.height)),
    };
  }

  toggle.addEventListener("click", () => setOpen(layer.hidden));
  for (const button of modeButtons) button.addEventListener("click", () => {
    mode = button.dataset.inkMode;
    input.hidden = mode !== "text";
    for (const other of modeButtons) other.setAttribute("aria-pressed", String(other === button));
    if (mode === "text") input.focus();
  });
  layer.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !event.isPrimary) return;
    const point = pointAt(event);
    if (mode === "text") {
      const text = input.value.trim();
      if (!text) { input.focus(); return; }
      marks.push({ type: "text", text, ...point });
      input.value = "";
    } else {
      stroke = { type: "pen", points: [point] };
      marks.push(stroke);
      layer.setPointerCapture(event.pointerId);
    }
    dirty = true;
    status.textContent = "有待导出的标注";
    redraw();
  });
  layer.addEventListener("pointermove", event => {
    if (!stroke || !event.isPrimary) return;
    stroke.points.push(pointAt(event));
    redraw();
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    layer.addEventListener(name, () => { stroke = null; });
  }
  undo.addEventListener("click", () => {
    marks.pop();
    dirty = Boolean(marks.length);
    status.textContent = dirty ? "有待导出的标注" : "画笔拖动书写。文字输入后点选落点。";
    redraw();
  });

  function exportImage() {
    if (!marks.length) return Promise.resolve(false);
    return new Promise(resolve => layer.toBlob(blob => {
      if (!blob) { status.textContent = "图片生成失败，请重试。"; resolve(false); return; }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "络象经纬-课堂标注.png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      dirty = false;
      status.textContent = "已导出带标注 PNG";
      resolve(true);
    }, "image/png"));
  }
  save.addEventListener("click", exportImage);

  function askBeforeLeaving(url) {
    if (!dirty || url === location.href) return false;
    destination = url;
    if (!dialog.open) dialog.showModal();
    return true;
  }
  document.addEventListener("click", event => {
    const link = event.target.closest?.("a[href]");
    if (!link || link.target || link.download || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
    if (askBeforeLeaving(link.href)) event.preventDefault();
  }, true);
  document.addEventListener("tcm:navigate", event => {
    if (askBeforeLeaving(event.detail.url)) event.preventDefault();
  });
  dialog.querySelector("[data-ink-discard]").addEventListener("click", () => {
    dirty = false;
    marks = [];
    location.href = destination;
  });
  dialog.querySelector("[data-ink-save-leave]").addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    if (await exportImage()) location.href = destination;
    else button.disabled = false;
  });
  window.addEventListener("beforeunload", event => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  toggle.disabled = false;
}
