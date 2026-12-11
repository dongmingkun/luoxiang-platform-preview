/**
 * 络象经纬 · 望闻问切四诊合参与寸关尺虚拟号脉前端交互控制器
 */

import {
  PULSE_PROFILES,
  PULSE_POSITIONS,
  SIZHEN_FEATURES,
  TEACHING_CASES,
  evaluatePulseAtPressure,
  samplePulseWave,
  fourDiagEngine,
} from "./sizhen-ml.js?v=20261211sz";

const state = {
  activeTab: "pulse",
  activeCaseId: "case_kidneyYang",
  pulseId: "chenchi",
  fingerPressure: 0.86,
  activePos: "chiR",
  selected: new Set(),
};

// DOM references
const casePillsEl = document.getElementById("sz-case-pills");
const resetBtn = document.getElementById("sz-reset-btn");
const sumTabs = [...document.querySelectorAll(".sz-sum-tab")];
const panes = {
  pulse: document.getElementById("pane-pulse"),
  wang: document.getElementById("pane-wang"),
  wen: document.getElementById("pane-wen"),
  ask: document.getElementById("pane-ask"),
};

const pulseCanvas = document.getElementById("pulse-canvas");
const pulseCtx = pulseCanvas?.getContext("2d");
const pressureSlider = document.getElementById("pressure-slider");
const pressureReadout = document.getElementById("pressure-readout");
const pulseScopeTitle = document.getElementById("pulse-scope-title");
const pulseFeelTag = document.getElementById("pulse-feel-tag");
const handLeftEl = document.getElementById("hand-left");
const handRightEl = document.getElementById("hand-right");
const ckOrganReadout = document.getElementById("ck-organ-readout");
const pulseTypeGrid = document.getElementById("pulse-type-grid");
const pulseClassicBox = document.getElementById("pulse-classic-box");

// ===================== 1. 预设教学脉案与 Tab 切换 =====================
function loadCase(caseId) {
  const c = TEACHING_CASES.find(item => item.id === caseId) || TEACHING_CASES[0];
  state.activeCaseId = c.id;
  state.pulseId = c.pulseId;
  state.fingerPressure = c.fingerPressure;
  state.activePos = c.activePos;
  state.selected = new Set(c.features);
  if (pressureSlider) pressureSlider.value = String(Math.round(c.fingerPressure * 100));
  renderAll();
}

function resetToPing() {
  state.activeCaseId = "";
  state.pulseId = "ping";
  state.fingerPressure = 0.5;
  state.activePos = "guanR";
  state.selected = new Set();
  if (pressureSlider) pressureSlider.value = "50";
  renderAll();
}

function switchTab(tab) {
  state.activeTab = tab;
  sumTabs.forEach(btn => {
    const on = btn.dataset.tab === tab;
    btn.classList.toggle("is-active", on);
    btn.setAttribute("aria-selected", on ? "true" : "false");
  });
  Object.entries(panes).forEach(([key, el]) => {
    if (el) el.hidden = key !== tab;
  });
}

// ===================== 2. 渲染经典脉案栏 & 寸关尺 & 脉象选择器 =====================
function renderCasePills() {
  if (!casePillsEl) return;
  casePillsEl.innerHTML = TEACHING_CASES.map(c => {
    const cls = [
      "sz-case-pill",
      c.id === state.activeCaseId ? "is-active" : "",
      c.id === "case_conflict" ? "is-conflict" : "",
    ].filter(Boolean).join(" ");
    return `<button type="button" class="${cls}" data-case="${c.id}" title="${c.note}">${c.title}</button>`;
  }).join("");
  casePillsEl.querySelectorAll("[data-case]").forEach(btn => {
    btn.addEventListener("click", () => loadCase(btn.dataset.case));
  });
}

