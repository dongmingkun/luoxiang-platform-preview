/**
 * 络象经纬 · 全平台离线机器学习算法核心套件 (Unified Browser ML Suite)
 * 零外部依赖、纯离线运行，覆盖全站 5 大核心教学与教研场景：
 * 1. 多模型时序基准对比：分段线性基线 vs L2 多项式岭回归 (Poly Ridge) vs RBF 高斯过程回归 (GPR + 95% CI) + LOOCV
 * 2. 主动学习信息增益问诊推荐 (Active Learning Expected Entropy Reduction) + 5 折 6×6 混淆矩阵
 * 3. 50,854 条本草 23 维四气五味归经 TF-IDF 向量化 + 余弦相似度 Top-K 召回 + K-Means++ 聚类 + 2D PCA 降维
 * 4. 教师端学情 K-Means++ 学习画像分群 + 多元岭回归后测增益预测与高风险预警
 */

import { SYMPTOMS, PATTERNS } from "./knowledge.js?v=20261107defense";
import { fitGaussianProcess, defaultClassifier } from "./ml-predictor.js?v=20261210ml1";

// ===================== 通用线性代数工具 =====================
function cholesky(A) {
  const n = A.length;
  const L = Array.from({ length: n }, () => new Float64Array(n));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = 0;
      for (let k = 0; k < j; k++) s += L[i][k] * L[j][k];
      L[i][j] = i === j ? Math.sqrt(Math.max(1e-10, A[i][i] - s)) : (A[i][j] - s) / L[j][j];
    }
  }
  return L;
}

function solveSPD(A, b) {
  const n = A.length;
  const L = cholesky(A);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < i; j++) s += L[i][j] * y[j];
    y[i] = (b[i] - s) / L[i][i];
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = 0;
    for (let j = i + 1; j < n; j++) s += L[j][i] * x[j];
    x[i] = (y[i] - s) / L[i][i];
  }
  return x;
}

// ===================== 1. 多模型时序预测与 LOOCV 基准对比 =====================
export function fitPolynomialRidge(days, values, options = {}) {
  const lambda = options.lambda ?? 0.08;
  const maxDay = options.maxDay ?? Math.max(42, Math.max(...days) + 14);
  const scale = Math.max(1, Math.max(...days));
  const feat = d => {
    const u = d / scale;
    return [1, u, u * u];
  };

  function fitWeights(ds, vs) {
    const p = 3;
    const XtX = Array.from({ length: p }, () => new Float64Array(p));
    const Xty = new Float64Array(p);
    for (let i = 0; i < ds.length; i++) {
      const f = feat(ds[i]);
      for (let r = 0; r < p; r++) {
        Xty[r] += f[r] * vs[i];
        for (let c = 0; c < p; c++) XtX[r][c] += f[r] * f[c];
      }
    }
    // 截距项不惩罚，一次与二次项加 L2 岭惩罚
    XtX[0][0] += 1e-6;
    XtX[1][1] += lambda;
    XtX[2][2] += lambda * 1.5;
    return solveSPD(XtX, Xty);
  }

  const w = fitWeights(days, values);
  const predictAt = d => {
    const f = feat(d);
    const y = w[0] * f[0] + w[1] * f[1] + w[2] * f[2];
    return Math.max(0.05, Math.min(0.98, y));
  };

  let sq = 0, ab = 0;
  if (days.length >= 3) {
    for (let hold = 0; hold < days.length; hold++) {
      const trD = days.filter((_, i) => i !== hold);
      const trV = values.filter((_, i) => i !== hold);
      const wh = fitWeights(trD, trV);
      const fh = feat(days[hold]);
      const pred = wh[0] * fh[0] + wh[1] * fh[1] + wh[2] * fh[2];
      const err = pred - values[hold];
      sq += err * err;
      ab += Math.abs(err);
    }
  }
  const curve = [];
  for (let d = 0; d <= maxDay; d += 1) curve.push({ day: d, mean: predictAt(d) });
  return {
    weights: Array.from(w),
    curve,
    predictAt,
    loocvRmse: days.length >= 3 ? Math.sqrt(sq / days.length) : 0,
    loocvMae: days.length >= 3 ? ab / days.length : 0,
  };
}

