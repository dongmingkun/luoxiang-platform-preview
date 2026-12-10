/**
 * 络象经纬 · 浏览器端可解释机器学习预测分析引擎 (Pure-JS Offline ML Engine)
 * 包含两个真实可复现的统计机器学习模型（零外部依赖、离线运行）：
 * 1. 高斯过程回归 (Gaussian Process Regression, GPR) — RBF 核 + 精确 Cholesky 分解 + 95% 置信带 + 留一交叉验证 (LOOCV)
 * 2. L2 正则化多分类 Softmax 回归 — 批量梯度下降在线训练 + 5 折交叉验证 + 香农熵不确定性 + 症状特征归因 (Attribution)
 *
 * 严格学术边界声明：
 * 所有训练与预测仅基于教学知识库参数与受控教学扰动样本，用于展示时序趋势外推、不确定性量化与可解释归因，
 * 绝不作为临床诊断、处方依据或真实患者疗效预测。
 */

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

// ===================== 2. 精确线性代数：Cholesky 分解与三角求解 =====================
function choleskyDecompose(A) {
  const n = A.length;
  const L = Array.from({ length: n }, () => new Float64Array(n));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = 0;
      for (let k = 0; k < j; k++) sum += L[i][k] * L[j][k];
      if (i === j) {
        const diag = A[i][i] - sum;
        L[i][j] = Math.sqrt(Math.max(1e-10, diag));
      } else {
        L[i][j] = (A[i][j] - sum) / L[j][j];
      }
    }
  }
  return L;
}

function solveLower(L, b) {
  const n = L.length;
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = 0; j < i; j++) sum += L[i][j] * y[j];
    y[i] = (b[i] - sum) / L[i][i];
  }
  return y;
}

function solveUpperTranspose(L, y) {
  const n = L.length;
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let sum = 0;
    for (let j = i + 1; j < n; j++) sum += L[j][i] * x[j];
    x[i] = (y[i] - sum) / L[i][i];
  }
  return x;
}

// ===================== 3. 模型一：高斯过程回归 (GPR) 时序趋势预测 =====================
function rbfKernel(t1, t2, lengthScale, signalVar) {
  const diff = (t1 - t2) / Math.max(1.5, lengthScale);
  return signalVar * Math.exp(-0.5 * diff * diff);
}

/**
 * 拟合一维教学时序观测，输出 [0..maxDay] 后验均值、95% 置信区间及留一交叉验证 (LOOCV) 误差
 */
export function fitGaussianProcess(days, values, options = {}) {
  const lengthScale = options.lengthScale ?? 16.0;
  const noiseStd = options.noiseStd ?? 0.025;
  const signalVar = options.signalVar ?? 0.045;
  const maxDay = options.maxDay ?? 42;
  const n = days.length;

  const meanY = values.reduce((s, v) => s + v, 0) / Math.max(1, n);
  const centered = values.map(v => v - meanY);

  // 构建协方差矩阵 K = K_f + sigma_n^2 * I
  const K = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) =>
      rbfKernel(days[i], days[j], lengthScale, signalVar) + (i === j ? noiseStd * noiseStd + 1e-6 : 0),
    ),
  );
  const L = choleskyDecompose(K);
  const alpha = solveUpperTranspose(L, solveLower(L, centered));

  function predictAt(tStar) {
    const kStar = days.map(ti => rbfKernel(tStar, ti, lengthScale, signalVar));
    let mu = meanY;
    for (let i = 0; i < n; i++) mu += kStar[i] * alpha[i];
    const v = solveLower(L, kStar);
    let vNorm2 = 0;
    for (let i = 0; i < n; i++) vNorm2 += v[i] * v[i];
    const kss = rbfKernel(tStar, tStar, lengthScale, signalVar);
    const variance = Math.max(1e-6, kss - vNorm2 + noiseStd * noiseStd * 0.25);
    const std = Math.sqrt(variance);
    return {
      day: tStar,
      mean: Math.max(0.05, Math.min(0.98, mu)),
      std,
      lower95: Math.max(0.02, mu - 1.96 * std),
      upper95: Math.min(1.0, mu + 1.96 * std),
    };
  }

  const curve = [];
  for (let d = 0; d <= maxDay; d += 1) {
    curve.push(predictAt(d));
  }

  // 真实留一交叉验证 (LOOCV) RMSE & MAE
  let sqErr = 0;
  let absErr = 0;
  if (n >= 3) {
    for (let hold = 0; hold < n; hold++) {
      const trD = days.filter((_, idx) => idx !== hold);
      const trV = values.filter((_, idx) => idx !== hold);
      const mSub = trV.reduce((s, v) => s + v, 0) / trV.length;
      const cSub = trV.map(v => v - mSub);
      const Ksub = Array.from({ length: trD.length }, (_, i) =>
        Array.from({ length: trD.length }, (_, j) =>
          rbfKernel(trD[i], trD[j], lengthScale, signalVar) + (i === j ? noiseStd * noiseStd + 1e-6 : 0),
        ),
      );
      const Lsub = choleskyDecompose(Ksub);
      const aSub = solveUpperTranspose(Lsub, solveLower(Lsub, cSub));
      const ks = trD.map(ti => rbfKernel(days[hold], ti, lengthScale, signalVar));
      let pred = mSub;
      for (let i = 0; i < trD.length; i++) pred += ks[i] * aSub[i];
      const err = pred - values[hold];
      sqErr += err * err;
      absErr += Math.abs(err);
    }
  }
  const loocvRmse = n >= 3 ? Math.sqrt(sqErr / n) : 0;
  const loocvMae = n >= 3 ? absErr / n : 0;

  return { curve, predictAt, loocvRmse, loocvMae, days, values };
}

