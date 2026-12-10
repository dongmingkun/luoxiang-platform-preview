/**
 * 数据推演页 (dataset.html) · 机器学习三模型时序预测与 LOOCV 基准对比模块
 * 自动接入任意加载的教学 CSV/JSON 案例（保留原有四行原表线性插值不动），
 * 对比：分段线性基线 vs L2 多项式岭回归 vs RBF 高斯过程回归 (GPR + 95% CI)，支持一键投射外推态至 3D 人体。
 */
import { benchmarkTimeSeriesModels } from "./ml-suite.js?v=20261210ml2";

function initDatasetML() {
  const card = document.getElementById("ds-ml-card");
  const canvas = document.getElementById("ds-ml-canvas");
  const tbody = document.getElementById("ds-ml-tbody");
  const badge = document.getElementById("ds-ml-badge");
  const btnProj = document.getElementById("ds-ml-project");
  const lsSlider = document.getElementById("ds-ml-ls");
  const lsVal = document.getElementById("ds-ml-ls-val");
  if (!card || !canvas || !tbody) return;

  let activeCase = null;
  let activeScene = null;
  let lastBench = null;
  let lengthScale = 16;

  function drawChart(bench) {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect.width || 320));
    const h = 152;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const padL = 28, padR = 12, padT = 16, padB = 20;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const toX = d => padL + (d / Math.max(1, bench.maxDay)) * pw;
    const toY = v => padT + ph - ((Math.max(0.05, Math.min(0.98, v)) - 0.05) / 0.93) * ph;

    // 外推区背景
    const xLast = toX(bench.lastDay);
    ctx.fillStyle = "rgba(186, 138, 48, 0.10)";
    ctx.fillRect(xLast, padT, padL + pw - xLast, ph);

    ctx.strokeStyle = "rgba(14, 77, 66, 0.12)";
    ctx.lineWidth = 1;
    [0.2, 0.5, 0.8].forEach(v => {
      const y = toY(v);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + pw, y); ctx.stroke();
    });

    ctx.save();
    ctx.strokeStyle = "rgba(158, 107, 36, 0.65)";
    ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(xLast, padT); ctx.lineTo(xLast, padT + ph); ctx.stroke();
    ctx.restore();

    const drawGP = (gp, col, fill) => {
      ctx.beginPath();
      gp.curve.forEach((p, i) => i === 0 ? ctx.moveTo(toX(p.day), toY(p.upper95)) : ctx.lineTo(toX(p.day), toY(p.upper95)));
      for (let i = gp.curve.length - 1; i >= 0; i--) ctx.lineTo(toX(gp.curve[i].day), toY(gp.curve[i].lower95));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      gp.curve.forEach((p, i) => i === 0 ? ctx.moveTo(toX(p.day), toY(p.mean)) : ctx.lineTo(toX(p.day), toY(p.mean)));
      ctx.stroke();

      gp.days.forEach((d, i) => {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(toX(d), toY(gp.values[i]), 3.2, 0, Math.PI * 2); ctx.fill();
      });
    };

    // 岭回归虚线对照（阳参数）
    ctx.save();
    ctx.strokeStyle = "rgba(142, 76, 217, 0.72)";
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    bench.yangRidge.curve.forEach((p, i) => i === 0 ? ctx.moveTo(toX(p.day), toY(p.mean)) : ctx.lineTo(toX(p.day), toY(p.mean)));
    ctx.stroke();
    ctx.restore();

    drawGP(bench.yinGPR, "#269ad0", "rgba(38, 154, 208, 0.14)");
    drawGP(bench.yangGPR, "#d97732", "rgba(217, 119, 50, 0.16)");

    ctx.fillStyle = "#3a524b";
    ctx.font = "9.5px 'Microsoft YaHei', sans-serif";
    ctx.fillText("0.8", 4, toY(0.8) + 3);
    ctx.fillText("0.5", 4, toY(0.5) + 3);
    ctx.fillText("0.2", 4, toY(0.2) + 3);
    ctx.fillText("0d", toX(0) - 4, h - 5);
    ctx.fillText(`${bench.lastDay}d`, xLast - 8, h - 5);
    ctx.fillText(`${bench.maxDay}d`, toX(bench.maxDay) - 16, h - 5);
    ctx.fillStyle = "#8a5a18";
    ctx.fillText(`GPR 外推 + 95%CI`, xLast + 4, 11);
    ctx.fillStyle = "#269ad0"; ctx.fillText("●阴GPR", padL + 2, 11);
    ctx.fillStyle = "#d97732"; ctx.fillText("●阳GPR", padL + 46, 11);
    ctx.fillStyle = "#8a4cd9"; ctx.fillText("---阳Ridge", padL + 90, 11);
  }

  function render() {
    if (!activeCase?.series?.length) { card.hidden = true; return; }
    card.hidden = false;
    lastBench = benchmarkTimeSeriesModels(activeCase.series, { lengthScale, noiseStd: 0.025 });
    drawChart(lastBench);
    if (badge) badge.textContent = `第${lastBench.forecastDay}天 ${lastBench.forecast.balancePct}% ±${lastBench.forecast.ciHalfPct}%`;
    if (btnProj) btnProj.textContent = `✦ 将 GPR 第 ${lastBench.forecastDay} 天外推态投射至 3D`;

    tbody.innerHTML = lastBench.models.map(m => `
      <tr class="${m.recommended ? "is-best" : ""}">
        <td><b>${m.name}</b></td>
        <td>${m.rmse.toFixed(3)}</td>
        <td>${m.mae.toFixed(3)}</td>
        <td>${m.extrapolation}</td>
      </tr>
    `).join("");
  }

  lsSlider?.addEventListener("input", () => {
    lengthScale = Number(lsSlider.value) || 16;
    if (lsVal) lsVal.textContent = `${lengthScale}d`;
    render();
  });

  btnProj?.addEventListener("click", () => {
    if (!lastBench || !activeScene) return;
    const f = lastBench.forecast;
    const base = activeCase.series[activeCase.series.length - 1] || {};
    activeScene.setQiField?.(true, 1.05);
    activeScene.setState({
      yin: f.yin.mean,
      yang: f.yang.mean,
      qi: f.qi.mean,
      blood: base.blood ?? 0.9,
      stagnation: Math.max(0.02, (base.stagnation ?? 0.08) * 0.65),
      inflammation: Math.max(0, (base.inflammation ?? 0) * 0.7),
      blockedMeridian: "",
    }, activeCase.organs || [], activeCase.meridians || []);
    const vs = document.getElementById("view-state");
    if (vs) vs.textContent = `GPR外推 · 第${f.day}天（平衡 ${f.balancePct}% ±${f.ciHalfPct}%）`;
  });

  function handleCasePayload(detail) {
    activeCase = detail?.caseItem || null;
    activeScene = detail?.scene || null;
    render();
    if (activeCase && (location.hash === "#ds-ml-card" || new URLSearchParams(location.search).get("ml") === "1")) {
      setTimeout(() => card.scrollIntoView({ behavior: "smooth", block: "nearest" }), 180);
    }
  }

  window.addEventListener("tcm:dataset-case", ev => handleCasePayload(ev.detail));
  if (window.__tcmDatasetCase) handleCasePayload(window.__tcmDatasetCase);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initDatasetML, { once: true });
else initDatasetML();
