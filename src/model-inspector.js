import * as THREE from "three";
import { onModelTap } from "./view-navigation.js";

import { CLASSIC, STANDARD, ROUTE, POINT } from "./atlas-reference.js";

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value) node.textContent = value;
  return node;
}

export function modelInfoCard(host, onClose = () => {}) {
  const card = element("aside", "model-info-card");
  const category = element("p", "model-info-category");
  const title = element("h3");
  const description = element("p", "model-info-description");
  const actions = element("div", "model-info-actions");
  const close = element("button", "model-info-close", "×");
  close.type = "button";
  close.setAttribute("aria-label", "关闭信息卡");
  card.setAttribute("aria-label", "三维信息卡");
  title.setAttribute("aria-live", "polite");
  card.hidden = true;
  card.append(category, title, description, actions, close);
  host.append(card);
  close.addEventListener("click", () => {
    card.hidden = true;
    onClose();
  });
  card.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.stopPropagation();
      close.click();
    }
  });
  return {
    card,
    actions,
    hide() { card.hidden = true; },
    show(kind, heading, detail) {
      category.textContent = kind;
      title.textContent = heading;
      description.textContent = detail;
      actions.replaceChildren();
      card.hidden = false;
    },
  };
}

export class MeridianInspector {
  constructor(host, canvas, camera) {
    this.host = host;
    this.camera = camera;
    this.canvas = canvas;
    this.ray = new THREE.Raycaster();
    this.ray.params.Line.threshold = 0.032;
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)");
    this.info = modelInfoCard(host, () => this.clear());
    this.info.card.classList.add("meridian-info");
    this.info.card.style.zIndex = "18";
    this.index = element("button", "meridian-index-toggle", "经脉索引");
    this.index.type = "button";
    this.index.hidden = true;
    this.index.addEventListener("click", () => this.openIndex());
    host.append(this.index);
    this.hover = element("span", "point-hover");
    this.hover.hidden = true;
    host.append(this.hover);
    canvas.addEventListener("pointermove", event => {
      this.hover.hidden = true;
      if (event.pointerType !== "mouse" || event.buttons || !this.system?.group.visible || this.host.classList.contains("ink-active")) {
        canvas.style.cursor = "";
        return;
      }
      const matches = this.nearby(event, canvas);
      if (matches.length) {
        canvas.style.cursor = "pointer";
        const {entry,point,distance} = matches[0];
        this.hover.textContent = matches[1]?.distance <= distance + 5 ? "相邻穴位 · 点击选择" : this.pointTitle(entry,point);
        this.hover.hidden = false;
        const bounds = host.getBoundingClientRect();
        this.hover.style.left = Math.max(4,Math.min(event.clientX-bounds.left+12,host.clientWidth-this.hover.offsetWidth-4))+"px";
        this.hover.style.top = Math.max(4,event.clientY-bounds.top-30)+"px";
        return;
      }
      if (this.system.style !== "points") {
        const box = canvas.getBoundingClientRect();
        this.ray.setFromCamera(new THREE.Vector2((event.clientX - box.left) / box.width * 2 - 1,
          1 - (event.clientY - box.top) / box.height * 2), this.camera);
        const entries = this.system.meridians.filter(entry => entry.mesh.visible && entry.hitLine);
        const hits = this.ray.intersectObjects(entries.map(entry => entry.hitLine), false);
        if (hits.length) {
          canvas.style.cursor = "pointer";
          this.hover.textContent = `${this.titleOf(hits[0].object.userData.entry)} · 点击查看经脉卡片`;
          this.hover.hidden = false;
          const bounds = host.getBoundingClientRect();
          this.hover.style.left = Math.max(4,Math.min(event.clientX-bounds.left+12,host.clientWidth-this.hover.offsetWidth-4))+"px";
          this.hover.style.top = Math.max(4,event.clientY-bounds.top-30)+"px";
          return;
        }
      }
      canvas.style.cursor = "";
    });
    for (const type of ["pointerleave","pointerdown"]) canvas.addEventListener(type, () => {this.hover.hidden=true;});
    onModelTap(canvas, event => {
      if (this.pick(event, canvas)) event.preventDefault();
    });
  }

  setSystem(system) {
    this.clear();
    this.system = system;
    this.lastCamera = null;
    this.index.hidden = !system;
    for (const entry of system?.meridians || []) {
      const samples = Math.max(128, entry.mesh.userData.path.points.length);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(entry.curve.getSpacedPoints(samples)));
      line.material.visible = false;
      line.userData.entry = entry;
      entry.hitLine = line;
      system.group.add(line);
      for (const point of entry.acuGroup.children) point.userData.entry = entry;
    }
  }

  setVisible(visible) {
    this.index.hidden = !visible || !this.system;
    if (!visible) this.clear();
  }

  updateVisibility() {
    if (!this.system?.group.visible) return;
    this.camera.updateMatrixWorld();
    const height = Math.max(1,this.canvas.clientHeight);
    const layout = [height,this.camera.zoom,this.camera.fov,this.system.style].join("/");
    if (this.lastCamera?.equals(this.camera.matrixWorld) && layout === this.lastLayout) return;
    this.lastLayout = layout;
    this.lastCamera = this.camera.matrixWorld.clone();
    const eye = new THREE.Vector3(), view = new THREE.Vector3();
    const ortho = this.camera.isOrthographicCamera;
    if (ortho) this.camera.getWorldDirection(view);
    for (const m of this.system.meridians) for (const point of m.acuGroup.children) {
      const perPixel = ortho ? (this.camera.top-this.camera.bottom)/this.camera.zoom/height :
        2*this.camera.position.distanceTo(point.position)*Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2))/height;
      const atlas = this.system.style === "points";
      point.scale.setScalar(THREE.MathUtils.clamp(perPixel*(atlas?4.5:2.5)/.007,atlas?1.2:.7,atlas?3.5:1.85));
      if (!point.userData.normal) continue;
      if (ortho) eye.copy(point.position).addScaledVector(view, -4);
      else eye.copy(this.camera.position);
      const facing = eye.clone().sub(point.position).normalize().dot(point.userData.normal);
      point.visible = facing > -0.08 && !this.system.surface?.occludes(eye, point.position);
    }
  }

  nearby(event, canvas) {
    const box = canvas.getBoundingClientRect();
    this.updateVisibility();
    const candidates = [];
    const reach = event.pointerType === "touch" ? 26 : 15;
    for (const entry of this.system.meridians) for (const point of entry.acuGroup.children) {
      if (!entry.mesh.visible || !entry.acuGroup.visible || !point.visible) continue;
      const p = point.position.clone().project(this.camera);
      if (p.z < -1 || p.z > 1) continue;
      const dx = box.left + (1+p.x)*box.width/2 - event.clientX;
      const dy = box.top + (1-p.y)*box.height/2 - event.clientY;
      const distance = Math.hypot(dx, dy);
      if (distance <= reach) candidates.push({ point, entry, distance });
    }
    return candidates.sort((a,b) => a.distance-b.distance);
  }

  pick(event, canvas) {
    if (!this.system?.group.visible || this.host.classList.contains("ink-active")) return false;
    const candidates = this.nearby(event, canvas);
    if (candidates.length) {
      const first = candidates[0];
      const close = candidates.filter(c => c.distance <= first.distance + (event.pointerType === "touch" ? 9 : 5));
      if (close.length === 1) this.select(first.entry, first.point);
      else {
        this.clear();
        this.info.show("相邻穴位", "选择要查看的穴位", "这些点在当前视角靠得很近。");
        for (const c of close) this.addButton(this.pointTitle(c.entry,c.point), () => this.select(c.entry,c.point));
      }
      return true;
    }
    if (this.system.style === "points") return false;
    const box = canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2((event.clientX - box.left) / box.width * 2 - 1,
      1 - (event.clientY - box.top) / box.height * 2), this.camera);
    const entries = this.system.meridians.filter(entry => entry.mesh.visible && entry.hitLine);
    const intersections = this.ray.intersectObjects(entries.map(entry => entry.hitLine), false);
    const hit = intersections.find(h => !this.system.surface?.occludes(this.ray.ray.origin, h.point))?.object || intersections[0]?.object;
    if (!hit) return false;
    this.select(hit.userData.entry);
    return true;
  }

  clear() {
    this.selection = null;
    this.info.hide();
    if (this.system) this.system.inspected = null;
    if (this.glow) {
      this.glow.removeFromParent();
      this.glow.material.dispose();
      if (this.pointGlow) this.glow.geometry.dispose();
      this.glow = null;
    }
  }

  openIndex() {
    if (!this.system) return;
    this.clear();
    if (this.system.style === "points") {
      this.info.show("穴位分布", "穴位索引", "可按穴名、编码、经脉或左右侧定位。");
      const input = element("input", "point-search");
      input.type = "search";
      input.placeholder = "例如　左 中府　/　LU1";
      input.setAttribute("aria-label", "查找模型穴位");
      const list = element("div", "point-search-results");
      const render = () => {
        list.replaceChildren();
        const words = input.value.trim().toUpperCase().split(/\s+/);
        for (const m of this.system.meridians) for (const point of m.acuGroup.children) {
          const label = this.pointTitle(m, point);
          if (!words.every(w => label.toUpperCase().includes(w))) continue;
          const b = element("button", "", label); b.type = "button";
          b.onclick = () => {
            this.select(m,point);
            this.host.dispatchEvent(new CustomEvent("tcm:locate-point",{detail:point}));
          };
          list.append(b);
        }
        if (!list.children.length) list.textContent = "没有匹配的穴位";
      };
      this.info.actions.append(input,list);
      input.oninput = render; render(); input.focus({preventScroll:true});
      return;
    }
    this.info.show("三维图谱", "经脉索引", "选择经脉定位光流，再点线上的示范穴位，或用下方按钮查看。");
    for (const entry of this.system.meridians) {
      if (!entry.mesh.visible) continue;
      this.addButton(this.titleOf(entry), () => this.select(entry));
    }
  }

  titleOf(entry) {
    const side = { L: "左", R: "右", left: "左", right: "右" }[entry.side];
    const name = entry.name || entry.baseId;
    return side && !/[（(][左右][）)]/.test(name) ? `${name} · ${side}侧` : name;
  }

  pointTitle(entry, point) {
    return point.userData.acupointName + " · " + this.titleOf(entry);
  }

  addButton(label, run) {
    const button = element("button", "", label);
    button.type = "button";
    button.addEventListener("click", run);
    this.info.actions.append(button);
  }

  restore(selection) {
    if (!selection) return;
    const entry = this.system?.meridians.find(route => route.id === selection.id);
    if (!entry?.mesh.visible) return;
    const point = entry.acuGroup.children.find(node => node.userData.acupointName === selection.point);
    this.select(entry, point);
  }

  select(entry, point = null) {
    if (!entry || !this.system?.group.visible) return;
    this.clear();
    this.system.inspected = entry;
    this.pointGlow = Boolean(point);
    const name = point?.userData.acupointName;
    this.selection = { id: entry.id, point: name || null };
    const code = name?.split(" ").at(-1);
    const notice = "模型点位供体表辨认，精确定位请参照标准原文。";
    const detail = point ? `${this.titleOf(entry)}。 ${POINT[code] || ""}${notice}` : ROUTE[entry.referenceId] || "观察教学路径的体表走向。";
    this.info.show(point ? "示范穴位" : "经脉循行", name || this.titleOf(entry), detail);
    // 避让脏腑引线：根据穴位/经脉在视口中的左右象限自动贴靠对侧底角，绝不遮挡胃/心/脾或肺/肝/肾标签
    const anchorPos = point ? point.position : entry.curve?.getPointAt(0.5);
    if (anchorPos && this.camera) {
      const proj = anchorPos.clone().project(this.camera);
      const dockLeft = proj.x >= -0.05;
      this.info.card.classList.toggle("dock-left", dockLeft);
      this.info.card.classList.toggle("dock-right", !dockLeft);
    }
    const link = element("a", "", point ? "查阅经穴定位标准 ↗" : "查阅《灵枢·经脉》↗");
    link.href = point ? STANDARD : CLASSIC;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    this.info.actions.append(link);
    if (point) {
      const material = element("a", "", "查看带教素材");
      material.href = "lab.html?material="+encodeURIComponent(code)+"#source-library";
      this.info.actions.append(material);
    }
    if (point) this.addButton("返回经脉", () => this.select(entry));
    else for (const node of entry.acuGroup.children) {
      this.addButton(node.userData.acupointName, () => this.select(entry, node));
    }
    const geometry = point ? new THREE.SphereGeometry(0.019, 12, 8) : entry.mesh.geometry;
    this.glow = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color: entry.isYin ? 0x73eaff : 0xffd78b, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, opacity: 0.74,
    }));
    this.glow.renderOrder = 11;
    if (point) this.glow.position.copy(point.position);
    this.system.group.add(this.glow);
    this.host.dispatchEvent(new CustomEvent("tcm:meridian-select"));
  }

  tick(seconds) {
    this.updateVisibility();
    const label = this.system?.style === "points" ? "穴位索引" : "经脉索引";
    if (this.index.textContent !== label) this.index.textContent = label;
    if (!this.glow) return;
    const glow = this.reduced.matches ? 0.72 : 0.59 + Math.sin(seconds * 5) * 0.30;
    this.glow.material.opacity = glow;
    if (this.pointGlow) this.glow.scale.setScalar(0.92 + glow * 0.35);
  }
}
