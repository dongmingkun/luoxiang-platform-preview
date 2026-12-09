/**
 * 络象经纬 · 中医数字孪生动力学可视化引擎 (TCM Digital Twin Engine)
 * 纯前端离线运行，包含：
 * 1. GPU GLSL 阴阳三焦气机场热力 & 全息断层扫描遥测控制
 * 2. 四阶龙格-库塔 (RK4) 阴阳耦合非线性动力学相空间轨线
 * 3. 五行五脏实时生克能量流网络（点击联动 3D 脏腑聚焦）
 * 4. 傅里叶谐波中医教学脉象波形示波器
 * 5. 十二时辰「子午流注」3D 经脉与昼夜天光同步控制器
 * 严守教学边界：全部参数与波形均为教学仿真模型，非临床诊断或生理测量。
 */

const SHICHEN_LIST = [
  { id: "GB", shichen: "子", organ: "胆经", hour: 0, period: "23–01", polarity: "阳生" },
  { id: "LR", shichen: "丑", organ: "肝经", hour: 2, period: "01–03", polarity: "阴藏" },
  { id: "LU", shichen: "寅", organ: "肺经", hour: 4, period: "03–05", polarity: "阳萌" },
  { id: "LI", shichen: "卯", organ: "大肠", hour: 6, period: "05–07", polarity: "升阳" },
  { id: "ST", shichen: "辰", organ: "胃经", hour: 8, period: "07–09", polarity: "阳盛" },
  { id: "SP", shichen: "巳", organ: "脾经", hour: 10, period: "09–11", polarity: "运化" },
  { id: "HT", shichen: "午", organ: "心经", hour: 12, period: "11–13", polarity: "阳极" },
  { id: "SI", shichen: "未", organ: "小肠", hour: 14, period: "13–15", polarity: "阴萌" },
  { id: "BL", shichen: "申", organ: "膀胱", hour: 16, period: "15–17", polarity: "阳降" },
  { id: "KI", shichen: "酉", organ: "肾经", hour: 18, period: "17–19", polarity: "藏精" },
  { id: "PC", shichen: "戌", organ: "心包", hour: 20, period: "19–21", polarity: "入阴" },
  { id: "TE", shichen: "亥", organ: "三焦", hour: 22, period: "21–23", polarity: "潜阳" },
];

const FIVE_ELEMENTS = [
  { key: "Liver", el: "木", organ: "肝", meridian: "LR", color: "#44d68c", angle: -Math.PI / 2 - (2 * Math.PI) / 5 },
  { key: "Heart", el: "火", organ: "心", meridian: "HT", color: "#f28146", angle: -Math.PI / 2 },
  { key: "Spleen", el: "土", organ: "脾", meridian: "SP", color: "#e9be59", angle: -Math.PI / 2 + (2 * Math.PI) / 5 },
  { key: "Lungs", el: "金", organ: "肺", meridian: "LU", color: "#d5e8f2", angle: -Math.PI / 2 + (4 * Math.PI) / 5 },
  { key: "Kidneys", el: "水", organ: "肾", meridian: "KI", color: "#42a7f5", angle: -Math.PI / 2 + (6 * Math.PI) / 5 },
];

const clamp01 = v => Math.max(0.05, Math.min(0.95, v));

// 四阶龙格-库塔 (RK4) 阴阳互根消长耦合微分方程
// dY/dt = kRestore*(Y_target - Y) + kCouple*(I - Y) - kStag*stag*(Y - 0.35)
// dI/dt = kRestore*(I_target - I) + kCouple*(Y - I) - kInfl*infl*(I - 0.35)
function rk4Derivative(y, i, params) {
  const { yTarget, iTarget, stag, infl, qi } = params;
  const kRestore = 0.085 + qi * 0.055;
  const kCouple = 0.032;
  const dY = kRestore * (yTarget - y) + kCouple * (i - y) - stag * 0.045 * (y - 0.28);
  const dI = kRestore * (iTarget - i) + kCouple * (y - i) - infl * 0.045 * (i - 0.28);
  return [dY, dI];
}

