// 本机课堂模拟。四节点教学轨迹、知识规则生成的合成样本和真实观测分开解释。
import { SYMPTOMS, PATTERNS } from "./knowledge.js?v=20261107defense";

// ===================== 1. 确定性伪随机数（确保教学复现一致） =====================
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

import { groupFolds } from './validation.mjs';
import { gaussianGrid, balanceAt } from './time-series.mjs';
export { fitGaussianProcess } from './time-series.mjs';

// 以下为三组固定的四节点模拟轨迹，其余按预设端点生成。
const DEMO_OBSERVATIONS = {
  kidneyYang: [
    { day: 0, yin: 0.62, yang: 0.22, qi: 0.55, blood: 0.70, stagnation: 0.38, inflammation: 0.00 },
    { day: 7, yin: 0.58, yang: 0.32, qi: 0.72, blood: 0.80, stagnation: 0.25, inflammation: 0.00 },
    { day: 14, yin: 0.54, yang: 0.40, qi: 0.86, blood: 0.90, stagnation: 0.14, inflammation: 0.00 },
    { day: 28, yin: 0.52, yang: 0.46, qi: 0.95, blood: 0.95, stagnation: 0.08, inflammation: 0.00 },
  ],
  liverStag: [
    { day: 0, yin: 0.48, yang: 0.44, qi: 0.34, blood: 0.30, stagnation: 0.90, inflammation: 0.20 },
    { day: 7, yin: 0.49, yang: 0.46, qi: 0.50, blood: 0.48, stagnation: 0.68, inflammation: 0.15 },
    { day: 14, yin: 0.50, yang: 0.49, qi: 0.72, blood: 0.70, stagnation: 0.38, inflammation: 0.08 },
    { day: 28, yin: 0.50, yang: 0.50, qi: 0.95, blood: 0.92, stagnation: 0.12, inflammation: 0.05 },
  ],
  yinDef: [
    { day: 0, yin: 0.20, yang: 0.64, qi: 1.18, blood: 0.88, stagnation: 0.08, inflammation: 0.72 },
    { day: 7, yin: 0.30, yang: 0.60, qi: 1.10, blood: 0.92, stagnation: 0.06, inflammation: 0.48 },
    { day: 14, yin: 0.40, yang: 0.55, qi: 1.04, blood: 0.97, stagnation: 0.05, inflammation: 0.22 },
    { day: 28, yin: 0.46, yang: 0.52, qi: 1.02, blood: 1.00, stagnation: 0.05, inflammation: 0.12 },
  ],
};

export function buildObservationsForSnapshot(snapshot) {
  const pid = snapshot?.pattern?.id;
  if (pid && Object.hasOwn(DEMO_OBSERVATIONS,pid)) return DEMO_OBSERVATIONS[pid];
  const bef = snapshot?.beforeState || { yin: 0.62, yang: 0.22, qi: 0.55, blood: 0.70, stagnation: 0.38, inflammation: 0 };
  const aft = snapshot?.afterState || { yin: 0.52, yang: 0.46, qi: 0.95, blood: 0.95, stagnation: 0.08, inflammation: 0 };
  const interp = u => ({
    yin: bef.yin + (aft.yin - bef.yin) * u,
    yang: bef.yang + (aft.yang - bef.yang) * u,
    qi: bef.qi + (aft.qi - bef.qi) * u,
    blood: bef.blood + (aft.blood - bef.blood) * u,
    stagnation: bef.stagnation + (aft.stagnation - bef.stagnation) * u,
    inflammation: bef.inflammation + (aft.inflammation - bef.inflammation) * u,
  });
  return [
    { day: 0, ...interp(0) },
    { day: 7, ...interp(0.38) },
    { day: 14, ...interp(0.72) },
    { day: 28, ...interp(1.0) },
  ];
}

export function forecastYinYangGP(snapshot, options = {}) {
  const obs = buildObservationsForSnapshot(snapshot);
  const days = obs.map(o => o.day);
  const fit = gaussianGrid(days,options);
  const yinGP=fit(obs.map(p=>p.yin));
  const yangGP=fit(obs.map(p=>p.yang));
  const qiGP=fit(obs.map(p=>p.qi),1.2);
  return {obs,yinGP,yangGP,qiGP,
    day35:balanceAt(35,yinGP,yangGP,qiGP),
    day42:balanceAt(42,yinGP,yangGP,qiGP),
    rmseAvg:Math.hypot(yinGP.loocvRmse,yangGP.loocvRmse)/Math.SQRT2,
    maeAvg:(yinGP.loocvMae+yangGP.loocvMae)/2,
  };
}

