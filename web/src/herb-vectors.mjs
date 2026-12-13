import { kMeans } from './k-means.mjs';

const NATURES = ["寒", "凉", "平", "温", "热"];
const TASTES = ["甘", "苦", "辛", "酸", "咸", "淡"];
const CHANNELS = ["心", "肝", "脾", "肺", "肾", "胃", "胆", "膀胱", "大肠", "小肠", "心包", "三焦"];
export const HERB_FEATURE_NAMES = [...NATURES, ...TASTES, ...CHANNELS]; // 23 维

const COLORS = ['#f3b850', '#4ab6f5', '#54d99f', '#b68cff', '#ff8866'];

export function encodeHerbRaw(entry) {
  const vec = new Float32Array(23);
  const nat = entry.nature || "";
  const tas = entry.taste || "";
  const ch = entry.channel || "";
  NATURES.forEach((k, i) => { if (nat.includes(k)) vec[i] = 1.35; });
  TASTES.forEach((k, i) => { if (tas.includes(k)) vec[5 + i] = 1.15; });
  CHANNELS.forEach((k, i) => { if ((k === "心" ? ch.replaceAll("心包", "") : ch).includes(k)) vec[11 + i] = 1.0; });
  return vec;
}

export class HerbVectorMLEngine {
  constructor(entries) {
    const t0 = performance.now();
    // 重名时优先选可用特征多的记录，其次按目录顺序。拒收行不计入文档频率。
    const best = new Map();
    for (const entry of entries) {
      const name = entry.name?.trim();
      if (!name) continue;
      const raw = encodeHerbRaw(entry);
      let nnz = 0;
      for (const value of raw) if (value > 0) nnz++;
      if (nnz >= 2 && nnz > (best.get(name)?.nnz ?? 0)) best.set(name, { entry, raw, nnz });
    }
    const items = Array.from(best.values()).sort((a, b) => a.entry.id - b.entry.id);
    const df = new Uint32Array(23);
    for (const { raw } of items) for (let j = 0; j < 23; j++) if (raw[j]) df[j]++;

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

    this.byName = new Map(this.items.map(item => [item.entry.name.trim(), item]));
    this.totalRawRows = entries.length;
    this.indexedCount = this.items.length;
    this.clusterAndPCA();
    this.buildMs = performance.now() - t0;
  }

  findSimilar(queryName, topK = 6) {
    const q = (queryName || "").trim();
    if (!q) return null;
    const anchor = this.byName.get(q)
      || this.items.find(it => it.entry.name.includes(q));
    if (!anchor) return null;

    const aVec = anchor.vec;
    // 只保留前 K 名。相同得分保留目录中较早的行，无需为所有候选排序。
    const limit = Math.max(0, Math.min(50, Math.trunc(topK) || 0));
    const scored = [];
    for (const it of this.items) {
      if (it === anchor) continue;
      let dot = 0;
      for (let j = 0; j < 23; j++) dot += aVec[j] * it.vec[j];
      const sim = Math.min(1, dot);
      if (sim <= 0.35 || !limit || (scored.length === limit && sim <= scored.at(-1).sim)) continue;
      let pos = scored.length;
      while (pos && scored[pos-1].sim < sim) pos--;
      scored.splice(pos, 0, { entry: it.entry, sim, vec: it.vec });
      if (scored.length > limit) scored.pop();
    }
    return {
      anchor: anchor.entry,
      anchorVec: aVec,
      neighbors: scored.map(s => {
        const shared = [];
        for (let j = 0; j < 23; j++) {
          if (aVec[j] > 0 && s.vec[j] > 0) shared.push(HERB_FEATURE_NAMES[j]);
        }
        return { entry: s.entry, sim: s.sim, shared: shared.slice(0, 5) };
      }),
    };
  }

  clusterAndPCA() {
    // 取样覆盖首尾，避免只覆盖目录开头的一段。
    const n = this.items.length, M = Math.min(420, n);
    const sample = Array.from({length: M}, (_,i) => this.items[Math.round(i * (n-1) / Math.max(1, M-1))]);
    this.pcaExplainedVar = 0;
    if (M < 2) {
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
    this.pcaExplainedVar = trace > 1e-12 ? Math.min(1, (pc1.eig + pc2.eig) / trace) : 0;
    const { centers: centroids, labels: assign } = kMeans(sample.map(it => it.vec), 5);
    const K = centroids.length;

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
        .filter(f => f.v > 0)
        .sort((a, b) => b.v - a.v)
        .slice(0, 3)
        .map(f => f.name);
      const semantic = topFeat.join(" · ");
      return {
        k,
        label: `簇 ${k + 1} · ${semantic}`,
        color: COLORS[k],
        count: members.length,
        topFeatures: topFeat,
        examples: members.slice(0, 3).map(m => m.name),
      };
    });
  }
}