function renderCunkou() {
  const leftPositions = PULSE_POSITIONS.filter(p => p.hand === "左");
  const rightPositions = PULSE_POSITIONS.filter(p => p.hand === "右");
  const mkBtns = list => list.map(pos => {
    const on = pos.id === state.activePos ? " is-active" : "";
    return `<button type="button" class="ck-btn${on}" data-pos="${pos.id}"><b>${pos.hand}${pos.part}</b><span>${pos.zang.split(" / ")[0]}</span></button>`;
  }).join("");
  if (handLeftEl) handLeftEl.innerHTML = mkBtns(leftPositions);
  if (handRightEl) handRightEl.innerHTML = mkBtns(rightPositions);

  document.querySelectorAll(".ck-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      state.activePos = btn.dataset.pos;
      renderPulseDetails();
      renderSummaryBar();
    });
  });
}

function renderPulseTypes() {
  if (!pulseTypeGrid) return;
  pulseTypeGrid.innerHTML = Object.values(PULSE_PROFILES).map(p => {
    const on = p.id === state.pulseId ? " is-active" : "";
    return `<button type="button" class="pt-btn${on}" data-pulse="${p.id}"><b>${p.short}</b><small>${p.bpm} 次/分</small></button>`;
  }).join("");
  pulseTypeGrid.querySelectorAll("[data-pulse]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.pulseId = btn.dataset.pulse;
      state.activeCaseId = "";
      const pref = PULSE_PROFILES[state.pulseId]?.depthPref ?? 0.5;
      state.fingerPressure = pref;
      if (pressureSlider) pressureSlider.value = String(Math.round(pref * 100));
      renderAll();
    });
  });
}

function renderPulseDetails() {
  const ev = evaluatePulseAtPressure(state.pulseId, state.fingerPressure);
  const posObj = PULSE_POSITIONS.find(p => p.id === state.activePos) || PULSE_POSITIONS[5];
  const organRead = ev.profile.organFocus[posObj.id] || posObj.zang;

  if (pulseScopeTitle) pulseScopeTitle.textContent = `${posObj.hand}${posObj.part}（${posObj.zang}） · ${ev.profile.name}`;
  if (pulseFeelTag) pulseFeelTag.textContent = ev.feelQuality;
  if (pressureReadout) pressureReadout.textContent = `${ev.depthLabel} · 指力 ${Math.round(state.fingerPressure * 100)}%`;

  document.getElementById("pm-bpm").textContent = String(ev.bpm);
  document.getElementById("pm-h1").textContent = ev.h1.toFixed(2);
  document.getElementById("pm-h3").textContent = ev.h3Ratio.toFixed(2);
  document.getElementById("pm-h4").textContent = ev.h4Ratio.toFixed(2);
  document.getElementById("pm-h5").textContent = ev.h5Ratio.toFixed(2);
  document.getElementById("pm-fd").textContent = ev.floatDeepRatio.toFixed(2);

  if (ckOrganReadout) {
    ckOrganReadout.innerHTML = `<b>当前按诊部：${posObj.hand}${posObj.part}（候${posObj.zang}）</b> — ${posObj.desc}；当前指下感应：<strong>${organRead}</strong>。`;
  }
  if (pulseClassicBox) {
    pulseClassicBox.innerHTML = `<b>经典脉诀溯源：</b>${ev.profile.classic}<br/><b>脉理简析：</b>${ev.profile.meaning}`;
  }
  renderCunkou();
}