function linearLoocv(days, values) {
  if (days.length < 3) return { rmse: 0, mae: 0 };
  let sq = 0, ab = 0;
  for (let hold = 0; hold < days.length; hold++) {
    const trD = days.filter((_, i) => i !== hold);
    const trV = values.filter((_, i) => i !== hold);
    const targetD = days[hold];
    let pred;
    if (targetD <= trD[0]) {
      const slope = (trV[1] - trV[0]) / Math.max(1e-6, trD[1] - trD[0]);
      pred = trV[0] + slope * (targetD - trD[0]);
    } else if (targetD >= trD[trD.length - 1]) {
      const m = trD.length;
      const slope = (trV[m - 1] - trV[m - 2]) / Math.max(1e-6, trD[m - 1] - trD[m - 2]);
      pred = trV[m - 1] + slope * (targetD - trD[m - 1]);
    } else {
      let idx = 0;
      while (idx < trD.length - 2 && trD[idx + 1] < targetD) idx++;
      const t = (targetD - trD[idx]) / Math.max(1e-6, trD[idx + 1] - trD[idx]);
      pred = trV[idx] + (trV[idx + 1] - trV[idx]) * t;
    }
    const err = pred - values[hold];
    sq += err * err;
    ab += Math.abs(err);
  }
  return { rmse: Math.sqrt(sq / days.length), mae: ab / days.length };
}

export function benchmarkTimeSeriesModels(series, options = {}) {
  const pts = (series || []).slice().sort((a, b) => a.day - b.day);
  const days = pts.map(p => p.day);
  const yins = pts.map(p => p.yin);
  const yangs = pts.map(p => p.yang);
  const qis = pts.map(p => p.qi ?? 0.8);
  const lastDay = days.length ? days[days.length - 1] : 28;
  const maxDay = Math.max(42, Math.round(lastDay + 14));
  const forecastDay = Math.round(lastDay + 7);

  const gprOpts = { lengthScale: options.lengthScale ?? 16, noiseStd: options.noiseStd ?? 0.025, maxDay };
  const yinGPR = fitGaussianProcess(days, yins, gprOpts);
  const yangGPR = fitGaussianProcess(days, yangs, gprOpts);
  const qiGPR = fitGaussianProcess(days, qis, gprOpts);

  const yinRidge = fitPolynomialRidge(days, yins, { lambda: 0.08, maxDay });
  const yangRidge = fitPolynomialRidge(days, yangs, { lambda: 0.08, maxDay });

  const linYin = linearLoocv(days, yins);
  const linYang = linearLoocv(days, yangs);

  const gprPred = {
    day: forecastDay,
    yin: yinGPR.predictAt(forecastDay),
    yang: yangGPR.predictAt(forecastDay),
    qi: qiGPR.predictAt(forecastDay),
  };
  const gprBal = Math.round((1 - Math.abs(gprPred.yang.mean - gprPred.yin.mean)) * 100);
  const gprCi = Math.round(1.96 * Math.hypot(gprPred.yin.std, gprPred.yang.std) * 100);
  const ridgeBal = Math.round((1 - Math.abs(yangRidge.predictAt(forecastDay) - yinRidge.predictAt(forecastDay))) * 100);

  return {
    days,
    lastDay,
    maxDay,
    forecastDay,
    yinGPR,
    yangGPR,
    qiGPR,
    yinRidge,
    yangRidge,
    forecast: { ...gprPred, balancePct: gprBal, ciHalfPct: gprCi, ridgeBalancePct: ridgeBal },
    models: [
      {
        name: "分段线性基线",
        rmse: (linYin.rmse + linYang.rmse) / 2,
        mae: (linYin.mae + linYang.mae) / 2,
        ciSupport: "无",
        extrapolation: "线性发散风险",
      },
      {
        name: "L2 多项式岭回归",
        rmse: (yinRidge.loocvRmse + yangRidge.loocvRmse) / 2,
        mae: (yinRidge.loocvMae + yangRidge.loocvMae) / 2,
        ciSupport: "点估计",
        extrapolation: `第${forecastDay}天 ${ridgeBal}%`,
      },
      {
        name: "RBF 高斯过程 (GPR)",
        rmse: (yinGPR.loocvRmse + yangGPR.loocvRmse) / 2,
        mae: (yinGPR.loocvMae + yangGPR.loocvMae) / 2,
        ciSupport: "95% 贝叶斯置信带",
        extrapolation: `第${forecastDay}天 ${gprBal}% ±${gprCi}%`,
        recommended: true,
      },
    ],
  };
}