/**
 * 依据当前教学案例（含真实 4 节点 CASE-001/002/003 或当前证型轨迹）执行双通道 GPR 联合预测
 */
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
  if (pid && DEMO_OBSERVATIONS[pid]) return DEMO_OBSERVATIONS[pid];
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
  const yinGP = fitGaussianProcess(days, obs.map(o => o.yin), options);
  const yangGP = fitGaussianProcess(days, obs.map(o => o.yang), options);
  const qiGP = fitGaussianProcess(days, obs.map(o => o.qi), options);

  const day35 = {
    yin: yinGP.predictAt(35),
    yang: yangGP.predictAt(35),
    qi: qiGP.predictAt(35),
  };
  const day42 = {
    yin: yinGP.predictAt(42),
    yang: yangGP.predictAt(42),
    qi: qiGP.predictAt(42),
  };
  const bal35 = Math.round((1 - Math.abs(day35.yang.mean - day35.yin.mean)) * 100);
  const bal42 = Math.round((1 - Math.abs(day42.yang.mean - day42.yin.mean)) * 100);
  const ciHalf35 = Math.round(1.96 * Math.hypot(day35.yin.std, day35.yang.std) * 100);

  return {
    obs,
    yinGP,
    yangGP,
    qiGP,
    day35: { ...day35, balancePct: bal35, ciHalfPct: ciHalf35 },
    day42: { ...day42, balancePct: bal42 },
    rmseAvg: (yinGP.loocvRmse + yangGP.loocvRmse) / 2,
    maeAvg: (yinGP.loocvMae + yangGP.loocvMae) / 2,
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

export class TCMProbabilisticClassifier {
  constructor(seed = 20261210) {
    this.seed = seed;
    this.train(seed);
  }

  train(seed = this.seed) {
    this.seed = seed;
    const t0 = performance.now();
    const { X, y } = buildTeachingTrainingSet(seed, 30);
    const { W, b, lossHistory } = trainSoftmaxOnSplit(X, y, { epochs: 110, lr: 0.48, l2: 0.015 });
    this.W = W;
    this.b = b;
    this.lossHistory = lossHistory;
    this.sampleCount = X.length;

    // 真实 5 折交叉验证（5-Fold CV Accuracy）
    const folds = 5;
    let correct = 0;
    for (let f = 0; f < folds; f++) {
      const trX = [], trY = [], teX = [], teY = [];
      for (let i = 0; i < X.length; i++) {
        if (i % folds === f) { teX.push(X[i]); teY.push(y[i]); }
        else { trX.push(X[i]); trY.push(y[i]); }
      }
      const sub = trainSoftmaxOnSplit(trX, trY, { epochs: 80, lr: 0.48, l2: 0.015 });
      for (let i = 0; i < teX.length; i++) {
        const logits = new Float64Array(NUM_CLASSES);
        for (let c = 0; c < NUM_CLASSES; c++) {
          let z = sub.b[c];
          for (let j = 0; j < NUM_FEATURES; j++) if (teX[i][j]) z += sub.W[c][j] * teX[i][j];
          logits[c] = z;
        }
        let bestC = 0;
        for (let c = 1; c < NUM_CLASSES; c++) if (logits[c] > logits[bestC]) bestC = c;
        if (bestC === teY[i]) correct++;
      }
    }
    this.cvAccuracy = correct / X.length;
    this.trainMs = Math.max(0.5, performance.now() - t0);
    return this.getSummary();
  }

  getSummary() {
    return {
      sampleCount: this.sampleCount,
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

export const defaultClassifier = new TCMProbabilisticClassifier(20261210);