// ===================== 3. 动态 SVG 舌象绘景 + 望/闻/问分组芯片 =====================
function updateTongueSvg() {
  const s = state.selected;
  const stopIn = document.getElementById("tg-stop-inner");
  const stopOut = document.getElementById("tg-stop-outer");
  const body = document.getElementById("tg-body");
  const teeth = document.getElementById("tg-teeth");
  const fissures = document.getElementById("tg-fissures");
  const coat = document.getElementById("tg-coat");
  const coatC = document.getElementById("tg-coat-c");
  const petechiae = document.getElementById("tg-petechiae");
  const cap = document.getElementById("tongue-caption");
  if (!stopIn || !body) return;

  // 舌质色泽
  let colorName = "淡红（平和）";
  if (s.has("w_tongue_purple")) {
    stopIn.setAttribute("stop-color", "#9b6482");
    stopOut.setAttribute("stop-color", "#6e3d5b");
    colorName = "紫暗瘀象";
  } else if (s.has("w_tongue_red")) {
    stopIn.setAttribute("stop-color", "#df535a");
    stopOut.setAttribute("stop-color", "#b82935");
    colorName = "红绛偏热";
  } else if (s.has("w_tongue_pale")) {
    stopIn.setAttribute("stop-color", "#f6c9cf");
    stopOut.setAttribute("stop-color", "#e4a8b1");
    colorName = "淡白虚寒";
  } else {
    stopIn.setAttribute("stop-color", "#ee9ba7");
    stopOut.setAttribute("stop-color", "#d57484");
  }

  // 舌体形态（胖大 vs 瘦薄）
  let shapeName = "舌体适中";
  if (s.has("w_shape_teeth")) {
    body.setAttribute("d", "M38 28 C28 88 34 158 100 202 C166 158 172 88 162 28 Q100 18 38 28 Z");
    teeth.setAttribute("opacity", "0.95");
    shapeName = "胖大边有齿痕";
  } else if (s.has("w_shape_thin")) {
    body.setAttribute("d", "M56 30 C48 86 54 154 100 194 C146 154 152 86 144 30 Q100 22 56 30 Z");
    teeth.setAttribute("opacity", "0");
    shapeName = "瘦薄有裂纹";
  } else {
    body.setAttribute("d", "M46 28 C36 86 42 156 100 198 C158 156 164 86 154 28 Q100 18 46 28 Z");
    teeth.setAttribute("opacity", "0");
  }

  fissures.setAttribute("opacity", s.has("w_shape_thin") ? "0.9" : "0");
  petechiae.setAttribute("opacity", s.has("w_tongue_purple") ? "0.95" : "0");

  // 舌苔厚薄
  let coatName = "薄白润苔";
  if (s.has("w_coat_greasy")) {
    coatC.setAttribute("stop-color", "#f7f1d4");
    coatC.setAttribute("stop-opacity", "0.94");
    coat.setAttribute("rx", "48");
    coat.setAttribute("ry", "66");
    coatName = "白厚腻苔";
  } else if (s.has("w_coat_less")) {
    coatC.setAttribute("stop-opacity", "0.14");
    coat.setAttribute("rx", "26");
    coat.setAttribute("ry", "36");
    coatName = "少苔/花剥";
  } else {
    coatC.setAttribute("stop-color", "#f7f4ea");
    coatC.setAttribute("stop-opacity", "0.52");
    coat.setAttribute("rx", "38");
    coat.setAttribute("ry", "54");
  }

  if (cap) cap.textContent = `当前绘景：舌${colorName} · ${shapeName} · ${coatName}`;
}

function renderModalityGroups(modKey, containerId, hints) {
  const box = document.getElementById(containerId);
  if (!box) return;
  const feats = SIZHEN_FEATURES.filter(f => f.mod === modKey);
  const grouped = new Map();
  for (const f of feats) {
    if (!grouped.has(f.group)) grouped.set(f.group, []);
    grouped.get(f.group).push(f);
  }
  box.innerHTML = [...grouped.entries()].map(([gName, items]) => {
    const chips = items.map(f => {
      const on = state.selected.has(f.id) ? " is-on" : "";
      return `<button type="button" class="sz-chip${on}" data-feat="${f.id}">${f.label}</button>`;
    }).join("");
    return `<div class="sz-group">
      <div class="sz-group-title"><span>${gName}</span><small>${hints[gName] || "点击多选"}</small></div>
      <div class="sz-chip-wrap">${chips}</div>
    </div>`;
  }).join("");

  box.querySelectorAll("[data-feat]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.feat;
      state.activeCaseId = "";
      if (state.selected.has(id)) state.selected.delete(id);
      else state.selected.add(id);
      renderAll();
    });
  });
}

