import { HerbSearchIndex, parseCatalog } from './herb-catalog.mjs';
import { HerbVectorMLEngine } from './herb-vectors.mjs';

// 一份目录只读一次。主线程与 Worker 使用同一契约，不返回倒排表或向量矩阵。
export function createCatalogService() {
  let index, vectors;
  return async function call(action, args = {}) {
    if (action === 'init') {
      index = vectors = null;
      const { meta, buffer } = args;
      if (meta?.schema !== 'luoxiang/herb-quality@1' || meta.catalog?.bytes !== buffer?.byteLength) {
        throw new Error('数据版本或文件大小不匹配。');
      }
      if (!globalThis.crypto?.subtle) throw new Error('请通过本机预览或 HTTPS 核验资料。');
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
      if (hash !== meta.catalog.sha256) throw new Error('资料目录校验失败，请检查接入文件。');
      const rows = parseCatalog(JSON.parse(new TextDecoder().decode(buffer)));
      if (rows.length !== meta.row_count) throw new Error('目录记录数与接入报告不一致。');
      index = new HerbSearchIndex(rows);
      return { total: rows.length, examples: [...new Set(rows.slice(0,12).map(r => r.name))] };
    }
    if (!index) throw new Error('请先加载并核对目录。');
    if (action === 'search') return index.page(args.filters, args.page);
    if (action === 'vectors') {
      vectors ??= new HerbVectorMLEngine(index.rows);
      const { indexedCount, buildMs, pcaExplainedVar, pcaPoints, clusterSummaries } = vectors;
      return { indexedCount, buildMs, pcaExplainedVar, pcaPoints, clusterSummaries };
    }
    if (action === 'similar' && vectors) {
      const res = vectors.findSimilar(args.query, 6);
      return res ? { anchor: res.anchor, neighbors: res.neighbors } : null;
    }
    throw new Error('当前操作不可用。');
  };
}
