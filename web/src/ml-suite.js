// 教学计算。数据验证、目录向量检索和确定性聚类分别有独立的纯函数模块。
import { kMeans } from './k-means.mjs';
import { SYMPTOMS, PATTERNS } from "./knowledge.js?v=20261107defense";
import { defaultClassifier } from "./ml-predictor.js?v=20261210ml1";

import { cholesky, solveFactored } from './time-series.mjs';
export { benchmarkTimeSeriesModels, fitPolynomialRidge } from './time-series.mjs';

// ===================== 2. 假设增加一个特征时的熵变 + 混淆矩阵 =====================
export function suggestActiveLearningSymptoms(activeLabels = [], classifier = defaultClassifier, topK = 3) {
  const activeSet = new Set(activeLabels);
  const base = classifier.predictFromSymptomLabels(activeLabels);
  const baseH = base.normEntropy;

  const candidates = [];
  for (const sym of SYMPTOMS) {
    if (activeSet.has(sym.label) || sym.aliases?.some(a=>activeSet.has(a))) continue;
    const nextLabels = [...activeLabels, sym.label];
    const nextPred = classifier.predictFromSymptomLabels(nextLabels);
    const deltaH = baseH - nextPred.normEntropy; // 条件变化量，不代表期望信息增益
    const confGainPct = Math.round((nextPred.confidence - base.confidence) * 100);
    candidates.push({
      id: sym.id,
      label: sym.label,
      deltaH,
      confGainPct,
      targetPattern: nextPred.top.name.split(" / ")[0],
      nextConfidencePct: Math.round(nextPred.confidence * 100),
    });
  }
  candidates.sort((a, b) => b.deltaH - a.deltaH);
  return {
    baseEntropy: baseH,
    baseConfidencePct: Math.round(base.confidence * 100),
    suggestions: candidates.slice(0, topK),
  };
}

export function computeClassifierDiagnostics(classifier = defaultClassifier) {
  const patternIds = Object.keys(PATTERNS);
  const summary=classifier.getSummary();
  return {
    labels: patternIds.map(id => PATTERNS[id].name.split(" / ")[0].slice(0, 4)),
    matrix:classifier.cvMatrix.map(row=>row.slice()), summary,
  };
}

// 目录运算也可单独在 Worker 中使用，不需要加载四诊知识库。
export { HERB_FEATURE_NAMES, encodeHerbRaw, HerbVectorMLEngine } from './herb-vectors.mjs';

export function runStudentMasteryML(records) {
  const valid = n => Number.isFinite(n) && n >= 0 && n <= 100;
  if (!Array.isArray(records) || records.length < 4 ||
      records.some(r => !valid(r?.pre) || !valid(r.post) || !['E','C'].includes(r.group))) return null;
  const n = records.length;
  // 固定量纲，无需从留出样本估计均值或方差。可选列有缺失或无变化时整列舍弃。
  const fields = [
    ['前测每 10 分', r => r.pre / 10],
    ['实验组相对对照组', r => Number(r.group === 'E')],
    ['切换每 10 次', r => Number.isSafeInteger(r.viewSwitches) && r.viewSwitches >= 0 ? r.viewSwitches/10 : null],
    ['用时每分钟', r => Number.isFinite(r.spatialSec) && r.spatialSec >= 0 ? r.spatialSec/60 : null],
  ].filter(([,get]) => records.every(r => Number.isFinite(get(r))) && records.some(r => get(r) !== get(records[0])));
  const X = records.map(r => [1, ...fields.map(([,get]) => get(r))]);
  const y = records.map(r => r.post - r.pre);
  const p = fields.length + 1;
  const gram = Array.from({length:p}, () => new Float64Array(p));
  const rhs = new Float64Array(p);
  for (let i=0; i<n; i++) for (let j=0; j<p; j++) {
    rhs[j] += X[i][j] * y[i];
    for (let k=0; k<p; k++) gram[j][k] += X[i][j] * X[i][k];
  }
  // 截距不惩罚。复用一次 Cholesky 分解，通过帽子矩阵对角元计算留一残差。
  for (let j=1; j<p; j++) gram[j][j] += 0.35;
  const L = cholesky(gram);
  const w = solveFactored(L, rhs);
  const dot = (a,b) => a.reduce((s,v,j) => s + v*b[j], 0);
  const mean = y.reduce((a,b) => a+b,0) / n;
  let sse = 0, press = 0, sst = 0;
  const enriched = records.map((r,i) => {
    const predGain = dot(X[i], w);
    const h = dot(X[i], solveFactored(L, X[i]));
    const residual = y[i] - predGain;
    const looResidual = h < 1-1e-10 ? residual / (1-h) : NaN;
    sse += residual ** 2;
    press += looResidual ** 2;
    sst += (y[i]-mean) ** 2;
    return { ...r, actualGain: y[i], predGain, predPost:r.pre + predGain, looGain:y[i]-looResidual };
  });
  if (![sse,press,sst].every(Number.isFinite)) return null;
  const { labels, counts } = kMeans(records.map((r,i) => [r.pre/100, y[i]/100]), 3);
  const clusters = counts.map((count,k) => {
    let post = 0, gain = 0;
    for (let i=0; i<n; i++) if (labels[i] === k) { post += records[i].post; gain += y[i]; }
    return { count, avgPost: post/count, avgGain: gain/count };
  }).sort((a,b) => a.avgGain - b.avgGain || a.avgPost - b.avgPost);
  return {
    n, r2: sst > 1e-10 ? 1-sse/sst : null, rmse: Math.sqrt(sse/n), cvRmse: Math.sqrt(press/n),
    featureWeights: fields.map(([name],j) => ({ name, weight:w[j+1] })),
    enriched, clusters,
  };
}
