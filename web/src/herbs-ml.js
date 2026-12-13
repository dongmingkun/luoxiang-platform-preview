// 向量计算与检索共用同一目录实例。界面仅收到图表摘要和近邻。
export function mountHerbAnalysis(call, fallback) {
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

  const events = new AbortController();
  const { signal } = events;
  let engine, token = 0, highlight = '';
  let query = document.getElementById('herb-query').value.trim() || fallback;
  input.value = query || '';
  input.placeholder = '填写目录中的名称';
  sec.hidden = false;
  input.disabled = btn.disabled = true;
  statusPill.textContent = '正在计算特征向量…';

  function drawPCA(highlightName = "") {
    if (!engine?.pcaPoints?.length) return;
    const rect = pcaCanvas.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width || 420));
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
    ctx.beginPath(); ctx.moveTo(pad, toY(0)); ctx.lineTo(w - pad, toY(0)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(toX(0), pad); ctx.lineTo(toX(0), h - pad); ctx.stroke();

    const colors = engine.clusterSummaries.map(c => c.color);
    for (const p of pts) {
      const px = toX(p.x), py = toY(p.y);
      const isHit = highlightName && p.name === highlightName;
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
    ctx.fillText("第一主成分 PC1 →", w - 132, h - 8);
    ctx.fillText("↑ 第二主成分 PC2", 10, 15);
  }

  function add(container, tag, text, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    container.append(node);
    return node;
  }

  async function select(value) {
    query = value?.trim() || '';
    input.value = query;
    if (!engine || signal.aborted) return;
    const current = ++token;
    try {
      const res = await call('similar', {query});
      if (current !== token || signal.aborted) return;
      simList.replaceChildren();
      highlight = res?.anchor.name || '';
      drawPCA(highlight);
      if (!res) {
        anchorTitle.textContent = '没有可用向量';
        add(simList, 'li', '请填写目录中至少含两个可编码特征的名称。', 'herb-sim-item');
        return;
      }
      anchorTitle.textContent = `基准为 ${res.anchor.name}（#${res.anchor.id}）`;
      if (!res.neighbors.length) add(simList, 'li', '无超过相似度阈值的条目。', 'herb-sim-item');
      for (const {entry,sim,shared} of res.neighbors) {
        const item = add(simList, 'li', undefined, 'herb-sim-item');
        const top = add(item, 'div', undefined, 'herb-sim-top');
        const name = add(top, 'strong', entry.name);
        add(name, 'small', ' #' + entry.id);
        add(top, 'span', '余弦相似度 ' + (sim*100).toFixed(1) + '%', 'herb-sim-score');
        const tags = add(item, 'div', undefined, 'herb-sim-tags');
        for (const label of shared) add(tags, 'span', '共有 · ' + label);
        add(tags, 'span', `性 ${entry.nature || '—'} · 味 ${entry.taste || '—'}`);
      }
    } catch (err) {
      if (!signal.aborted && current === token) anchorTitle.textContent = err.message;
    }
  }

  btn.addEventListener('click', () => select(input.value), {signal});
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); select(input.value); }
  }, {signal});
  window.addEventListener('resize', () => drawPCA(highlight), {signal});

  async function prepare() {
    try {
      // 先让首屏目录绘制，再启动向量计算，在兼容模式下也能尽早呈现检索结果。
      if (signal.aborted) return;
      engine = await call('vectors');
      if (signal.aborted) return;
      input.disabled = btn.disabled = false;
      statusPill.textContent = `向量 ${engine.indexedCount.toLocaleString('zh-CN')} 条 · 23 维 · ${engine.buildMs.toFixed(0)} ms`;
      pcaMeta.textContent = engine.pcaPoints.length
        ? `抽样 ${engine.pcaPoints.length} 条 · 前两主成分解释 ${(engine.pcaExplainedVar*100).toFixed(1)}% 方差`
        : '可编码记录不足两条';
      pcaCanvas.hidden = !engine.pcaPoints.length;
      clusterLegend.replaceChildren();
      for (const c of engine.clusterSummaries) {
        const item = add(clusterLegend, 'div', undefined, 'herb-cluster-chip');
        add(item, 'i').style.background = c.color;
        const desc = add(item, 'div');
        add(desc, 'b', `${c.label}（${c.count}）`);
        add(desc, 'span', '示例 · ' + c.examples.slice(0,2).join('、'));
      }
      await select(query);
      if (!signal.aborted && location.hash === '#herb-ml-section') sec.scrollIntoView({block:'start'});
    } catch (error) {
      if (!signal.aborted) statusPill.textContent = '向量分析不可用。' + error.message;
    }
  }
  requestAnimationFrame(() => setTimeout(prepare,0));
  return { select, destroy: () => events.abort() };
}