function solveRK4Trajectory(startYin, startYang, targetYin, targetYang, stag, infl, qi, steps = 56) {
  const pts = [];
  let y = startYang;
  let i = startYin;
  const dt = 0.45;
  const params = { yTarget: targetYang, iTarget: targetYin, stag, infl, qi };
  for (let s = 0; s <= steps; s++) {
    pts.push({ yin: i, yang: y, t: s / steps });
    const [k1y, k1i] = rk4Derivative(y, i, params);
    const [k2y, k2i] = rk4Derivative(y + 0.5 * dt * k1y, i + 0.5 * dt * k1i, params);
    const [k3y, k3i] = rk4Derivative(y + 0.5 * dt * k2y, i + 0.5 * dt * k2i, params);
    const [k4y, k4i] = rk4Derivative(y + dt * k3y, i + dt * k3i, params);
    y = clamp01(y + (dt / 6) * (k1y + 2 * k2y + 2 * k3y + k4y));
    i = clamp01(i + (dt / 6) * (k1i + 2 * k2i + 2 * k3i + k4i));
  }
  return pts;
}

// 傅里叶谐波教学脉象形态合成（模拟平脉/沉细弱脉/弦滑脉/细数脉）
function samplePulseWave(phase, state) {
  const y = state.yang ?? 0.5;
  const i = state.yin ?? 0.5;
  const qi = state.qi ?? 0.8;
  const stag = state.stagnation ?? 0;
  const infl = state.inflammation ?? 0;

  // 频率因子：阴虚火旺偏数，阳虚寒凝偏缓
  const rate = 1.0 + Math.max(0, 0.5 - i) * 0.55 + infl * 0.35 - Math.max(0, 0.5 - y) * 0.28;
  const p = (phase * rate) % 1.0;

  // 主波（Percussion）+ 潮波（Tidal，肝郁弦脉时增强）+ 重搏波（Dicrotic，平脉清晰）
  const amp = 0.42 + qi * 0.44 + (y - 0.5) * 0.25;
  const sharp = 1.0 + stag * 1.15 + infl * 0.65;
  const p1 = Math.exp(-Math.pow((p - 0.20) * (9.5 * sharp), 2)) * 1.0;
  const p2 = Math.exp(-Math.pow((p - 0.35) * 8.2, 2)) * (0.28 + stag * 0.42);
  const notch = -Math.exp(-Math.pow((p - 0.45) * 14.0, 2)) * (0.14 - stag * 0.06);
  const p3 = Math.exp(-Math.pow((p - 0.58) * 7.8, 2)) * (0.32 + qi * 0.14 - Math.max(0, 0.45 - y) * 0.16);
  return amp * (p1 + p2 + notch + p3);
}

function pulseProfileLabel(state) {
  const y = state.yang ?? 0.5;
  const i = state.yin ?? 0.5;
  const stag = state.stagnation ?? 0;
  const infl = state.inflammation ?? 0;
  if (Math.abs(y - i) <= 0.08 && stag < 0.15 && infl < 0.15) return { name: "平脉 · 和缓有力", tone: "balanced" };
  if (y < 0.38) return { name: "沉细弱脉（阳虚示意）", tone: "cold" };
  if (stag >= 0.28) return { name: "弦滑脉（气滞瘀阻示意）", tone: "stasis" };
  if (i < 0.40 || infl >= 0.28) return { name: "细数脉（阴虚偏热示意）", tone: "heat" };
  return { name: "趋和调理态（过渡波形）", tone: "balanced" };
}