function renderSummaryBar() {
  const posObj = PULSE_POSITIONS.find(p => p.id === state.activePos) || PULSE_POSITIONS[5];
  const pObj = PULSE_PROFILES[state.pulseId] || PULSE_PROFILES.ping;
  document.getElementById("sum-pulse").textContent = `${pObj.short} · ${posObj.hand}${posObj.part}`;

  const byMod = { wang: [], wen: [], ask: [] };
  for (const f of SIZHEN_FEATURES) {
    if (state.selected.has(f.id) && byMod[f.mod]) byMod[f.mod].push(f.label);
  }
  document.getElementById("cnt-wang").textContent = `${byMod.wang.length} 项`;
  document.getElementById("cnt-wen").textContent = `${byMod.wen.length} 项`;
  document.getElementById("cnt-ask").textContent = `${byMod.ask.length} 项`;
  document.getElementById("sum-wang").textContent = byMod.wang.length ? byMod.wang.slice(0, 2).join(" · ") : "未选异常舌色";
  document.getElementById("sum-wen").textContent = byMod.wen.length ? byMod.wen.slice(0, 2).join(" · ") : "语声气息平和";
  document.getElementById("sum-ask").textContent = byMod.ask.length ? byMod.ask.slice(0, 2).join(" · ") : "待选十问主症";
}

// ===================== 4. 右侧多模态 ML 辨证看板渲染 =====================
function renderMLEngine() {
  const res = fourDiagEngine.infer([...state.selected], state.pulseId);

  document.getElementById("sz-cv-pill").textContent =
    `5-Fold CV ${(fourDiagEngine.cvAccuracy * 100).toFixed(1)}% · ${fourDiagEngine.trainMs.toFixed(0)}ms`;
  document.getElementById("sz-top-name").textContent = res.top.name;
  document.getElementById("sz-top-sub").textContent = res.top.subtitle;
  document.getElementById("sz-top-conf").textContent = `${res.confidencePct}%`;
  document.getElementById("sz-entropy").textContent = `香农熵 H = ${res.normEntropy.toFixed(2)}`;

  // 脉证一致性预警
  const consBox = document.getElementById("sz-consistency");
  consBox.className = `sz-consistency is-${res.consistency.status}`;
  document.getElementById("sz-cons-title").textContent = res.consistency.label;
  document.getElementById("sz-cons-desc").textContent = res.consistency.detail;

  // 证型概率排序 Top 4
  const probBox = document.getElementById("sz-prob-list");
  probBox.innerHTML = res.ranked.slice(0, 4).map(r => {
    const pct = (r.prob * 100).toFixed(1);
    return `<div class="sz-prob-row">
      <span>${r.name.split(" / ")[0]}</span>
      <div class="sz-prob-bar"><div class="sz-prob-fill" style="width:${pct}%;background:${r.accent}"></div></div>
      <span class="sz-prob-pct">${pct}%</span>
    </div>`;
  }).join("");

  // 四诊模态贡献度（望/闻/问/切）
  const ms = res.modalityShare;
  const MOD_META = [
    { key: "wang", name: "望诊", color: "#f3c76b" },
    { key: "wen", name: "闻诊", color: "#8ad4b8" },
    { key: "ask", name: "问诊", color: "#6aa9f0" },
    { key: "pulse", name: "切脉", color: "#e36d5b" },
  ];
  document.getElementById("sz-mod-stack").innerHTML = MOD_META.map(m =>
    `<span style="width:${ms[m.key]}%;background:${m.color}" title="${m.name} ${ms[m.key]}%"></span>`
  ).join("");
  document.getElementById("sz-mod-legend").innerHTML = MOD_META.map(m =>
    `<span><i style="background:${m.color}"></i>${m.name} ${ms[m.key]}%</span>`
  ).join("");

  // 八纲辨证双极指示针（映射到 10%..90%）
  const toPct = v => `${Math.round(50 + v * 40)}%`;
  document.getElementById("bg-yinyang").style.left = toPct(res.bagang.yangBias);
  document.getElementById("bg-coldheat").style.left = toPct(res.bagang.heatBias);
  document.getElementById("bg-defex").style.left = toPct(res.bagang.excessBias);
  document.getElementById("bg-stag").style.left = `${Math.round(14 + res.bagang.stagBias * 74)}%`;

  // 信息增益主动追问（ΔH）
  const alBox = document.getElementById("sz-al-btns");
  const modLabel = { wang: "望", wen: "闻", ask: "问" };
  alBox.innerHTML = res.suggestions.map(s =>
    `<button type="button" class="sz-al-btn" data-add-feat="${s.id}">+${modLabel[s.mod] || ""}·${s.label}（ΔH ${s.deltaH.toFixed(2)}）</button>`
  ).join("");
  alBox.querySelectorAll("[data-add-feat]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.activeCaseId = "";
      state.selected.add(btn.dataset.addFeat);
      renderAll();
    });
  });

  // 资深中医教学思辨 & 3D 联动链接
  const f = res.top.formula;
  document.getElementById("ms-principle").textContent = res.masterNote.principle;
  document.getElementById("ms-formula").textContent =
    `${f.name}（${f.actions}）· 组成药味：${f.herbs.join("、")}（教学方例，不含剂量）`;
  document.getElementById("ms-acupoints").textContent = res.masterNote.acupoints;
  document.getElementById("ms-insight").textContent = res.masterNote.insight;

  const jumpUrl = `index.html?demo=1&case=${encodeURIComponent(res.top.id)}&qifield=1&scan=1&twin=dyn`;
  document.getElementById("sz-jump-3d").href = jumpUrl;
  const heroJump = document.getElementById("hero-3d-jump");
  if (heroJump) heroJump.href = jumpUrl;
}

