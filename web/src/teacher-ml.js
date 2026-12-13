import { readCohort, importSummary } from './learning-data.mjs';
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

function initTeacherML() {
  const fileIn = document.getElementById("tml-csv-input");
  const btnDemo = document.getElementById("tml-demo-btn");
  const btnReset = document.getElementById("tml-reset-btn");
  const badge = document.getElementById("tml-badge");
  const outWrap = document.getElementById("tml-output");
  const clustersEl = document.getElementById("tml-clusters");
  const weightsEl = document.getElementById("tml-weights");
  const noteEl = document.getElementById("tml-review");
  const metricsEl = document.getElementById("tml-metrics");
  if (!btnDemo || !outWrap) return;

  let epoch = 0;
  function clear(message) {
    outWrap.hidden = true;
    btnReset.disabled = true;
    for (const node of [metricsEl, clustersEl, weightsEl, noteEl]) node.replaceChildren();
    badge.textContent = message;
  }

  function render(rows, isDemo, summary = '') {
    const res = runStudentMasteryML(rows);
    if (!res) {
      clear(summary + (rows.length < 4 ? '有效记录不足 4 条。' : '请检查得分或行为指标的数值范围。'));
      return;
    }
    outWrap.hidden = false;
    if (btnReset) btnReset.disabled = false;
    if (badge) {
      badge.textContent = isDemo
        ? `模拟样例演示（n=${res.n} · 非真实成绩）`
        : `本机 CSV · ${summary}`;
    }
    if (metricsEl) {
      const fit = res.r2 === null ? '无增益方差' : res.r2.toFixed(2);
      metricsEl.textContent = '样本内 R² ' + fit + ' · 样本内 RMSE ' + res.rmse.toFixed(2)
        + ' 分 · 留一验证 RMSE ' + res.cvRmse.toFixed(2) + ' 分 · 分群数 ' + res.clusters.length;
    }
    if (clustersEl) {
      clustersEl.innerHTML = res.clusters.map((c,i) => `
        <div class="teacher-cluster-card" style="border-left-color:${['#0d6353','#ae8040','#4c7084'][i]}">
          <b>${"分群 " + (i+1)}</b>
          <div class="tc-num">${c.count} 人</div>
          <small>平均后测 ${c.avgPost.toFixed(1)} 分 · 平均增益 ${c.avgGain.toFixed(1)} 分</small>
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
    if (!res.featureWeights.length) weightsEl.textContent = '没有完整且有变化的特征，仅估计平均增益。';
    noteEl.replaceChildren();
    for (const message of [
      '增益为后测减前测。按前测与增益聚类，按平均增益排序，不给个人贴标签。',
      '岭回归只纳入完整且有变化的列，系数随单位改变。留一验证每次排除一条记录，不能推断因果或独立班级表现。',
    ]) {
      const li = document.createElement('li');
      li.textContent = message;
      noteEl.append(li);
    }
  }

  btnDemo.addEventListener('click', () => { epoch++; render(SYNTHETIC_DEMO_STUDENTS, true); });
  btnReset.addEventListener('click', () => { epoch++; clear('待导入脱敏班级 CSV'); });
  fileIn.addEventListener('change', async e => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    const current = ++epoch;
    clear('正在读取本机文件');
    try {
      const contents = await Promise.all(files.map(f => f.text()));
      if (current !== epoch) return;
      const result = readCohort(contents);
      render(result.rows, false, importSummary(result));
    } catch (error) {
      if (current === epoch) clear('导入已停止。' + error.message);
    }
  });

  if (new URLSearchParams(location.search).get("ml") === "demo") {
    render(SYNTHETIC_DEMO_STUDENTS, true);
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initTeacherML, { once: true });
else initTeacherML();