function setupHiDPI(canvas) {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(120, Math.round(rect.width || canvas.width || 280));
  const h = Math.max(90, Math.round(rect.height || canvas.height || 160));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

export function mountDigitalTwin() {
  const stageWrap = document.getElementById("canvas-wrap");
  const drawer = document.getElementById("dt-drawer");
  if (!stageWrap || !drawer) return;

  const btnTwin = document.getElementById("btn-digital-twin");
  const btnQiField = document.getElementById("btn-qifield");
  const btnScan = document.getElementById("btn-scan-plane");
  const btnClose = document.getElementById("dt-close");

  const scanHud = document.getElementById("scan-telemetry-hud");
  const scanJiao = document.getElementById("scan-hud-jiao");
  const scanHeight = document.getElementById("scan-hud-height");
  const scanOrgans = document.getElementById("scan-hud-organs");
  const scanWarm = document.getElementById("scan-hud-warm");
  const scanSlider = document.getElementById("scan-height-slider");
  const scanAutoBtn = document.getElementById("scan-auto-toggle");

  const phaseCanvas = document.getElementById("dt-phase-canvas");
  const elementCanvas = document.getElementById("dt-element-canvas");
  const pulseCanvas = document.getElementById("dt-pulse-canvas");
  const shichenGrid = document.getElementById("dt-shichen-grid");

  const eqDelta = document.getElementById("dt-eq-delta");
  const eqAttractor = document.getElementById("dt-eq-attractor");
  const pulseBadge = document.getElementById("dt-pulse-badge");
  const shichenReadout = document.getElementById("dt-shichen-readout");
  const dtQiToggle = document.getElementById("dt-toggle-qifield");
  const dtScanToggle = document.getElementById("dt-toggle-scan");
  const dtTaijiToggle = document.getElementById("dt-toggle-taiji");

  let open = false;
  let qiFieldOn = false;
  let scanOn = false;
  let taijiOn = false;
  let activeShichen = null;
  let rafId = 0;
  let animT = 0;

  let studioSnapshot = {
    beforeState: { yin: 0.5, yang: 0.5, qi: 0.8, blood: 0.8, stagnation: 0, inflammation: 0 },
    afterState: { yin: 0.5, yang: 0.5, qi: 0.85, blood: 0.85, stagnation: 0, inflammation: 0 },
    currentState: { yin: 0.5, yang: 0.5, qi: 0.8, blood: 0.8, stagnation: 0, inflammation: 0 },
    currentDay: 0,
    pattern: null,
    formula: null,
  };

  const getScene = () => window.__tcmScene || null;

  function syncToolbarPills() {
    if (btnQiField) {
      btnQiField.classList.toggle("is-on", qiFieldOn);
      btnQiField.setAttribute("aria-pressed", String(qiFieldOn));
    }
    if (btnScan) {
      btnScan.classList.toggle("is-on", scanOn);
      btnScan.setAttribute("aria-pressed", String(scanOn));
    }
    if (btnTwin) {
      btnTwin.classList.toggle("is-on", open);
      btnTwin.setAttribute("aria-pressed", String(open));
    }
    if (dtQiToggle) dtQiToggle.classList.toggle("is-on", qiFieldOn);
    if (dtScanToggle) dtScanToggle.classList.toggle("is-on", scanOn);
    if (dtTaijiToggle) dtTaijiToggle.classList.toggle("is-on", taijiOn);
    if (scanHud) scanHud.hidden = !scanOn;
  }

  function setQiField(next) {
    qiFieldOn = Boolean(next);
    const sc = getScene();
    if (sc) {
      sc.setQiField(qiFieldOn, 1.08);
      if (qiFieldOn && sc.skinOpacity < 0.14) sc.setSkinOpacity(0.16);
    }
    syncToolbarPills();
  }

  function setScan(next) {
    scanOn = Boolean(next);
    const sc = getScene();
    if (sc) {
      sc.setScanPlane(scanOn, { auto: sc.scanAuto });
    }
    syncToolbarPills();
  }

  function setTaiji(next) {
    taijiOn = Boolean(next);
    const sc = getScene();
    if (sc) sc.setLayers({ taiji: taijiOn });
    syncToolbarPills();
  }

  function setOpen(next) {
    open = Boolean(next);
    drawer.hidden = !open;
    stageWrap.classList.toggle("dt-open", open);
    if (open && window.__tcmStudioState) {
      studioSnapshot = { ...studioSnapshot, ...window.__tcmStudioState };
    }
    syncToolbarPills();
    if (open) {
      startLoop();
    } else if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  // 构建十二时辰交互转盘
  if (shichenGrid) {
    shichenGrid.innerHTML = "";
    SHICHEN_LIST.forEach(item => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dt-shichen-btn";
      btn.dataset.shichen = item.shichen;
      btn.innerHTML = `<b>${item.shichen}时</b><span>${item.organ}</span>`;
      btn.title = `${item.shichen}时（${item.period}）· ${item.organ}当令 · ${item.polarity}`;
      btn.addEventListener("click", () => {
        activeShichen = item;
        taijiOn = true;
        shichenGrid.querySelectorAll(".dt-shichen-btn").forEach(b => b.classList.toggle("is-on", b === btn));
        if (shichenReadout) {
          shichenReadout.textContent = `${item.shichen}时（${item.period}）· ${item.organ}当令 · ${item.polarity}`;
        }
        const sc = getScene();
        if (sc) sc.setShichen(item.hour, item.id, true);
        syncToolbarPills();
      });
      shichenGrid.appendChild(btn);
    });
  }

  // 绘制 1：RK4 阴阳动力学相空间轨线
  function drawPhasePortrait(t) {
    if (!phaseCanvas) return;
    const { ctx, w, h } = setupHiDPI(phaseCanvas);
    ctx.clearRect(0, 0, w, h);

    const padL = 32, padR = 14, padT = 14, padB = 24;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const toX = yin => padL + ((yin - 0.1) / 0.8) * pw;
    const toY = yang => padT + ph - ((yang - 0.1) / 0.8) * ph;

    // 背景网格
    ctx.strokeStyle = "rgba(120, 200, 180, 0.12)";
    ctx.lineWidth = 1;
    for (let g = 0.2; g <= 0.81; g += 0.15) {
      const gx = toX(g), gy = toY(g);
      ctx.beginPath(); ctx.moveTo(gx, padT); ctx.lineTo(gx, padT + ph); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(padL + pw, gy); ctx.stroke();
    }

    // 阴平阳秘对角均衡带 (Y = I)
    ctx.save();
    ctx.strokeStyle = "rgba(72, 214, 174, 0.34)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(toX(0.15), toY(0.15));
    ctx.lineTo(toX(0.85), toY(0.85));
    ctx.stroke();
    ctx.restore();

    // 平衡吸引子 (0.50, 0.50) 光环
    const ax = toX(0.5), ay = toY(0.5);
    const pulseR = 12 + Math.sin(t * 2.5) * 2.5;
    const gradA = ctx.createRadialGradient(ax, ay, 2, ax, ay, pulseR + 6);
    gradA.addColorStop(0, "rgba(72, 224, 184, 0.55)");
    gradA.addColorStop(1, "rgba(72, 224, 184, 0)");
    ctx.fillStyle = gradA;
    ctx.beginPath(); ctx.arc(ax, ay, pulseR + 6, 0, Math.PI * 2); ctx.fill();

    // 矢量场箭头（展示阴阳互根向心收敛趋势）
    const cur = studioSnapshot.currentState;
    const bef = studioSnapshot.beforeState;
    const aft = studioSnapshot.afterState;
    const params = {
      yTarget: aft.yang ?? 0.5,
      iTarget: aft.yin ?? 0.5,
      stag: cur.stagnation ?? 0,
      infl: cur.inflammation ?? 0,
      qi: cur.qi ?? 0.8,
    };
    ctx.strokeStyle = "rgba(155, 224, 206, 0.25)";
    ctx.lineWidth = 1;
    for (let gi = 0.22; gi <= 0.80; gi += 0.145) {
      for (let gy = 0.22; gy <= 0.80; gy += 0.145) {
        const [dY, dI] = rk4Derivative(gy, gi, params);
        const len = Math.hypot(dI, dY) || 1;
        const ux = (dI / len) * 8.5;
        const uy = -(dY / len) * 8.5;
        const sx = toX(gi), sy = toY(gy);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + ux, sy + uy);
        ctx.stroke();
      }
    }

    // RK4 数值积分相轨线（从服药前 -> 调理稳态）
    const startYin = bef.yin ?? 0.62;
    const startYang = bef.yang ?? 0.26;
    const targetYin = aft.yin ?? 0.52;
    const targetYang = aft.yang ?? 0.48;
    const traj = solveRK4Trajectory(startYin, startYang, targetYin, targetYang, cur.stagnation ?? 0, cur.inflammation ?? 0, cur.qi ?? 0.8);

    const trajGrad = ctx.createLinearGradient(toX(startYin), toY(startYang), toX(targetYin), toY(targetYang));
    trajGrad.addColorStop(0, "#4ea8f5");
    trajGrad.addColorStop(0.5, "#3fe2ba");
    trajGrad.addColorStop(1, "#f4c868");
    ctx.strokeStyle = trajGrad;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    traj.forEach((pt, idx) => {
      const px = toX(pt.yin), py = toY(pt.yang);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // 沿相轨线流动的光点
    const flowIdx = Math.floor(((t * 0.35) % 1) * (traj.length - 1));
    const fPt = traj[flowIdx];
    if (fPt) {
      ctx.fillStyle = "#fff4cf";
      ctx.beginPath();
      ctx.arc(toX(fPt.yin), toY(fPt.yang), 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 当前实时态星标
    const cx = toX(cur.yin ?? 0.5);
    const cy = toY(cur.yang ?? 0.5);
    ctx.fillStyle = "rgba(248, 200, 96, 0.32)";
    ctx.beginPath(); ctx.arc(cx, cy, 8 + Math.sin(t * 4) * 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f9d478";
    ctx.strokeStyle = "#082922";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // 坐标轴文字
    ctx.fillStyle = "rgba(208, 236, 228, 0.72)";
    ctx.font = "10px 'Microsoft YaHei', sans-serif";
    ctx.fillText("阳气 Y", 4, 12);
    ctx.fillText("阴气 I →", w - 50, h - 6);
    ctx.fillStyle = "rgba(72, 224, 184, 0.85)";
    ctx.fillText("平衡吸引子", ax + 8, ay - 6);

    const diff = Math.abs((cur.yang ?? 0.5) - (cur.yin ?? 0.5));
    const bal = Math.round((1 - diff) * 100);
    if (eqDelta) eqDelta.textContent = `|Y−I| = ${diff.toFixed(2)} · 平衡 ${bal}%`;
    if (eqAttractor) eqAttractor.textContent = `Day ${studioSnapshot.currentDay} · RK4 收敛中`;
  }

  // 绘制 2：五行五脏实时生克能量流网络
  let elementHitBoxes = [];
  function drawFiveElements(t) {
    if (!elementCanvas) return;
    const { ctx, w, h } = setupHiDPI(elementCanvas);
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.53;
    const R = Math.min(w, h) * 0.36;
    const cur = studioSnapshot.currentState;
    const speed = 0.25 + (cur.qi ?? 0.8) * 0.45 * (1 - (cur.stagnation ?? 0) * 0.45);
    const affected = new Set(getScene()?.affectedOrgans || []);

    const coords = FIVE_ELEMENTS.map(e => ({
      ...e,
      x: cx + Math.cos(e.angle) * R,
      y: cy + Math.sin(e.angle) * R,
    }));
    elementHitBoxes = coords;

    // 内部相克五角星（淡青细线）
    ctx.strokeStyle = "rgba(130, 210, 192, 0.22)";
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 5; i++) {
      const a = coords[i];
      const b = coords[(i + 2) % 5];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // 外圈相生流光弧 + 动态能量粒子
    for (let i = 0; i < 5; i++) {
      const a = coords[i];
      const b = coords[(i + 1) % 5];
      ctx.strokeStyle = "rgba(240, 198, 108, 0.42)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // 两个沿相生方向流动的粒子
      for (let k = 0; k < 2; k++) {
        const u = (t * speed + i * 0.18 + k * 0.5) % 1;
        const px = a.x + (b.x - a.x) * u;
        const py = a.y + (b.y - a.y) * u;
        ctx.fillStyle = "#fce29d";
        ctx.beginPath();
        ctx.arc(px, py, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 五脏节点圆
    coords.forEach(node => {
      const isHot = affected.has(node.key);
      const nr = isHot ? 17 : 14.5;
      if (isHot) {
        const glow = ctx.createRadialGradient(node.x, node.y, nr * 0.4, node.x, node.y, nr + 9);
        glow.addColorStop(0, "rgba(246, 206, 114, 0.55)");
        glow.addColorStop(1, "rgba(246, 206, 114, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(node.x, node.y, nr + 9, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "#0b322b";
      ctx.strokeStyle = isHot ? "#f7d47c" : node.color;
      ctx.lineWidth = isHot ? 2.4 : 1.7;
      ctx.beginPath();
      ctx.arc(node.x, node.y, nr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f4fbf8";
      ctx.font = "bold 11px 'Microsoft YaHei', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(node.organ, node.x, node.y - 3);
      ctx.fillStyle = node.color;
      ctx.font = "9px 'Microsoft YaHei', sans-serif";
      ctx.fillText(node.el, node.x, node.y + 8);
    });
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }

  // 点击五行节点联动 3D 脏腑聚焦
  elementCanvas?.addEventListener("click", ev => {
    const rect = elementCanvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    const hit = elementHitBoxes.find(n => Math.hypot(mx - n.x, my - n.y) <= 20);
    if (!hit) return;
    const sc = getScene();
    if (sc) {
      sc.focusOrgan(hit.key);
      sc.setAffected([hit.key], [hit.meridian]);
    }
  });

  // 绘制 3：傅里叶谐波教学脉象示波器
  function drawPulseScope(t) {
    if (!pulseCanvas) return;
    const { ctx, w, h } = setupHiDPI(pulseCanvas);
    ctx.clearRect(0, 0, w, h);

    // 医疗示波器微网格
    ctx.strokeStyle = "rgba(86, 205, 178, 0.11)";
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 24) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y < h; y += 20) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    const cur = studioSnapshot.currentState;
    const prof = pulseProfileLabel(cur);
    if (pulseBadge) {
      pulseBadge.textContent = prof.name;
      pulseBadge.dataset.tone = prof.tone;
    }

    const baseLine = h * 0.76;
    const ampPx = h * 0.56;
    const strokeCol = prof.tone === "cold" ? "#56b8ff" : prof.tone === "stasis" ? "#c28bff" : prof.tone === "heat" ? "#ff825c" : "#3de6bc";

    // 底部柔和填充
    const fillGrad = ctx.createLinearGradient(0, baseLine - ampPx, 0, baseLine);
    fillGrad.addColorStop(0, strokeCol + "44");
    fillGrad.addColorStop(1, strokeCol + "00");

    ctx.beginPath();
    const samples = 140;
    for (let k = 0; k <= samples; k++) {
      const u = k / samples;
      const x = u * w;
      const phase = (u * 2.6 - t * 0.58 + 100) % 100;
      const val = samplePulseWave(phase, cur);
      const y = baseLine - val * ampPx;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2.2;
    ctx.shadowColor = strokeCol;
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.lineTo(w, baseLine);
    ctx.lineTo(0, baseLine);
    ctx.closePath();
    ctx.fillStyle = fillGrad;
    ctx.fill();
  }

  function startLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    let last = performance.now();
    const tick = now => {
      if (!open) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      animT += dt;
      drawPhasePortrait(animT);
      drawFiveElements(animT);
      drawPulseScope(animT);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  // 监听来自 app.js 的教学状态同步（tcm:state-change）并启动时同步已有态
  if (window.__tcmStudioState) {
    studioSnapshot = { ...studioSnapshot, ...window.__tcmStudioState };
  }
  window.addEventListener("tcm:state-change", ev => {
    if (ev.detail) studioSnapshot = { ...studioSnapshot, ...ev.detail };
  });

  // 监听来自 scene3d.js 的三焦扫描遥测
  stageWrap.addEventListener("tcm:scan-telemetry", ev => {
    const d = ev.detail;
    if (!d) return;
    if (scanJiao) scanJiao.textContent = d.jiao;
    if (scanHeight) scanHeight.textContent = `${d.heightCm} cm`;
    if (scanOrgans) scanOrgans.textContent = `${d.organs} · ${d.channels}`;
    if (scanWarm) scanWarm.textContent = `局域温煦 ${d.warmthPct}%`;
    if (scanSlider && d.auto) scanSlider.value = String(Math.round(d.normY * 100));
    if (scanAutoBtn) {
      scanAutoBtn.textContent = d.auto ? "⏸ 暂停巡航" : "▶ 自动巡航";
      scanAutoBtn.classList.toggle("is-on", d.auto);
    }
  });

  // 绑定工具栏与抽屉按钮
  btnTwin?.addEventListener("click", () => setOpen(!open));
  btnClose?.addEventListener("click", () => setOpen(false));
  btnQiField?.addEventListener("click", () => setQiField(!qiFieldOn));
  btnScan?.addEventListener("click", () => setScan(!scanOn));
  dtQiToggle?.addEventListener("click", () => setQiField(!qiFieldOn));
  dtScanToggle?.addEventListener("click", () => setScan(!scanOn));
  dtTaijiToggle?.addEventListener("click", () => setTaiji(!taijiOn));

  scanSlider?.addEventListener("input", () => {
    const normY = Number(scanSlider.value) / 100;
    const sc = getScene();
    if (sc) sc.setScanPlane(true, { auto: false, normY });
    scanOn = true;
    syncToolbarPills();
  });

  scanAutoBtn?.addEventListener("click", () => {
    const sc = getScene();
    if (!sc) return;
    sc.setScanPlane(true, { auto: !sc.scanAuto });
  });

  // 暴露供脚本与答辩演示调用
  window.__tcmDigitalTwin = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    setQiField,
    setScan,
    setTaiji,
    selectShichen: name => {
      const btn = shichenGrid?.querySelector(`[data-shichen="${name}"]`);
      btn?.click();
    },
  };

  syncToolbarPills();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountDigitalTwin, { once: true });
} else {
  mountDigitalTwin();
}