// ===================== 4. 模型二：L2 正则化 Softmax 多分类概率辨证器 =====================
const PATTERN_IDS = Object.keys(PATTERNS);
const NUM_CLASSES = PATTERN_IDS.length;
const NUM_FEATURES = SYMPTOMS.length;

function softmax(logits) {
  let maxL = -Infinity;
  for (let i = 0; i < logits.length; i++) if (logits[i] > maxL) maxL = logits[i];
  const exps = new Float64Array(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    exps[i] = Math.exp(logits[i] - maxL);
    sum += exps[i];
  }
  for (let i = 0; i < logits.length; i++) exps[i] /= sum || 1;
  return exps;
}

/**
 * 基于教学知识库规则生成 180 条受控扰动教学样本（含随机症状缺省 + 偶发夹杂症状噪声），
 * 用于演示真实批量梯度下降训练与 5 折交叉验证流程。
 */
function buildTeachingTrainingSet(seed = 20261210, perClass = 30) {
  const rand = mulberry32(seed);
  const X = [];
  const y = [];
  for (let c = 0; c < NUM_CLASSES; c++) {
    const pid = PATTERN_IDS[c];
    for (let k = 0; k < perClass; k++) {
      const vec = new Float64Array(NUM_FEATURES);
      let activeCount = 0;
      for (let j = 0; j < NUM_FEATURES; j++) {
        const w = SYMPTOMS[j].patterns[pid] || 0;
        if (w >= 2) {
          // 主症 74% 出现率
          if (rand() < 0.74) { vec[j] = 1; activeCount++; }
        } else if (w === 1) {
          // 兼症 42% 出现率
          if (rand() < 0.42) { vec[j] = 1; activeCount++; }
        } else {
          // 5% 随机背景兼杂症状（模拟多证夹杂干扰）
          if (rand() < 0.05) { vec[j] = 1; }
        }
      }
      // 保证每条样本至少包含 2 个本证症状
      if (activeCount < 2) {
        const primaries = [];
        for (let j = 0; j < NUM_FEATURES; j++) if ((SYMPTOMS[j].patterns[pid] || 0) >= 1) primaries.push(j);
        for (let m = 0; m < Math.min(2, primaries.length); m++) {
          vec[primaries[(k + m) % primaries.length]] = 1;
        }
      }
      X.push(vec);
      y.push(c);
    }
  }
  return { X, y };
}

function trainSoftmaxOnSplit(X, y, options = {}) {
  const epochs = options.epochs ?? 110;
  const lr = options.lr ?? 0.45;
  const l2 = options.l2 ?? 0.015;
  const N = X.length;

  const W = Array.from({ length: NUM_CLASSES }, () => new Float64Array(NUM_FEATURES));
  const b = new Float64Array(NUM_CLASSES);
  const lossHistory = [];

  for (let ep = 0; ep < epochs; ep++) {
    const gradW = Array.from({ length: NUM_CLASSES }, () => new Float64Array(NUM_FEATURES));
    const gradB = new Float64Array(NUM_CLASSES);
    let loss = 0;

    for (let n = 0; n < N; n++) {
      const x = X[n];
      const logits = new Float64Array(NUM_CLASSES);
      for (let c = 0; c < NUM_CLASSES; c++) {
        let z = b[c];
        for (let j = 0; j < NUM_FEATURES; j++) if (x[j]) z += W[c][j] * x[j];
        logits[c] = z;
      }
      const probs = softmax(logits);
      const target = y[n];
      loss -= Math.log(Math.max(1e-9, probs[target]));

      for (let c = 0; c < NUM_CLASSES; c++) {
        const diff = probs[c] - (c === target ? 1 : 0);
        gradB[c] += diff;
        for (let j = 0; j < NUM_FEATURES; j++) {
          if (x[j]) gradW[c][j] += diff * x[j];
        }
      }
    }

    let reg = 0;
    for (let c = 0; c < NUM_CLASSES; c++) {
      b[c] -= (lr * gradB[c]) / N;
      for (let j = 0; j < NUM_FEATURES; j++) {
        reg += W[c][j] * W[c][j];
        W[c][j] -= lr * (gradW[c][j] / N + l2 * W[c][j]);
      }
    }
    lossHistory.push(loss / N + 0.5 * l2 * reg);
  }

  return { W, b, lossHistory };
}

const parameters={epochs:110,lr:0.48,l2:0.015};
export class TCMProbabilisticClassifier {
  constructor(seed = 20261210, lazy = false) {
    this.seed = seed;
    if (!lazy) this.train(seed);
  }