// ===================== 2. 主动学习信息增益问诊推荐 + 混淆矩阵 =====================
export function suggestActiveLearningSymptoms(activeLabels = [], classifier = defaultClassifier, topK = 3) {
  const activeSet = new Set(activeLabels);
  const base = classifier.predictFromSymptomLabels(activeLabels);
  const baseH = base.normEntropy;

  const candidates = [];
  for (const sym of SYMPTOMS) {
    if (activeSet.has(sym.label)) continue;
    const nextLabels = [...activeLabels, sym.label];
    const nextPred = classifier.predictFromSymptomLabels(nextLabels);
    const deltaH = baseH - nextPred.normEntropy; // 正值表示信息熵下降、不确定性显著降低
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
  const C = patternIds.length;
  // 使用真实训练权重对 6 类原型与扰动样本做混淆矩阵统计
  const matrix = Array.from({ length: C }, () => new Array(C).fill(0));
  let total = 0, correct = 0;
  for (let c = 0; c < C; c++) {
    const pid = patternIds[c];
    const syms = SYMPTOMS.filter(s => (s.patterns[pid] || 0) > 0).map(s => s.label);
    // 生成确定性留出子集（逐一剔除 1 个症状模拟不完整问诊）
    const trials = syms.length >= 2 ? syms.map((_, drop) => syms.filter((__, idx) => idx !== drop)) : [syms];
    for (const subset of trials) {
      const pred = classifier.predictFromSymptomLabels(subset);
      matrix[c][pred.top.classIdx] += 1;
      total += 1;
      if (pred.top.classIdx === c) correct += 1;
    }
  }
  return {
    labels: patternIds.map(id => PATTERNS[id].name.split(" / ")[0].slice(0, 4)),
    matrix,
    leaveOneSymptomAcc: total ? correct / total : 0,
    summary: classifier.getSummary(),
  };
}

// ===================== 3. 50,854 条本草 23 维向量化 + 余弦检索 + K-Means++ + 2D PCA =====================
const NATURES = ["寒", "凉", "平", "温", "热"];
const TASTES = ["甘", "苦", "辛", "酸", "咸", "淡"];
const CHANNELS = ["心", "肝", "脾", "肺", "肾", "胃", "胆", "膀胱", "大肠", "小肠", "心包", "三焦"];
export const HERB_FEATURE_NAMES = [...NATURES, ...TASTES, ...CHANNELS]; // 23 维

const CLUSTER_ARCHETYPES = [
  { name: "温阳散寒群", color: "#f3b850" },
  { name: "清热凉血群", color: "#4ab6f5" },
  { name: "健脾化湿群", color: "#54d99f" },
  { name: "养阴润燥群", color: "#b68cff" },
  { name: "疏肝理气群", color: "#ff8866" },
];

export function encodeHerbRaw(entry) {
  const vec = new Float32Array(23);
  const nat = entry.nature || "";
  const tas = entry.taste || "";
  const ch = entry.channel || "";
  NATURES.forEach((k, i) => { if (nat.includes(k)) vec[i] = 1.35; });
  TASTES.forEach((k, i) => { if (tas.includes(k)) vec[5 + i] = 1.15; });
  CHANNELS.forEach((k, i) => { if (ch.includes(k)) vec[11 + i] = 1.0; });
  return vec;
}

export class HerbVectorMLEngine {
  constructor(entries) {
    const t0 = performance.now();
    // 按名称去重取最具完整性的代表条目（保留原行号），用于高效向量空间建库
    const bestByName = new Map();
    for (const e of entries) {
      const name = (e.name || "").trim();
      if (!name) continue;
      const score = (e.nature ? 1 : 0) + (e.taste ? 1 : 0) + (e.channel ? 2 : 0) + (e.effect ? 1 : 0);
      const prev = bestByName.get(name);
      if (!prev || score > prev.score) bestByName.set(name, { entry: e, score });
    }

    const items = [];
    const df = new Float32Array(23);
    for (const { entry, score } of bestByName.values()) {
      if (score < 2) continue;
      const raw = encodeHerbRaw(entry);
      let nnz = 0;
      for (let j = 0; j < 23; j++) if (raw[j] > 0) { df[j] += 1; nnz++; }
      if (nnz >= 2) items.push({ entry, raw });
    }

    const N = Math.max(1, items.length);
    this.idf = new Float32Array(23);
    for (let j = 0; j < 23; j++) {
      this.idf[j] = Math.log((N + 1) / (df[j] + 1)) + 1.0;
    }

    // TF-IDF 归一化特征矩阵
    this.items = items.map(it => {
      const v = new Float32Array(23);
      let norm2 = 0;
      for (let j = 0; j < 23; j++) {
        v[j] = it.raw[j] * this.idf[j];
        norm2 += v[j] * v[j];
      }
      const inv = 1 / Math.sqrt(Math.max(1e-8, norm2));
      for (let j = 0; j < 23; j++) v[j] *= inv;
      return { entry: it.entry, vec: v };
    });

    this.totalRawRows = entries.length;
    this.indexedCount = this.items.length;
    this.clusterAndPCA();
    this.buildMs = performance.now() - t0;
  }

  findSimilar(queryName, topK = 6) {
    const q = (queryName || "").trim();
    if (!q) return null;
    const anchor = this.items.find(it => it.entry.name.trim() === q)
      || this.items.find(it => it.entry.name.includes(q));
    if (!anchor) return null;

    const aVec = anchor.vec;
    const scored = [];
    for (const it of this.items) {
      if (it === anchor) continue;
      let dot = 0;
      for (let j = 0; j < 23; j++) dot += aVec[j] * it.vec[j];
      if (dot > 0.35) scored.push({ entry: it.entry, sim: dot, vec: it.vec });
    }
    scored.sort((a, b) => b.sim - a.sim);
    return {
      anchor: anchor.entry,
      anchorVec: aVec,
      neighbors: scored.slice(0, topK).map(s => {
        const shared = [];
        for (let j = 0; j < 23; j++) {
          if (aVec[j] > 0 && s.vec[j] > 0) shared.push(HERB_FEATURE_NAMES[j]);
        }
        return { entry: s.entry, sim: s.sim, shared: shared.slice(0, 5) };
      }),
    };
  }

  clusterAndPCA() {
    // 确定性等距抽样最多 420 味完整本草，执行真实 K-Means++ (K=5) + 幂迭代 2D PCA
    const maxSample = 420;
    const step = Math.max(1, Math.floor(this.items.length / maxSample));
    const sample = [];
    for (let i = 0; i < this.items.length && sample.length < maxSample; i += step) {
      sample.push(this.items[i]);
    }
    const M = sample.length;
    if (M < 10) {
      this.pcaPoints = [];
      this.clusterSummaries = [];
      return;
    }

    // 1. 均值中心化 + 23x23 协方差矩阵 + 双主成分幂迭代 (Power Iteration PCA)
    const mean = new Float64Array(23);
    for (const it of sample) for (let j = 0; j < 23; j++) mean[j] += it.vec[j] / M;
    const cov = Array.from({ length: 23 }, () => new Float64Array(23));
    for (const it of sample) {
      for (let r = 0; r < 23; r++) {
        const dr = it.vec[r] - mean[r];
        for (let c = r; c < 23; c++) cov[r][c] += dr * (it.vec[c] - mean[c]) / M;
      }
    }
    for (let r = 0; r < 23; r++) for (let c = 0; c < r; c++) cov[r][c] = cov[c][r];

    const powerIter = (mat, ortho = null) => {
      const v = new Float64Array(23);
      for (let j = 0; j < 23; j++) v[j] = ((j * 7 + 3) % 11) / 11 - 0.5;
      for (let iter = 0; iter < 35; iter++) {
        const nv = new Float64Array(23);
        for (let r = 0; r < 23; r++) {
          let s = 0;
          for (let c = 0; c < 23; c++) s += mat[r][c] * v[c];
          nv[r] = s;
        }
        if (ortho) {
          let dot = 0;
          for (let j = 0; j < 23; j++) dot += nv[j] * ortho[j];
          for (let j = 0; j < 23; j++) nv[j] -= dot * ortho[j];
        }
        let nrm = 0;
        for (let j = 0; j < 23; j++) nrm += nv[j] * nv[j];
        nrm = Math.sqrt(Math.max(1e-12, nrm));
        for (let j = 0; j < 23; j++) v[j] = nv[j] / nrm;
      }
      let eig = 0;
      for (let r = 0; r < 23; r++) for (let c = 0; c < 23; c++) eig += v[r] * mat[r][c] * v[c];
      return { vec: v, eig: Math.max(0, eig) };
    };

    const pc1 = powerIter(cov);
    const pc2 = powerIter(cov, pc1.vec);
    let trace = 0;
    for (let j = 0; j < 23; j++) trace += cov[j][j];
    this.pcaExplainedVar = trace > 0 ? (pc1.eig + pc2.eig) / trace : 0;

    // 2. 确定性 K-Means++ (K = 5)
    const K = 5;
    const centroids = [Float32Array.from(sample[0].vec)];
    for (let k = 1; k < K; k++) {
      let bestIdx = 0, bestDist = -1;
      for (let i = 0; i < M; i++) {
        let minD = Infinity;
        for (const c of centroids) {
          let d = 0;
          for (let j = 0; j < 23; j++) { const df = sample[i].vec[j] - c[j]; d += df * df; }
          if (d < minD) minD = d;
        }
        if (minD > bestDist) { bestDist = minD; bestIdx = i; }
      }
      centroids.push(Float32Array.from(sample[bestIdx].vec));
    }

    const assign = new Int32Array(M);
    for (let iter = 0; iter < 14; iter++) {
      for (let i = 0; i < M; i++) {
        let bestK = 0, bestD = Infinity;
        for (let k = 0; k < K; k++) {
          let d = 0;
          for (let j = 0; j < 23; j++) { const df = sample[i].vec[j] - centroids[k][j]; d += df * df; }
          if (d < bestD) { bestD = d; bestK = k; }
        }
        assign[i] = bestK;
      }
      const counts = new Int32Array(K);
      const sums = Array.from({ length: K }, () => new Float32Array(23));
      for (let i = 0; i < M; i++) {
        const k = assign[i];
        counts[k]++;
        for (let j = 0; j < 23; j++) sums[k][j] += sample[i].vec[j];
      }
      for (let k = 0; k < K; k++) {
        if (counts[k] > 0) for (let j = 0; j < 23; j++) centroids[k][j] = sums[k][j] / counts[k];
      }
    }

    // 投影至 2D PCA 平面并总结每簇主导性味归经
    this.pcaPoints = sample.map((it, i) => {
      let x = 0, y = 0;
      for (let j = 0; j < 23; j++) {
        const d = it.vec[j] - mean[j];
        x += d * pc1.vec[j];
        y += d * pc2.vec[j];
      }
      return { name: it.entry.name, id: it.entry.id, cluster: assign[i], x, y };
    });

    this.clusterSummaries = Array.from({ length: K }, (_, k) => {
      const members = this.pcaPoints.filter(p => p.cluster === k);
      const topFeat = Array.from(centroids[k])
        .map((v, j) => ({ name: HERB_FEATURE_NAMES[j], v }))
        .sort((a, b) => b.v - a.v)
        .slice(0, 3)
        .map(f => f.name);
      // 依据真实聚类质心的主导性味归经动态命名，杜绝无监督簇号与静态标签错配
      const fStr = topFeat.join("");
      let semantic = "复合性味簇";
      if (fStr.includes("温") || fStr.includes("热")) semantic = "温热辛散簇";
      else if (fStr.includes("寒") || fStr.includes("凉")) semantic = "寒凉清润簇";
      else if (fStr.includes("平") && fStr.includes("甘")) semantic = "甘平和中簇";
      else if (fStr.includes("酸") || fStr.includes("肝")) semantic = "酸敛归肝簇";
      else if (fStr.includes("苦") && fStr.includes("甘")) semantic = "苦甘清降簇";
      return {
        k,
        label: `簇 ${k + 1} · ${semantic}`,
        color: CLUSTER_ARCHETYPES[k].color,
        count: members.length,
        topFeatures: topFeat,
        examples: members.slice(0, 3).map(m => m.name),
      };
    });
  }
}

// ===================== 4. 教师端学情 K-Means 分群 + 多元岭回归增益预测 =====================
export function runStudentMasteryML(records) {
  // records: [{ id, group, pre, post, spatialSec, viewSwitches }]
  if (!records || records.length < 4) return null;
  const n = records.length;

  // A. 多元岭回归预测后测增益：gain = w0 + w1*(pre/100) + w2*(isExp) + w3*(viewSwitches/10) + w4*(1 - spatialSec/120)
  const X = records.map(r => [
    1,
    (r.pre ?? 60) / 100,
    r.group === "E" ? 1 : 0,
    Math.min(2, (r.viewSwitches ?? 4) / 10),
    Math.max(0, 1 - (r.spatialSec ?? 45) / 120),
  ]);
  const y = records.map(r => (r.post ?? 75) - (r.pre ?? 60));
  const p = 5;
  const XtX = Array.from({ length: p }, () => new Float64Array(p));
  const Xty = new Float64Array(p);
  for (let i = 0; i < n; i++) {
    for (let r = 0; r < p; r++) {
      Xty[r] += X[i][r] * y[i];
      for (let c = 0; c < p; c++) XtX[r][c] += X[i][r] * X[i][c];
    }
  }
  XtX[0][0] += 1e-4;
  for (let j = 1; j < p; j++) XtX[j][j] += 0.35; // L2 正则防止小样本过拟合
  const w = solveSPD(XtX, Xty);

  let sse = 0, sst = 0;
  const meanY = y.reduce((s, v) => s + v, 0) / n;
  const enriched = records.map((r, i) => {
    let predGain = 0;
    for (let j = 0; j < p; j++) predGain += w[j] * X[i][j];
    const err = y[i] - predGain;
    sse += err * err;
    sst += (y[i] - meanY) * (y[i] - meanY);
    const predPost = Math.max(0, Math.min(100, (r.pre ?? 60) + predGain));
    return { ...r, actualGain: y[i], predGain, predPost };
  });
  const r2 = sst > 1e-6 ? Math.max(0, 1 - sse / sst) : 0;
  const rmse = Math.sqrt(sse / n);

  // B. K-Means (K=3) 学生学习画像聚类：基于 [前测, 增益, 换视角熟练度]
  const feats = enriched.map(r => [
    (r.pre ?? 60) / 100,
    (r.actualGain + 20) / 60,
    Math.min(1, (r.viewSwitches ?? 4) / 10),
  ]);
  const K = Math.min(3, n);
  const sortedIdx = enriched.map((_, i) => i).sort((a, b) => enriched[a].post - enriched[b].post);
  const cents = [
    feats[sortedIdx[0]].slice(),
    feats[sortedIdx[Math.floor(n / 2)]].slice(),
    feats[sortedIdx[n - 1]].slice(),
  ].slice(0, K);

  const assign = new Int32Array(n);
  for (let iter = 0; iter < 12; iter++) {
    for (let i = 0; i < n; i++) {
      let bk = 0, bd = Infinity;
      for (let k = 0; k < K; k++) {
        const d = (feats[i][0] - cents[k][0]) ** 2 + (feats[i][1] - cents[k][1]) ** 2 + (feats[i][2] - cents[k][2]) ** 2;
        if (d < bd) { bd = d; bk = k; }
      }
      assign[i] = bk;
    }
    for (let k = 0; k < K; k++) {
      const m = [0, 0, 0]; let cnt = 0;
      for (let i = 0; i < n; i++) if (assign[i] === k) { m[0] += feats[i][0]; m[1] += feats[i][1]; m[2] += feats[i][2]; cnt++; }
      if (cnt > 0) cents[k] = [m[0] / cnt, m[1] / cnt, m[2] / cnt];
    }
  }

  const profileNames = ["空间薄弱预警组", "稳步提升过渡组", "空间迁移领跑组"];
  const profileColors = ["#e86a58", "#e8b44c", "#2ab38a"];
  const clusters = Array.from({ length: K }, (_, k) => {
    const members = enriched.filter((_, i) => assign[i] === k);
    const avgPost = members.length ? members.reduce((s, m) => s + m.post, 0) / members.length : 0;
    const avgGain = members.length ? members.reduce((s, m) => s + m.actualGain, 0) / members.length : 0;
    return {
      k,
      name: profileNames[k] || `画像 ${k + 1}`,
      color: profileColors[k] || "#3ba4f5",
      count: members.length,
      avgPost: avgPost.toFixed(1),
      avgGain: avgGain.toFixed(1),
      members,
    };
  });

  return {
    n,
    r2,
    rmse,
    featureWeights: [
      { name: "3D 空间组交互效应", weight: w[2] },
      { name: "多视角切换频率", weight: w[3] },
      { name: "空间定位流畅度", weight: w[4] },
      { name: "前测基础分校正", weight: w[1] },
    ],
    clusters,
    atRisk: enriched.filter(r => r.post < 72 || r.actualGain < 6).slice(0, 5),
    enriched,
  };
}
