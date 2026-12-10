/**
 * 本草资料页 (herbs.html) · 50,854 条真实药材离线机器学习实验室
 * - 23 维四气五味归经 TF-IDF 特征向量化
 * - 余弦相似度 Top-6 相似药性召回（支持任意药名，联动快捷药签）
 * - 无监督 K-Means++ (K=5) 聚类 + 幂迭代 2D PCA 降维散点星图
 */
import { HerbVectorMLEngine } from "./ml-suite.js?v=20261210ml2";

function initHerbsML() {
  const sec = document.getElementById("herb-ml-section");
  const statusPill = document.getElementById("herb-ml-pill");
  const input = document.getElementById("herb-ml-input");
  const btn = document.getElementById("herb-ml-btn");
  const simList = document.getElementById("herb-sim-list");
  const anchorTitle = document.getElementById("herb-ml-anchor");
  const pcaCanvas = document.getElementById("herb-pca-canvas");
  const clusterLegend = document.getElementById("herb-cluster-legend");
  const pcaMeta = document.getElementById("herb-pca-meta");
  if (!sec || !simList || !pcaCanvas) return;

  let engine = null;

  function drawPCA(highlightName = "") {
    if (!engine?.pcaPoints?.length) return;
    const rect = pcaCanvas.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect.width || 420));
    const h = 224;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    pcaCanvas.width = Math.round(w * dpr);
    pcaCanvas.height = Math.round(h * dpr);
    const ctx = pcaCanvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 淡青绿学术底网
    ctx.fillStyle = "#082721";
    ctx.fillRect(0, 0, w, h);

    const pts = engine.pcaPoints;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const pad = 26;
    const toX = x => pad + ((x - minX) / Math.max(1e-6, maxX - minX)) * (w - pad * 2);
    const toY = y => h - pad - ((y - minY) / Math.max(1e-6, maxY - minY)) * (h - pad * 2);

    // 坐标十字轴
    ctx.strokeStyle = "rgba(128, 212, 192, 0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad, h / 2); ctx.lineTo(w - pad, h / 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w / 2, pad); ctx.lineTo(w / 2, h - pad); ctx.stroke();

    const colors = engine.clusterSummaries.map(c => c.color);
    for (const p of pts) {
      const px = toX(p.x), py = toY(p.y);
      const isHit = highlightName && p.name.includes(highlightName);
      ctx.fillStyle = isHit ? "#fff5c8" : (colors[p.cluster] || "#54d99f");
      ctx.globalAlpha = isHit ? 1.0 : 0.72;
      ctx.beginPath();
      ctx.arc(px, py, isHit ? 5.5 : 3.0, 0, Math.PI * 2);
      ctx.fill();
      if (isHit) {
        ctx.strokeStyle = "#f7cf70";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = "rgba(216, 242, 234, 0.78)";
    ctx.font = "10px 'Microsoft YaHei', sans-serif";
    ctx.fillText("PC1（性味寒热主轴）→", w - 132, h - 8);
    ctx.fillText("↑ PC2（归经主轴）", 10, 15);
  }

  function runSimilarity(query) {
    if (!engine) return;
    const q = (query || "附子").trim();
    if (input) input.value = q;
    const res = engine.findSimilar(q, 6);
    if (!res) {
      if (anchorTitle) anchorTitle.textContent = `未找到「${q}」完整特征向量`;
      simList.innerHTML = `<li class="herb-sim-item"><span>请尝试输入含性味归经的常见药材，如：附子、黄芪、桂枝、柴胡、熟地黄、人参。</span></li>`;
      return;
    }
    if (anchorTitle) anchorTitle.textContent = `基准：${res.anchor.name}（原行 #${res.anchor.id}）`;
    simList.innerHTML = res.neighbors.map(n => `
      <li class="herb-sim-item">
        <div class="herb-sim-top">
          <strong>${n.entry.name} <small style="font-weight:400;color:#5c726c">#${n.entry.id}</small></strong>
          <span class="herb-sim-score">余弦相似度 ${(n.sim * 100).toFixed(1)}%</span>
        </div>
        <div class="herb-sim-tags">
          ${n.shared.map(s => `<span>共性：${s}</span>`).join("")}
          <span>性:${n.entry.nature || "—"} · 味:${n.entry.taste || "—"}</span>
        </div>
      </li>
    `).join("");
    drawPCA(res.anchor.name);
  }

  btn?.addEventListener("click", () => runSimilarity(input?.value));
  input?.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); runSimilarity(input.value); } });
  document.querySelectorAll("[data-quick-herb]").forEach(b => {
    b.addEventListener("click", () => { if (engine) runSimilarity(b.dataset.quickHerb); });
  });

  function mountFromEntries(entries) {
    if (!entries?.length || engine) return;
    engine = new HerbVectorMLEngine(entries);
    sec.hidden = false;
    if (statusPill) {
      statusPill.textContent = `已向量化 ${engine.indexedCount.toLocaleString("zh-CN")} 味完整药材 · 23 维 TF-IDF · ${engine.buildMs.toFixed(0)} ms`;
    }
    if (pcaMeta) {
      pcaMeta.textContent = `420 抽样 · 2D PCA 方差解释 ${(engine.pcaExplainedVar * 100).toFixed(1)}%`;
    }
    if (clusterLegend) {
      clusterLegend.innerHTML = engine.clusterSummaries.map(c => `
        <div class="herb-cluster-chip">
          <i style="background:${c.color}"></i>
          <div>
            <b>${c.label}（${c.count}）</b>
            <span>主导：${c.topFeatures.join("·")} ｜ 如 ${c.examples.slice(0, 2).join("、")}</span>
          </div>
        </div>
      `).join("");
    }
    const initQ = (document.getElementById("herb-query")?.value || "").trim() || "附子";
    runSimilarity(initQ);
    if (location.hash === "#herb-ml-section") {
      setTimeout(() => sec.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
    }
  }

  window.addEventListener("tcm:herbs-loaded", ev => mountFromEntries(ev.detail?.entries));
  if (window.__tcmHerbsEntries) mountFromEntries(window.__tcmHerbsEntries);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initHerbsML, { once: true });
else initHerbsML();