  train(seed = this.seed) {
    this.seed = seed;
    const t0 = performance.now();
    const { X, y } = buildTeachingTrainingSet(seed, 30);
    const { W, b, lossHistory } = trainSoftmaxOnSplit(X, y, parameters);
    this.W = W;
    this.b = b;
    this.lossHistory = lossHistory;
    this.sampleCount = X.length;

    // 真实 5 折交叉验证（5-Fold CV Accuracy）
    const folds = 5;
    const bins=groupFolds(X,y,folds);
    this.cvMatrix=Array.from({length:NUM_CLASSES},()=>Array(NUM_CLASSES).fill(0));
    let correct = 0;
    for (let f = 0; f < folds; f++) {
      const trX = [], trY = [], teX = [], teY = [];
      for (let i = 0; i < X.length; i++) {
        if (bins[i] === f) { teX.push(X[i]); teY.push(y[i]); }
        else { trX.push(X[i]); trY.push(y[i]); }
      }
      const sub = trainSoftmaxOnSplit(trX, trY, parameters);
      for (let i = 0; i < teX.length; i++) {
        const logits = new Float64Array(NUM_CLASSES);
        for (let c = 0; c < NUM_CLASSES; c++) {
          let z = sub.b[c];
          for (let j = 0; j < NUM_FEATURES; j++) if (teX[i][j]) z += sub.W[c][j] * teX[i][j];
          logits[c] = z;
        }
        let bestC = 0;
        for (let c = 1; c < NUM_CLASSES; c++) if (logits[c] > logits[bestC]) bestC = c;
        this.cvMatrix[teY[i]][bestC]++;
        if (bestC === teY[i]) correct++;
      }
    }
    this.cvAccuracy = correct / X.length;
    this.trainMs = performance.now() - t0;
    return this.getSummary();
  }

  getSummary() {
    if (!this.W) return this.train();
    return {
      sampleCount: this.sampleCount,
      epochs: parameters.epochs,
      seed:this.seed,
      numFeatures: NUM_FEATURES,
      numClasses: NUM_CLASSES,
      startLoss: this.lossHistory[0],
      endLoss: this.lossHistory[this.lossHistory.length - 1],
      cvAccuracy: this.cvAccuracy,
      trainMs: this.trainMs,
    };
  }

  /**
   * 依据症状标签列表或当前证候执行 Softmax 概率推断、香农熵不确定性计算与特征贡献归因
   */
  predictFromSymptomLabels(labels = []) {
    if (!this.W) this.train();
    const labelSet = new Set(labels);
    const x = new Float64Array(NUM_FEATURES);
    let activeCount = 0;
    for (let j = 0; j < NUM_FEATURES; j++) {
      const s = SYMPTOMS[j];
      if (labelSet.has(s.label) || (s.aliases || []).some(a => labelSet.has(a))) {
        x[j] = 1;
        activeCount++;
      }
    }

    const logits = new Float64Array(NUM_CLASSES);
    for (let c = 0; c < NUM_CLASSES; c++) {
      let z = this.b[c];
      for (let j = 0; j < NUM_FEATURES; j++) if (x[j]) z += this.W[c][j] * x[j];
      logits[c] = z;
    }
    const probs = softmax(logits);

    const ranked = PATTERN_IDS.map((pid, idx) => ({
      id: pid,
      name: PATTERNS[pid].name,
      accent: PATTERNS[pid].accent,
      prob: probs[idx],
      classIdx: idx,
    })).sort((a, b) => b.prob - a.prob);

    // 归一化香农信息熵 H_norm ∈ [0, 1]，越低代表确定性越高
    let entropy = 0;
    for (let c = 0; c < NUM_CLASSES; c++) {
      if (probs[c] > 1e-9) entropy -= probs[c] * Math.log(probs[c]);
    }
    const normEntropy = entropy / Math.log(NUM_CLASSES);
    const confidence = Math.max(0, Math.min(1, 1 - normEntropy));

    // 对最高概率类别计算各激活症状的特征归因贡献 w_{c*, j} * x_j
    const topClassIdx = ranked[0].classIdx;
    const attributions = [];
    for (let j = 0; j < NUM_FEATURES; j++) {
      if (x[j] > 0) {
        attributions.push({
          label: SYMPTOMS[j].label,
          weight: this.W[topClassIdx][j],
        });
      }
    }
    attributions.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));

    return {
      activeCount,
      ranked,
      top: ranked[0],
      normEntropy,
      confidence,
      attributions: attributions.slice(0, 5),
    };
  }
}

export const defaultClassifier = new TCMProbabilisticClassifier(20261210,true);