// ===================== 5. 实时 60fps 脉搏波物理示波器 Canvas =====================
let wavePhase = 0;
let lastFrameTs = performance.now();

function drawPulseScope(ts) {
  const dt = Math.min(0.05, (ts - lastFrameTs) / 1000);
  lastFrameTs = ts;
  if (pulseCtx && pulseCanvas) {
    const ev = evaluatePulseAtPressure(state.pulseId, state.fingerPressure);
    const beatsPerSec = ev.bpm / 60;
    wavePhase = (wavePhase + dt * beatsPerSec) % 1;

    const w = pulseCanvas.width;
    const h = pulseCanvas.height;
    pulseCtx.clearRect(0, 0, w, h);

    // 1. 宣纸墨绿细网格（示波标尺）
    pulseCtx.strokeStyle = "rgba(107, 224, 196, 0.10)";
    pulseCtx.lineWidth = 1;
    for (let x = 0; x < w; x += 34) {
      pulseCtx.beginPath(); pulseCtx.moveTo(x, 0); pulseCtx.lineTo(x, h); pulseCtx.stroke();
    }
    for (let y = 24; y < h; y += 28) {
      pulseCtx.beginPath(); pulseCtx.moveTo(0, y); pulseCtx.lineTo(w, y); pulseCtx.stroke();
    }

    // 2. 脉搏波形轨迹（3.2 个心动周期横向流动）
    const baseY = h - 24;
    const maxAmpPx = h - 48;
    const cyclesVisible = 3.2;

    // 渐变填充
    const grad = pulseCtx.createLinearGradient(0, 20, 0, baseY);
    grad.addColorStop(0, "rgba(243, 205, 122, 0.34)");
    grad.addColorStop(0.55, "rgba(82, 236, 196, 0.14)");
    grad.addColorStop(1, "rgba(82, 236, 196, 0.0)");

    pulseCtx.beginPath();
    for (let x = 0; x <= w; x += 2) {
      const ph = ((x / w) * cyclesVisible - wavePhase + 4) % 1;
      const val = samplePulseWave(ph, ev);
      const y = baseY - val * maxAmpPx;
      if (x === 0) pulseCtx.moveTo(x, y);
      else pulseCtx.lineTo(x, y);
    }
    pulseCtx.strokeStyle = "#f4cf7a";
    pulseCtx.lineWidth = 2.4;
    pulseCtx.shadowColor = "rgba(244, 207, 122, 0.65)";
    pulseCtx.shadowBlur = 8;
    pulseCtx.stroke();
    pulseCtx.shadowBlur = 0;

    // 波形下方微光面积
    pulseCtx.lineTo(w, baseY);
    pulseCtx.lineTo(0, baseY);
    pulseCtx.closePath();
    pulseCtx.fillStyle = grad;
    pulseCtx.fill();

    // 3. 右侧扫描光标点 + 脉图特征角注
    const headPh = (cyclesVisible - wavePhase + 4) % 1;
    const headY = baseY - samplePulseWave(headPh, ev) * maxAmpPx;
    pulseCtx.beginPath();
    pulseCtx.arc(w - 6, headY, 4.5, 0, Math.PI * 2);
    pulseCtx.fillStyle = "#7cf7d7";
    pulseCtx.fill();

    pulseCtx.fillStyle = "rgba(248, 224, 162, 0.82)";
    pulseCtx.font = "600 11px sans-serif";
    pulseCtx.fillText(`候位：${ev.depthShort}  ·  ${ev.bpm} 次/分  ·  h₁=${ev.h1.toFixed(2)}  h₃/h₁=${ev.h3Ratio.toFixed(2)}`, 12, 18);
  }
  requestAnimationFrame(drawPulseScope);
}

