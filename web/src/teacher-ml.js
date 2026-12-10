/**
 * 教师端 (teacher.html) · 学情机器学习分群与增益预测模块
 * - 无监督 K-Means++ (K=3) 学生学习画像分群（空间薄弱预警 / 稳步提升 / 空间迁移领跑）
 * - L2 多元岭回归学习增益预测与关键影响特征权重分析
 * 严格标注：支持导入真实脱敏 CSV；“模拟样例”仅作算法流水线格式演示，绝非真实学生成绩。
 */
import { runStudentMasteryML } from "./ml-suite.js?v=20261210ml2";

const SYNTHETIC_DEMO_STUDENTS = [
  { id: "SYN-E01", group: "E", pre: 56, post: 82, spatialSec: 34, viewSwitches: 8 },
  { id: "SYN-E02", group: "E", pre: 62, post: 88, spatialSec: 28, viewSwitches: 9 },
  { id: "SYN-E03", group: "E", pre: 50, post: 76, spatialSec: 46, viewSwitches: 7 },
  { id: "SYN-E04", group: "E", pre: 68, post: 91, spatialSec: 24, viewSwitches: 10 },
  { id: "SYN-E05", group: "E", pre: 54, post: 79, spatialSec: 39, viewSwitches: 7 },
  { id: "SYN-E06", group: "E", pre: 48, post: 66, spatialSec: 74, viewSwitches: 3 },
  { id: "SYN-E07", group: "E", pre: 64, post: 86, spatialSec: 31, viewSwitches: 8 },
  { id: "SYN-E08", group: "E", pre: 58, post: 84, spatialSec: 36, viewSwitches: 9 },
  { id: "SYN-E09", group: "E", pre: 60, post: 83, spatialSec: 35, viewSwitches: 8 },
  { id: "SYN-C01", group: "C", pre: 58, post: 70, spatialSec: 62, viewSwitches: 2 },
  { id: "SYN-C02", group: "C", pre: 62, post: 73, spatialSec: 55, viewSwitches: 3 },
  { id: "SYN-C03", group: "C", pre: 52, post: 60, spatialSec: 82, viewSwitches: 1 },
  { id: "SYN-C04", group: "C", pre: 66, post: 76, spatialSec: 50, viewSwitches: 3 },
  { id: "SYN-C05", group: "C", pre: 55, post: 64, spatialSec: 70, viewSwitches: 2 },
  { id: "SYN-C06", group: "C", pre: 49, post: 54, spatialSec: 88, viewSwitches: 1 },
  { id: "SYN-C07", group: "C", pre: 60, post: 71, spatialSec: 58, viewSwitches: 2 },
  { id: "SYN-C08", group: "C", pre: 57, post: 68, spatialSec: 64, viewSwitches: 2 },
  { id: "SYN-C09", group: "C", pre: 64, post: 75, spatialSec: 48, viewSwitches: 4 },
];

function parseStudentCsv(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const head = lines[0].split(",").map(s => s.trim().toLowerCase());
  const idx = name => head.findIndex(h => h.includes(name));
  const iId = Math.max(0, idx("id"));
  const iGrp = idx("group");
  const iPre = idx("pre");
  const iPost = idx("post");
  const iSec = idx("sec");
  const iSw = idx("switch");
  const rows = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = lines[r].split(",").map(s => s.trim());
    const pre = Number(cols[iPre >= 0 ? iPre : 2]);
    const post = Number(cols[iPost >= 0 ? iPost : 3]);
    if (!Number.isFinite(pre) || !Number.isFinite(post)) continue;
    rows.push({
      id: cols[iId] || `S${r}`,
      group: (cols[iGrp >= 0 ? iGrp : 1] || "E").toUpperCase().startsWith("C") ? "C" : "E",
      pre,
      post,
      spatialSec: Number(cols[iSec >= 0 ? iSec : 4]) || 45,
      viewSwitches: Number(cols[iSw >= 0 ? iSw : 5]) || 4,
    });
  }
  return rows;
}

function initTeacherML() {
  const fileIn = document.getElementById("tml-csv-input");
  const btnDemo = document.getElementById("tml-demo-btn");
  const btnReset = document.getElementById("tml-reset-btn");
  const badge = document.getElementById("tml-badge");
  const outWrap = document.getElementById("tml-output");
  const clustersEl = document.getElementById("tml-clusters");
  const weightsEl = document.getElementById("tml-weights");
  const riskEl = document.getElementById("tml-risk");
  const metricsEl = document.getElementById("tml-metrics");
  if (!btnDemo || !outWrap) return;

  function render(rows, isDemo) {
    const res = runStudentMasteryML(rows);
    if (!res) return;
    outWrap.hidden = false;
    if (btnReset) btnReset.disabled = false;
    if (badge) {
      badge.textContent = isDemo
        ? `模拟样例演示（n=${res.n} · 非真实成绩）`
        : `本地 CSV 实测（n=${res.n}）`;
    }
    if (metricsEl) {
      metricsEl.textContent = `岭回归拟合 R² = ${res.r2.toFixed(2)} · 增益预测 RMSE = ${res.rmse.toFixed(1)} 分 · K-Means 分为 ${res.clusters.length} 类学情画像`;
    }
    if (clustersEl) {
      clustersEl.innerHTML = res.clusters.map(c => `
        <div class="teacher-cluster-card" style="border-left-color:${c.color}">
          <b>${c.name}</b>
          <div class="tc-num">${c.count} 人</div>
          <small>平均后测 ${c.avgPost} 分 · 平均增益 +${c.avgGain} 分</small>
        </div>
      `).join("");
    }
    if (weightsEl) {
      const maxW = Math.max(1, ...res.featureWeights.map(f => Math.abs(f.weight)));
      weightsEl.innerHTML = res.featureWeights.map(f => {
        const pct = Math.min(100, Math.round((Math.abs(f.weight) / maxW) * 100));
        const sign = f.weight >= 0 ? "+" : "";
        return `<div class="ml-weight-bar-row">
          <span>${f.name}</span>
          <div class="ml-weight-track"><div class="ml-weight-fill" style="width:${pct}%"></div></div>
          <b style="text-align:right;color:#0e4d42">${sign}${f.weight.toFixed(1)}</b>
        </div>`;
      }).join("");
    }
    if (riskEl) {
      riskEl.innerHTML = res.atRisk.length
        ? res.atRisk.map(r => `<li><b>${r.id}</b>（${r.group === "E" ? "3D组" : "对照组"}）· 后测 ${r.post} 分（岭回归预测 ${r.predPost.toFixed(1)} 分）· 建议安排换视角定向复练</li>`).join("")
        : `<li>当前样本未触发低分/低增益预警阈值。</li>`;
    }
  }

  btnDemo.addEventListener("click", () => render(SYNTHETIC_DEMO_STUDENTS, true));
  btnReset?.addEventListener("click", () => {
    outWrap.hidden = true;
    btnReset.disabled = true;
    if (badge) badge.textContent = "待导入脱敏班级 CSV";
  });
  fileIn?.addEventListener("change", async e => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const rows = parseStudentCsv(await f.text());
    if (rows.length >= 4) render(rows, false);
    else if (badge) badge.textContent = "CSV 有效行不足 4 条";
  });

  if (new URLSearchParams(location.search).get("ml") === "demo") {
    render(SYNTHETIC_DEMO_STUDENTS, true);
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initTeacherML, { once: true });
else initTeacherML();
