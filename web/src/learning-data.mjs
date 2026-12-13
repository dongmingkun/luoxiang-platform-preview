// 两个教师面板共用同一份 CSV 契约。只提取分析所需字段，不保留开放回答。
function csv(text) {
  const source = String(text).replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], field = '', quoted = false, closed = false;
  for (let i = 0; i <= source.length; i++) {
    const c = source[i] ?? '\n';
    if (quoted) {
      if (c !== '"') field += c;
      else if (source[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === ',' || c === '\r' || c === '\n') {
      row.push(field.trim());
      field = '';
      closed = false;
      if (c !== ',') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        if (c === '\r' && source[i + 1] === '\n') i++;
      }
    } else if (c === '"' && !field.trim() && !closed) {
      quoted = true;
    } else if (c === '"' || (closed && !/\s/.test(c))) {
      throw new Error('CSV 引号位置有误，请重新导出。');
    } else field += c;
  }
  if (quoted) throw new Error('CSV 引号未闭合。');
  const head = rows.shift()?.map(h => h.toLowerCase());
  if (!head || head.includes('') || new Set(head).size !== head.length) {
    throw new Error('CSV 列名缺失或重复。');
  }
  return { head, rows };
}

function number(raw) {
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function column(head, aliases, required = false) {
  const found = aliases.map(a => head.indexOf(a)).filter(i => i >= 0);
  if (found.length > 1) throw new Error('存在多个含义相同的列，请只保留一列。');
  if (required && !found.length) throw new Error('缺少必要列 ' + aliases[0] + '。');
  return found[0] ?? -1;
}

function scores(head) {
  const pre = head.indexOf('knowledge_pre');
  const post = head.indexOf('knowledge_post');
  if (pre >= 0 || post >= 0) {
    if (pre < 0 || post < 0) throw new Error('缺少十题知识测验的前测或后测列。');
    return row => [pre, post].map(i => {
      const n = number(row[i]);
      return Number.isInteger(n) && n >= 0 && n <= 10 ? n * 10 : null;
    });
  }
  const a = column(head, ['pre_score','pre_total','pre_pct','pre_correct','pre','前测得分']);
  const b = column(head, ['post_score','post_total','post_pct','post_correct','post','后测得分']);
  if (a >= 0 || b >= 0) {
    if (a < 0 || b < 0) throw new Error('需要同时提供前测、后测百分制得分列。');
    return row => [a,b].map(i => number(row[i]));
  }
  const questions = prefix => head.reduce((map, h, i) => {
    const match = /^(pre|post)_q(\d+)(?:_correct)?$/.exec(h);
    if (match?.[1] === prefix) {
      if (map.has(match[2])) throw new Error('存在重复题号列。');
      map.set(match[2], i);
    }
    return map;
  }, new Map());
  const before = questions('pre'), after = questions('post');
  if (!before.size || before.size !== after.size || [...before.keys()].some(id => !after.has(id))) {
    throw new Error('未识别配对的前后测得分列或逐题正误列。');
  }
  return row => [before, after].map(items => {
    let sum = 0;
    for (const i of items.values()) {
      if (!['0','1'].includes(row[i])) return null;
      sum += Number(row[i]);
    }
    return sum / items.size * 100;
  });
}

function arm(value) {
  if (/^(1|e|exp|experimental|3d|三维|三维实验组|实验组?)$/i.test(value)) return 'E';
  if (/^(0|c|ctrl|control|2d|对照组?|传统|传统二维对照组)$/i.test(value)) return 'C';
  return null;
}

export function readCohort(texts) {
  const rows = [], seen = new Map();
  const reasons = { quality: 0, identifier: 0, score: 0, group: 0, duplicate: 0, width: 0 };
  for (const text of texts) {
    const { head, rows: data } = csv(text);
    const grade = scores(head);
    const g = column(head, ['group', 'arm', '组别'], true);
    const key = column(head, ['participant_id', 'id', 'student_id', '匿名编号']);
    const sec = column(head, ['spatialsec', 'spatial_sec']);
    const views = column(head, ['viewswitches', 'view_switches']);
    const flags = ['consent','attention_check','task_completed'].map(f => head.indexOf(f)).filter(i => i >= 0);
    for (const row of data) {
      if (row.length !== head.length) { reasons.width++; continue; }
      if (flags.some(i => row[i] !== '1')) { reasons.quality++; continue; }
      const id = key < 0 ? null : row[key];
      if (key >= 0 && !/^[\p{L}\p{N}_.-]{1,64}$/u.test(id)) { reasons.identifier++; continue; }
      const group = arm(row[g]);
      if (!group) { reasons.group++; continue; }
      const [pre,post] = grade(row);
      if (![pre,post].every(n => Number.isFinite(n) && n >= 0 && n <= 100)) { reasons.score++; continue; }
      const seconds = number(row[sec]), switches = number(row[views]);
      const item = { id, group, pre, post,
        spatialSec: seconds !== null && seconds >= 0 && seconds <= Number.MAX_SAFE_INTEGER ? seconds : null,
        viewSwitches: Number.isSafeInteger(switches) && switches >= 0 ? switches : null };
      if (id !== null) {
        const previous = seen.get(id);
        if (previous) {
          if (Object.keys(item).some(k => previous[k] !== item[k])) throw new Error('同一匿名编号存在冲突记录，请核对后重新导入。');
          reasons.duplicate++;
          continue;
        }
        seen.set(id, item);
      }
      rows.push(item);
    }
  }
  return { rows, reasons, rejected: Object.values(reasons).reduce((a,b) => a+b, 0) };
}

export function importSummary({ rows, reasons: r, rejected }) {
  const counts = [r.quality && '同意或质量检查 ' + r.quality, r.duplicate && '重复 ' + r.duplicate,
    r.identifier && '编号 ' + r.identifier, r.group && '组别 ' + r.group, r.score && '成绩 ' + r.score,
    r.width && '列数 ' + r.width].filter(Boolean).join('、');
  const warning = rows.some(r => !r.id) ? ' 部分行无编号，无法去重。' : '';
  return '纳入 ' + rows.length + ' 条，排除 ' + rejected + ' 条' + (counts ? '（' + counts + '）' : '') + '。' + warning;
}

export function expertMap(text) {
  const { head, rows } = csv(text);
  const [id, ...xyz] = ['code','x_cm','y_cm','z_cm'].map(h => column(head, [h], true));
  const points = new Map();
  for (const row of rows) {
    if (row.length !== head.length) continue;
    const code = row[id].toUpperCase(), p = xyz.map(i => number(row[i]));
    if (!code || !p.every(Number.isFinite)) continue;
    if (points.has(code)) throw new Error('同一份文件出现重复穴位编码。');
    points.set(code, p);
  }
  return points;
}

// 双向随机效应、绝对一致性、单次测量。输入为目标 × 评定者的完整矩阵。
export function icc21(matrix) {
  const n = matrix.length, k = matrix[0]?.length ?? 0;
  if (n < 2 || k < 2 || matrix.some(r => r.length !== k || !r.every(Number.isFinite))) return null;
  const mean = arr => arr.reduce((a,b) => a+b,0) / arr.length;
  const targets = matrix.map(mean), grand = mean(targets);
  const raters = Array.from({length:k}, (_,j) => mean(matrix.map(r => r[j])));
  const msR = k * targets.reduce((s,m) => s + (m-grand)**2, 0) / (n-1);
  const msC = n * raters.reduce((s,m) => s + (m-grand)**2, 0) / (k-1);
  let err = 0;
  for (let i=0; i<n; i++) for (let j=0; j<k; j++) {
    err += (matrix[i][j] - targets[i] - raters[j] + grand)**2;
  }
  const msE = err / ((n-1)*(k-1));
  const denom = msR + (k-1)*msE + k*(msC-msE)/n;
  return denom > 0 && Number.isFinite(denom) ? (msR-msE)/denom : null;
}