// ===================== 6. 统一渲染与事件绑定 =====================
function renderAll() {
  renderCasePills();
  renderPulseTypes();
  renderPulseDetails();
  renderModalityGroups("wang", "wang-groups", {
    舌质: "观察舌体色泽（点击实时重绘左侧舌图）",
    舌形: "观察胖瘦、齿痕与裂纹",
    舌苔: "观察舌苔厚薄润燥",
    面色: "望神色荣枯与寒热",
  });
  renderModalityGroups("wen", "wen-groups", {
    语声: "听语声强弱清浊",
    气息: "辨呼吸叹息节律",
    痰音: "听咳喘痰鸣",
    气味: "辨口气与分泌物偏性",
  });
  renderModalityGroups("ask", "ask-groups", {
    寒热: "一问寒热（辨阴阳表里）",
    汗液: "二问汗液（自汗/盗汗）",
    头身: "三问头身腰膝",
    二便: "四问二便清浊频次",
    饮食: "五问饮食口渴痰饮",
    胸腹情志: "六问胸腹情志与睡眠",
  });
  updateTongueSvg();
  renderSummaryBar();
  renderMLEngine();
}

// Event bindings
sumTabs.forEach(btn => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));
resetBtn?.addEventListener("click", resetToPing);

pressureSlider?.addEventListener("input", () => {
  state.fingerPressure = Number(pressureSlider.value) / 100;
  renderPulseDetails();
});

document.querySelectorAll(".pressure-stops button[data-p]").forEach(btn => {
  btn.addEventListener("click", () => {
    const val = Number(btn.dataset.p);
    state.fingerPressure = val / 100;
    if (pressureSlider) pressureSlider.value = String(val);
    renderPulseDetails();
  });
});

// URL 参数深链支持：?case=case_conflict 或 ?tab=wang
const params = new URLSearchParams(window.location.search);
const initCase = params.get("case");
const initTab = params.get("tab");
loadCase(initCase || "case_kidneyYang");
if (initTab && panes[initTab]) switchTab(initTab);
requestAnimationFrame(drawPulseScope);
