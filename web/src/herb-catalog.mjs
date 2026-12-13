// Reference search only. Never derives prescriptions or state/efficacy values.
export const COLUMNS = ['source_row', '名称', '功效', '性', '味', '归经', 'same_name_records'];
const norm = value => String(value ?? '').normalize('NFKC').trim().toLowerCase();

export function parseCatalog(data) {
  if (data?.schema !== 'luoxiang/herbs@1' || !Array.isArray(data.columns)
      || data.columns.join('|') !== COLUMNS.join('|') || !Array.isArray(data.rows)) throw new Error('资料目录格式不匹配。');
  const ids = new Set();
  return data.rows.map(row => {
    if (!Array.isArray(row) || row.length !== COLUMNS.length || !Number.isInteger(row[0]) || row[0] < 1
        || ids.has(row[0]) || typeof row[1] !== 'string' || !row[1].trim()
        || row.slice(2, 6).some(value => value !== null && typeof value !== 'string')
        || !Number.isInteger(row[6]) || row[6] < 1) throw new Error('资料记录格式或原始行号不一致。');
    ids.add(row[0]);
    const nameNorm = norm(row[1]);
    return {
      id: row[0], name: row[1], nameNorm, effect: row[2], nature: row[3], taste: row[4], channel: row[5], sameName: row[6],
      search: norm(`${row[1]} ${row[2] ?? ''}`),
    };
  });
}

export function filterEntries(rows, { query = '', nature = '', taste = '', channel = '' } = {}) {
  const text = norm(query), n = norm(nature), t = norm(taste), c = norm(channel);
  const filtered = rows.filter(row => (!text || row.search.includes(text))
    && (!n || norm(row.nature).includes(n))
    && (!t || norm(row.taste).includes(t))
    && (!c || norm(row.channel).includes(c)));
  if (!text) return filtered;
  // Prioritize exact name match -> prefix match -> name contains -> effect contains (stable by source_row)
  const rank = row => {
    if (row.nameNorm === text) return 0;
    if (row.nameNorm.startsWith(text)) return 1;
    if (row.nameNorm.includes(text)) return 2;
    return 3;
  };
  return filtered.sort((a, b) => rank(a) - rank(b) || a.id - b.id);
}

export function pageOf(rows, requested = 1, size = 24) {
  const limit = Math.max(1, Math.min(100, Math.trunc(Number(size)) || 24));
  const pages = Math.max(1, Math.ceil(rows.length / limit));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(requested)) || 1));
  const start = (page - 1) * limit;
  return { rows: rows.slice(start, start + limit), total: rows.length, page, pages, start: rows.length ? start + 1 : 0, end: Math.min(start + limit, rows.length) };
}

export function isHerbReference(input) {
  if (typeof input === 'string') {
    const header = input.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0].split(/[,\t]/).map(s => s.trim().replace(/^"|"$/g, ''));
    return header.includes('名称') && header.includes('功效') && !header.includes('day');
  }
  if (input?.schema === 'luoxiang/herbs@1') return true;
  const rows = Array.isArray(input) ? input : input?.rows;
  const first = rows?.[0];
  return Boolean(first && typeof first === 'object' && !Array.isArray(first)
    && Object.hasOwn(first, '名称') && Object.hasOwn(first, '功效') && !Object.hasOwn(first, 'day'));
}

// 单字符倒排表只负责缩小候选集，最终仍按完整子串复核。对原行号有序的目录，
// 用四个排名桶保持稳定顺序。连续翻页只在上一次命中集上取切片。
export class HerbSearchIndex {
  constructor(rows) {
    this.rows = rows;
    this.sorted = rows.every((row,i) => !i || row.id > rows[i-1].id);
    this.postings = new Map();
    this.facets = rows.map((row,i) => {
      for (const ch of row.search) {
        let list = this.postings.get(ch);
        if (!list) this.postings.set(ch, list = []);
        if (list[list.length-1] !== i) list.push(i);
      }
      return [norm(row.nature), norm(row.taste), norm(row.channel)];
    });
    for (const [k, list] of this.postings) this.postings.set(k, Uint32Array.from(list));
  }

  page({query='',nature='',taste='',channel=''} = {}, requested = 1, size = 24) {
    const [q,n,t,c] = [query,nature,taste,channel].map(norm);
    if (!q && !n && !t && !c) return pageOf(this.rows, requested, size);
    const key = JSON.stringify([q,n,t,c]);
    if (key === this.key) return pageOf(this.hits, requested, size);

    let candidates = null;
    for (const ch of q) {
      const list = this.postings.get(ch);
      if (!list) return pageOf([],requested,size);
      if (!candidates || list.length < candidates.length) candidates = list;
    }
    const buckets = [[],[],[],[]];
    const count = candidates?.length ?? this.rows.length;
    for (let j = 0; j < count; j++) {
      const i = candidates ? candidates[j] : j;
      const row = this.rows[i], fields = this.facets[i];
      if ((q && !row.search.includes(q)) || (n && !fields[0].includes(n)) ||
          (t && !fields[1].includes(t)) || (c && !fields[2].includes(c))) continue;
      const name = row.nameNorm;
      const rank = !q || name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : 3;
      buckets[rank].push(row);
    }
    if (q && !this.sorted) for (const bucket of buckets) bucket.sort((a,b) => a.id-b.id);
    this.key = key;
    this.hits = buckets[0].concat(...buckets.slice(1));
    return pageOf(this.hits, requested, size);
  }
}
