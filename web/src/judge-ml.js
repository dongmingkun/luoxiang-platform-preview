// 固定样本与种子便于复算。计时只覆盖三组示例，目录另读元数据。
import { balanceText } from './time-series.mjs';
import { defaultClassifier } from "./ml-predictor.js?v=20261210ml1";
import { benchmarkTimeSeriesModels, suggestActiveLearningSymptoms, runStudentMasteryML } from "./ml-suite.js?v=20261210ml2";

const CASE_001 = [
  { day: 0, yin: 0.62, yang: 0.22, qi: 0.55 },
  { day: 7, yin: 0.58, yang: 0.32, qi: 0.72 },
  { day: 14, yin: 0.54, yang: 0.40, qi: 0.86 },
  { day: 28, yin: 0.52, yang: 0.46, qi: 0.95 },
];

const DEMO_STUDENTS = [
  { id: "SYN-1", group: "E", pre: 56, post: 82, spatialSec: 34, viewSwitches: 8 },
  { id: "SYN-2", group: "E", pre: 62, post: 88, spatialSec: 28, viewSwitches: 9 },
  { id: "SYN-3", group: "E", pre: 50, post: 76, spatialSec: 46, viewSwitches: 7 },
  { id: "SYN-4", group: "E", pre: 68, post: 91, spatialSec: 24, viewSwitches: 10 },
  { id: "SYN-5", group: "C", pre: 58, post: 70, spatialSec: 62, viewSwitches: 2 },
  { id: "SYN-6", group: "C", pre: 52, post: 60, spatialSec: 82, viewSwitches: 1 },
  { id: "SYN-7", group: "C", pre: 64, post: 75, spatialSec: 48, viewSwitches: 4 },
  { id: "SYN-8", group: "C", pre: 55, post: 64, spatialSec: 70, viewSwitches: 2 },
];

function initJudgeML() {
  const hub = document.getElementById("judge-ml-hub");
  const btn = document.getElementById("judge-ml-run");
  if (!hub) return;

  let runs = 0;

  async function runAll() {
    runs += 1;
    const t0 = performance.now();

    // 1. GPR + Ridge 三模型时序基准
    const bench = benchmarkTimeSeriesModels(CASE_001, { lengthScale: 16, noiseStd: 0.025 });
    const gprModel = bench.models[2];

    // 2. L2-Softmax 在线训练 + 5-Fold CV + 条件熵变
    const sum = defaultClassifier.train(20261210);
    const al = suggestActiveLearningSymptoms(["怕冷", "腰膝酸软"], defaultClassifier, 1);

    // 3. 学情 K-Means + 岭回归流水线核验
    const stu = runStudentMasteryML(DEMO_STUDENTS);

    const totalMs = (performance.now() - t0).toFixed(1);

    const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setText("jml-gpr-metric", `留一 RMSE ${gprModel.rmse.toFixed(3)} · 滚动 ${gprModel.walkRmse.toFixed(3)}`);
    setText("jml-gpr-sub", `4 个模拟节点 · 第35天平衡 ${balanceText(bench.forecast)}，范围按两通道独立的差值后验区间换算`);
    setText("jml-soft-metric", `合成样本五折准确率 ${(sum.cvAccuracy * 100).toFixed(1)}%`);
    const topQ=al.suggestions[0];
    setText("jml-soft-sub", `${sum.sampleCount} 个样本 · ${sum.epochs} 轮 · 同向量分到同一折。加入“${topQ.label}”时模拟熵变 ${topQ.deltaH.toFixed(3)}`);
    setText("jml-stu-metric", `留一 RMSE ${stu.cvRmse.toFixed(1)} 分 · ${stu.clusters.length} 组`);
    setText("jml-stu-sub", `${stu.n} 个合成样本 · 样本内 RMSE ${stu.rmse.toFixed(1)} 分。用于复算流程，不能说明实际教学效果。`);
    setText("jml-total-time", `第 ${runs} 轮 · 三组模拟计算 ${totalMs} ms，不含目录读取`);

    const current=runs;
    setText('jml-herb-metric','读取本机目录信息…');
    try {
      const response=await fetch('./data/herbs/quality.json',{cache:'no-store'});
      const meta=await response.json();
      if (!response.ok || !Number.isSafeInteger(meta.row_count)) throw new Error('missing metadata');
      if (current!==runs) return;
      setText('jml-herb-metric',`${meta.row_count.toLocaleString('zh-CN')} 条 · ${meta.profile==='synthetic'?'虚构样例':'教学目录'}`);
      setText('jml-herb-sub','计数来自当前元数据，条目数不代表物种数。请在药材页核对来源、摘要和聚类样本。');
    } catch {
      if (current!==runs) return;
      setText('jml-herb-metric','未取得目录信息');
      setText('jml-herb-sub','请在药材页核对当前接入的文件。');
    }
  }

  btn?.addEventListener("click", runAll);
  runAll();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initJudgeML, { once: true });
else initJudgeML();
