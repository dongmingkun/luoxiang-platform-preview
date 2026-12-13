// 最远点初始化。固定输入顺序时结果可复现，重复向量不会强行拆成多簇。
export function kMeans(vectors, limit) {
  if (!vectors.length) return { centers: [], labels: [], counts: [] };
  const d = vectors[0].length;
  function dist(a, b) {
    let s = 0;
    for (let j = 0; j < d; j++) s += (a[j] - b[j]) ** 2;
    return s;
  }
  let centers = [Float64Array.from(vectors[0])];
  const nearest = new Float64Array(vectors.length).fill(Infinity);
  while (centers.length < limit) {
    const last = centers.at(-1);
    let farthest = 0;
    vectors.forEach((v, i) => {
      nearest[i] = Math.min(nearest[i], dist(v, last));
      if (nearest[i] > nearest[farthest]) farthest = i;
    });
    if (nearest[farthest] <= 1e-16) break;
    centers.push(Float64Array.from(vectors[farthest]));
  }

  const labels = new Int32Array(vectors.length).fill(-1);
  let counts = [];
  for (let iter = 0; iter < 50; iter++) {
    const sums = centers.map(() => new Float64Array(d));
    counts = centers.map(() => 0);
    let moved = false;
    vectors.forEach((v,i) => {
      let k = 0, best = Infinity;
      for (let j = 0; j < centers.length; j++) {
        const distance = dist(v, centers[j]);
        if (distance < best) { best = distance; k = j; }
      }
      if (labels[i] !== k) moved = true;
      labels[i] = k;
      counts[k]++;
      for (let j = 0; j < d; j++) sums[k][j] += v[j];
    });
    if (!moved) break;
    centers = sums.map((s, k) => counts[k] ? s.map(v => v / counts[k]) : centers[k]);
  }
  const kept = counts.flatMap((count,k) => count ? [k] : []);
  return {
    centers: kept.map(k => centers[k]),
    counts: kept.map(k => counts[k]),
    labels: labels.map(k => kept.indexOf(k)),
  };
}
