import { PATTERNS, FORMULAS, SYMPTOMS } from './knowledge.js?v=20261107defense';
import { SAMPLE_CASES } from './agent.js?v=20261108teacher';

const $ = id => document.getElementById(id);
const STORAGE_KEY = 'luoxiang.teacher.demo.v1';
const RECORD_NOTICE = '本机演示记录，不是研究数据、不含个人信息';
const cases = new Map(SAMPLE_CASES.map(sample => [sample.id, sample]));
let activePattern = 'all';

function cell(row, label, value, heading = false) {
  const el = document.createElement(heading ? 'th' : 'td');
  if (heading) el.scope = 'row';
  el.dataset.label = label;
  if (value !== undefined) el.textContent = value;
  row.appendChild(el);
  return el;
}

function renderFormulaRows() {
  const tbody = $('knowledge-table').tBodies[0];
  tbody.replaceChildren();
  for (const formula of Object.values(FORMULAS)) {
    if (activePattern !== 'all' && formula.pattern !== activePattern) continue;
    const row = document.createElement('tr');
    cell(row, '方名', formula.name, true);
    const herbsCell = cell(row, '组成药味', '');
    const wrap = document.createElement('div');
    wrap.className = 'herb-pill-list';
    for (const herb of formula.herbs) {
      const a = document.createElement('a');
      a.className = 'herb-pill-link';
      a.href = `herbs.html?q=${encodeURIComponent(herb)}`;
      a.textContent = herb;
      a.title = `在药材资料库中查阅「${herb}」原文`;
      wrap.appendChild(a);
    }
    herbsCell.appendChild(wrap);
    cell(row, '功效方向', formula.actions);
    cell(row, '对应证型', PATTERNS[formula.pattern].name);
    cell(row, '来源', '教材整理/待核');
    tbody.appendChild(row);
  }
}

function buildContent() {
  for (const [count, label, model] of [
    [Object.keys(PATTERNS).length, '类教学证型', false],
    [Object.keys(FORMULAS).length, '个经典方示例', false],
    [SYMPTOMS.length, '个症状标签', false],
    [14, '个器官 · 整合口径', true],
    [26, '条经络投影 · 整合口径', true],
  ]) {
    const card = document.createElement('div');
    card.className = `fact-card${model ? ' model-fact' : ''}`;
    const title = document.createElement('dt');
    title.textContent = label;
    const number = document.createElement('dd');
    number.className = 'fact-number';
    number.textContent = count;
    card.append(title, number);
    $('fact-cards').appendChild(card);
  }

  for (const sample of SAMPLE_CASES) {
    const pattern = PATTERNS[sample.pattern];
    const row = document.createElement('tr');
    cell(row, '案例名', sample.name, true);
    cell(row, '对应证型', pattern.name);
    cell(row, '经典方示例', FORMULAS[pattern.formula].name);
    const action = cell(row, '操作', '');
    const link = document.createElement('a');
    link.className = 'btn ghost';
    link.href = `index.html?demo=1&case=${encodeURIComponent(sample.id)}`;
    link.textContent = '打开案例 →';
    link.setAttribute('aria-label', `打开${sample.name}`);
    link.addEventListener('click', () => recordOpen(sample));
    link.addEventListener('auxclick', event => { if (event.button === 1) recordOpen(sample); });
    action.appendChild(link);
    $('case-table').tBodies[0].appendChild(row);
  }

  const filterBar = $('pattern-filters');
  if (filterBar) {
    const options = [['all', `全部证型 (${Object.keys(FORMULAS).length})`], ...Object.values(PATTERNS).map(p => [p.id, p.name.split(' / ')[0]])];
    for (const [id, label] of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pattern-filter-btn${id === activePattern ? ' is-on' : ''}`;
      btn.textContent = label;
      btn.addEventListener('click', () => {
        activePattern = id;
        filterBar.querySelectorAll('button').forEach(b => b.classList.toggle('is-on', b === btn));
        renderFormulaRows();
      });
      filterBar.appendChild(btn);
    }
  }
  renderFormulaRows();
}

function readRecords() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(data)) throw new Error('Invalid records');
    const records = data.filter(item => item && cases.has(item.caseId)
      && typeof item.time === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(item.time)
      && Number.isFinite(Date.parse(item.time)))
      .map(({ time, caseId }) => ({ time, caseId }));
    $('storage-status').textContent = records.length === data.length
      ? '记录仅保存在此浏览器与站点，不上传。'
      : '已忽略无法识别的记录；仅展示有效标准案例记录。';
    return records;
  } catch (error) {
    $('storage-status').textContent = error instanceof SyntaxError || error.message === 'Invalid records'
      ? '本机记录已损坏，无法读取；当前不展示旧记录。重新打开案例后将开始新记录。'
      : '本机存储不可用，打开操作无法持久保存；仍可进入标准案例。';
    return [];
  }
}

function publicRecord(record) {
  const sample = cases.get(record.caseId);
  const pattern = PATTERNS[sample.pattern];
  return { time: record.time, case: sample.name, pattern: pattern.name, formula: FORMULAS[pattern.formula].name };
}

function renderRecords(records) {
  const body = $('records-table').tBodies[0];
  body.replaceChildren();
  $('record-count').textContent = `本机已记录 ${records.length} 次打开`;
  $('records-empty').hidden = records.length > 0;
  $('records-table').hidden = records.length === 0;
  $('export-json').disabled = records.length === 0;
  $('export-csv').disabled = records.length === 0;
  const clearBtn = $('clear-records');
  if (clearBtn) clearBtn.disabled = records.length === 0;

  for (const record of [...records].sort((a, b) => b.time.localeCompare(a.time))) {
    const data = publicRecord(record);
    const row = document.createElement('tr');
    const timeCell = cell(row, '时间', '');
    const time = document.createElement('time');
    time.dateTime = data.time;
    time.textContent = new Date(data.time).toLocaleString('zh-CN', { hour12: false });
    timeCell.appendChild(time);
    cell(row, '案例', data.case);
    cell(row, '证型', data.pattern);
    cell(row, '方剂', data.formula);
    body.appendChild(row);
  }
}

function recordOpen(sample) {
  const records = readRecords();
  const next = [...records, { time: new Date().toISOString(), caseId: sample.id }];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    renderRecords(next);
  } catch {
    $('storage-status').textContent = '本次打开未保存：本机存储不可用或空间不足。仍可进入标准案例。';
    renderRecords(records);
  }
}

function exportRecords(format) {
  const records = readRecords();
  renderRecords(records);
  if (!records.length) return;
  const rows = records.map(publicRecord);
  const csvCell = value => `"${String(value).replace(/"/g, '""')}"`;
  const text = format === 'json'
    ? JSON.stringify({ notice: RECORD_NOTICE, records: rows }, null, 2) + '\n'
    : '\uFEFF' + [['时间', '案例', '证型', '方剂'], ...rows.map(row => [row.time, row.case, row.pattern, row.formula])]
      .map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  const blob = new Blob([text], { type: format === 'json' ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `络象经纬-本机演示记录-${new Date().toISOString().slice(0, 10)}.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

buildContent();
renderRecords(readRecords());
$('export-json').addEventListener('click', () => exportRecords('json'));
$('export-csv').addEventListener('click', () => exportRecords('csv'));
$('clear-records')?.addEventListener('click', () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
    renderRecords([]);
    $('storage-status').textContent = '已清空本机演示记录。';
  } catch {
    $('storage-status').textContent = '本机存储不可用，无法清空。';
  }
});
window.addEventListener('storage', event => {
  if (event.key === STORAGE_KEY || event.key === null) renderRecords(readRecords());
});
window.addEventListener('pageshow', () => renderRecords(readRecords()));

// ============================================================================
// 零上传循证教研闭环：08 研究模式 101 列 CSV 解析 + 分组前后测 SVG 柱状图与 Cohen's d
// ============================================================================
(function initEvidenceBoard() {
  const chartWrap = $('evidence-chart-wrap');
  const csvInput = $('evidence-csv-files');
  const demoBtn = $('evidence-preview-demo');
  const resetBtn = $('evidence-reset');
  const badge = $('evidence-badge');
  const banner = $('evidence-banner');
  if (!chartWrap) return;

  const mean = arr => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
  const sd = arr => {
    if (arr.length < 2) return 0;
    const m = mean(arr);
    return Math.sqrt(arr.reduce((a, b) => a + (b - m) ** 2, 0) / (arr.length - 1));
  };
  function logGamma(z) {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953];
    let x = z;
    let y = z;
    let tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for (let j = 0; j < c.length; j += 1) { y += 1; ser += c[j] / y; }
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  }
  function betacf(a, b, x) {
    const fpmin = 1e-30;
    let qab = a + b, qap = a + 1, qam = a - 1;
    let c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < fpmin) d = fpmin;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= 120; m += 1) {
      const m2 = 2 * m;
      let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < fpmin) d = fpmin;
      c = 1 + aa / c; if (Math.abs(c) < fpmin) c = fpmin;
      d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < fpmin) d = fpmin;
      c = 1 + aa / c; if (Math.abs(c) < fpmin) c = fpmin;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < 1e-8) break;
    }
    return h;
  }
  function betai(a, b, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    if (x < (a + 1) / (a + b + 2)) return bt * betacf(a, b, x) / a;
    return 1 - bt * betacf(b, a, 1 - x) / b;
  }
  function welchTest(a, b) {
    if (a.length < 2 || b.length < 2) return null;
    const m1 = mean(a), m2 = mean(b);
    const v1 = sd(a) ** 2, v2 = sd(b) ** 2;
    const se2 = v1 / a.length + v2 / b.length;
    if (se2 <= 0) return null;
    const t = (m1 - m2) / Math.sqrt(se2);
    const df = (se2 ** 2) / (((v1 / a.length) ** 2) / (a.length - 1) + ((v2 / b.length) ** 2) / (b.length - 1));
    const p = betai(df / 2, 0.5, df / (df + t * t));
    return { t, df, p };
  }
  function downloadTextCsv(filename, text) {
    const blob = new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function parseCsvRow(line) {
    const out = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (inQ) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i += 1; }
        else if (ch === '"') inQ = false;
        else cur += ch;
      } else if (ch === '"') inQ = true;
      else if (ch === ',') { out.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    out.push(cur.trim());
    return out;
  }

  function parseEvidenceCsv(text) {
    const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) return [];
    const headers = parseCsvRow(lines[0]).map(h => h.toLowerCase());
    const idxGroup = headers.findIndex(h => h === 'group' || h === 'arm' || h === '组别');
    const idxPre = headers.findIndex(h => ['pre_score', 'pre_total', 'pre_pct', 'pre_correct', '前测得分'].includes(h));
    const idxPost = headers.findIndex(h => ['post_score', 'post_total', 'post_pct', 'post_correct', '后测得分'].includes(h));
    const preCols = headers.map((h, i) => (/^pre_q\d+(_correct)?$/.test(h) ? i : -1)).filter(i => i >= 0);
    const postCols = headers.map((h, i) => (/^post_q\d+(_correct)?$/.test(h) ? i : -1)).filter(i => i >= 0);

    const rows = [];
    for (let i = 1; i < lines.length; i += 1) {
      const cols = parseCsvRow(lines[i]);
      const gRaw = (idxGroup >= 0 ? cols[idxGroup] : '').toLowerCase();
      const group = /^(e|exp|experimental|3d|三维|实验)/.test(gRaw)
        ? 'exp'
        : /^(c|ctrl|control|2d|对照|传统)/.test(gRaw)
          ? 'ctrl'
          : null;
      if (!group) continue;
      let pre = idxPre >= 0 ? Number(cols[idxPre]) : NaN;
      let post = idxPost >= 0 ? Number(cols[idxPost]) : NaN;
      if (!Number.isFinite(pre) && preCols.length) {
        const vals = preCols.map(c => Number(cols[c])).filter(Number.isFinite);
        if (vals.length) pre = (vals.reduce((a, b) => a + b, 0) / vals.length) * 100;
      }
      if (!Number.isFinite(post) && postCols.length) {
        const vals = postCols.map(c => Number(cols[c])).filter(Number.isFinite);
        if (vals.length) post = (vals.reduce((a, b) => a + b, 0) / vals.length) * 100;
      }
      if (Number.isFinite(pre) && Number.isFinite(post)) rows.push({ group, pre, post });
    }
    return rows;
  }

  function renderEvidence(rows, mode = 'empty') {
    const exp = rows.filter(r => r.group === 'exp');
    const ctrl = rows.filter(r => r.group === 'ctrl');
    const expPre = mean(exp.map(r => r.pre));
    const expPost = mean(exp.map(r => r.post));
    const ctrlPre = mean(ctrl.map(r => r.pre));
    const ctrlPost = mean(ctrl.map(r => r.post));
    const expGains = exp.map(r => r.post - r.pre);
    const ctrlGains = ctrl.map(r => r.post - r.pre);
    const expGain = mean(expGains);
    const ctrlGain = mean(ctrlGains);
    const gainDiff = expGain - ctrlGain;

    let cohenD = null;
    let welch = null;
    if (expGains.length >= 2 && ctrlGains.length >= 2) {
      const s1 = sd(expGains);
      const s2 = sd(ctrlGains);
      const pooled = Math.sqrt((((expGains.length - 1) * s1 * s1) + ((ctrlGains.length - 1) * s2 * s2)) / (expGains.length + ctrlGains.length - 2));
      if (pooled > 0) cohenD = gainDiff / pooled;
      welch = welchTest(expGains, ctrlGains);
    }

    const isDemo = mode === 'demo';
    const hasData = exp.length > 0 || ctrl.length > 0;
    if (resetBtn) resetBtn.disabled = !hasData;

    if (!hasData) {
      if (badge) badge.textContent = '待采集真实对照 CSV';
      if (banner) {
        banner.className = 'evidence-banner';
        banner.textContent = '当前处于待采集状态：尚未导入真实班级对照实验数据。请完成 08 教研模式匿名施测后导入 CSV，或点击「预览图表格式」查验统计图引擎。';
      }
      $('ev-exp-n').textContent = 'n = 0（待采集）';
      $('ev-exp-detail').textContent = '前测 — → 后测 —';
      $('ev-ctrl-n').textContent = 'n = 0（待采集）';
      $('ev-ctrl-detail').textContent = '前测 — → 后测 —';
      $('ev-gain-diff').textContent = '—';
      if ($('ev-p-detail')) $('ev-p-detail').textContent = 't = — · 双尾 p = —（待实测）';
      $('ev-cohen-d').textContent = '—';
    } else {
      if (badge) badge.textContent = isDemo ? '格式预览样例 · 非实测数据' : `已汇总真实样本 n = ${exp.length + ctrl.length}`;
      if (banner) {
        banner.className = isDemo ? 'evidence-banner is-demo' : 'evidence-banner is-live';
        banner.textContent = isDemo
          ? '【格式预览样例 · 非实测数据】以下图形仅用于向评委演示本地分组统计与 SVG 绘图引擎格式，不代表已完成的对照实验结论；导入真实 CSV 后自动替换为实测结果。'
          : `已纯本地解析 ${exp.length + ctrl.length} 条匿名研究记录（三维实验组 n=${exp.length}，传统二维对照组 n=${ctrl.length}），全过程零数据上传。`;
      }
      $('ev-exp-n').textContent = `n = ${exp.length}${isDemo ? '（样例）' : ''}`;
      $('ev-exp-detail').textContent = exp.length ? `前测 ${expPre.toFixed(1)} → 后测 ${expPost.toFixed(1)}（+${expGain.toFixed(1)}）` : '暂无实验组记录';
      $('ev-ctrl-n').textContent = `n = ${ctrl.length}${isDemo ? '（样例）' : ''}`;
      $('ev-ctrl-detail').textContent = ctrl.length ? `前测 ${ctrlPre.toFixed(1)} → 后测 ${ctrlPost.toFixed(1)}（+${ctrlGain.toFixed(1)}）` : '暂无对照组记录';
      $('ev-gain-diff').textContent = exp.length && ctrl.length ? `${gainDiff >= 0 ? '+' : ''}${gainDiff.toFixed(1)} 分` : '—';
      if ($('ev-p-detail')) {
        if (welch) {
          const pTxt = welch.p < 0.001 ? '< 0.001' : welch.p.toFixed(4);
          $('ev-p-detail').textContent = `Welch t = ${welch.t.toFixed(2)} · p = ${pTxt}${isDemo ? '（样例）' : ''}`;
        } else {
          $('ev-p-detail').textContent = '需每组 ≥ 2 人计算 t 与 p 值';
        }
      }
      $('ev-cohen-d').textContent = cohenD !== null ? `d = ${cohenD.toFixed(2)}${isDemo ? '（样例）' : ''}` : '需每组 ≥ 2 人';
    }

    const maxScore = Math.max(100, expPre, expPost, ctrlPre, ctrlPost);
    const barH = v => (hasData ? Math.max(4, Math.round((v / maxScore) * 140)) : 0);
    const yPos = v => 180 - barH(v);

    chartWrap.innerHTML = `
      <svg viewBox="0 0 540 232" class="evidence-svg" role="img" aria-label="三维实验组与传统二维对照组前后测得分对比柱状图">
        <rect x="0" y="0" width="540" height="232" rx="10" fill="#fbf8f0" stroke="rgba(186,148,80,0.34)" />
        ${[0, 25, 50, 75, 100].map(tick => {
          const y = 180 - Math.round((tick / 100) * 140);
          return `<line x1="54" y1="${y}" x2="508" y2="${y}" stroke="rgba(22,64,54,0.10)" stroke-dasharray="3 4" />
                  <text x="44" y="${y + 4}" text-anchor="end" font-size="10.5" fill="#5e6b65">${tick}</text>`;
        }).join('')}
        <line x1="54" y1="180" x2="508" y2="180" stroke="#18473c" stroke-width="1.2" />
        ${hasData ? `
          <g>
            <rect x="108" y="${yPos(expPre)}" width="46" height="${barH(expPre)}" rx="4" fill="#89b5a6" />
            <text x="131" y="${yPos(expPre) - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="#2c5347">${expPre.toFixed(1)}</text>
            <rect x="164" y="${yPos(expPost)}" width="46" height="${barH(expPost)}" rx="4" fill="#17614f" />
            <text x="187" y="${yPos(expPost) - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="#114639">${expPost.toFixed(1)}</text>
            <text x="159" y="200" text-anchor="middle" font-size="12" font-weight="700" fill="#163b32">三维实验组 (E)</text>
          </g>
          <g>
            <rect x="316" y="${yPos(ctrlPre)}" width="46" height="${barH(ctrlPre)}" rx="4" fill="#cfc3ab" />
            <text x="339" y="${yPos(ctrlPre) - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="#6b5c43">${ctrlPre.toFixed(1)}</text>
            <rect x="372" y="${yPos(ctrlPost)}" width="46" height="${barH(ctrlPost)}" rx="4" fill="#b38338" />
            <text x="395" y="${yPos(ctrlPost) - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="#7d5619">${ctrlPost.toFixed(1)}</text>
            <text x="367" y="200" text-anchor="middle" font-size="12" font-weight="700" fill="#4f4331">传统二维对照组 (C)</text>
          </g>
          ${isDemo ? `<text x="270" y="26" text-anchor="middle" font-size="11.5" font-weight="700" fill="#a82c24">格式预览样例（非实测统计）· 仅演示图表与 Cohen's d 计算引擎</text>` : ''}
        ` : `
          <text x="281" y="106" text-anchor="middle" font-size="13.5" font-weight="700" fill="#264b41">待导入 08 教研模式匿名对照 CSV</text>
          <text x="281" y="128" text-anchor="middle" font-size="11.5" fill="#68746e">导入后自动绘制「实验组 vs 对照组」前后测对比柱状图并计算 Cohen's d</text>
        `}
        <g transform="translate(152,212)">
          <rect x="0" y="0" width="10" height="10" rx="2" fill="#89b5a6" /><text x="15" y="9" font-size="10.5" fill="#45544e">实验前测</text>
          <rect x="78" y="0" width="10" height="10" rx="2" fill="#17614f" /><text x="93" y="9" font-size="10.5" fill="#45544e">实验后测</text>
          <rect x="156" y="0" width="10" height="10" rx="2" fill="#cfc3ab" /><text x="171" y="9" font-size="10.5" fill="#45544e">对照前测</text>
          <rect x="234" y="0" width="10" height="10" rx="2" fill="#b38338" /><text x="249" y="9" font-size="10.5" fill="#45544e">对照后测</text>
        </g>
      </svg>`;
  }

  // 仅用于展示图表结构的模拟样例（界面明确标注“非实测数据”）
  const FORMAT_PREVIEW_SAMPLE = [
    { group: 'exp', pre: 48, post: 82 }, { group: 'exp', pre: 61, post: 88 }, { group: 'exp', pre: 52, post: 74 },
    { group: 'exp', pre: 65, post: 91 }, { group: 'exp', pre: 55, post: 79 }, { group: 'exp', pre: 49, post: 85 },
    { group: 'ctrl', pre: 50, post: 64 }, { group: 'ctrl', pre: 62, post: 71 }, { group: 'ctrl', pre: 54, post: 60 },
    { group: 'ctrl', pre: 64, post: 78 }, { group: 'ctrl', pre: 53, post: 69 }, { group: 'ctrl', pre: 47, post: 62 },
  ];

  renderEvidence([], 'empty');

  demoBtn?.addEventListener('click', () => renderEvidence(FORMAT_PREVIEW_SAMPLE, 'demo'));
  resetBtn?.addEventListener('click', () => renderEvidence([], 'empty'));
  $('evidence-download-tpl')?.addEventListener('click', () => {
    const csv = [
      'participant_id,group,pre_score,post_score,note',
      'E-001,experimental,,,请填写三维实验组实测前测与后测百分制得分',
      'C-001,control,,,请填写传统二维对照组实测前测与后测百分制得分',
    ].join('\r\n') + '\r\n';
    downloadTextCsv('络象经纬_08对照实验汇总模板.csv', csv);
  });
  csvInput?.addEventListener('change', async e => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;
    const allRows = [];
    for (const file of files) {
      allRows.push(...parseEvidenceCsv(await file.text()));
    }
    if (!allRows.length) {
      if (banner) {
        banner.className = 'evidence-banner is-demo';
        banner.textContent = '未在所选 CSV 中识别到有效组别与前后测得分列（支持 08 研究模式导出的 group / pre_score / post_score 或 pre_q* / post_q* 列）。';
      }
      return;
    }
    renderEvidence(allRows, 'live');
  });

  // 专家代表穴标定一致率 ICC(2,1) 计算器（二维随机绝对一致性，沿三维坐标向量合成）
  function computeIcc21(matrix) {
    // matrix: n targets x k raters
    const n = matrix.length;
    const k = matrix[0]?.length || 0;
    if (n < 2 || k < 2) return null;
    const grand = mean(matrix.flat());
    const rowMeans = matrix.map(r => mean(r));
    const colMeans = Array.from({ length: k }, (_, j) => mean(matrix.map(r => r[j])));
    const ssR = k * rowMeans.reduce((acc, rm) => acc + (rm - grand) ** 2, 0);
    const ssC = n * colMeans.reduce((acc, cm) => acc + (cm - grand) ** 2, 0);
    let ssT = 0;
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < k; j += 1) ssT += (matrix[i][j] - grand) ** 2;
    }
    const ssE = Math.max(0, ssT - ssR - ssC);
    const msR = ssR / (n - 1);
    const msC = ssC / (k - 1);
    const msE = ssE / ((n - 1) * (k - 1));
    const denom = msR + (k - 1) * msE + (k * (msC - msE)) / n;
    return denom > 0 ? (msR - msE) / denom : 0;
  }

  function parseExpertCoordCsv(text) {
    const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) return new Map();
    const h = parseCsvRow(lines[0]).map(x => x.toLowerCase());
    const ic = h.indexOf('code'), ix = h.indexOf('x_cm'), iy = h.indexOf('y_cm'), iz = h.indexOf('z_cm');
    if (ic < 0 || ix < 0 || iy < 0 || iz < 0) return new Map();
    const map = new Map();
    for (let i = 1; i < lines.length; i += 1) {
      const c = parseCsvRow(lines[i]);
      const code = (c[ic] || '').toUpperCase();
      const x = Number(c[ix]), y = Number(c[iy]), z = Number(c[iz]);
      if (code && Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) map.set(code, [x, y, z]);
    }
    return map;
  }

  function evaluateExpertMaps(maps, isDemo = false) {
    const out = $('icc-result');
    const iccBadge = $('icc-badge');
    if (!out || maps.length < 2) return;
    const commonCodes = [...maps[0].keys()].filter(code => maps.every(m => m.has(code)));
    if (commonCodes.length < 2) {
      out.textContent = '各专家文件共同匹配的穴位编码不足 2 个，请确认均包含 code,x_cm,y_cm,z_cm 列。';
      return;
    }
    const matX = commonCodes.map(c => maps.map(m => m.get(c)[0]));
    const matY = commonCodes.map(c => maps.map(m => m.get(c)[1]));
    const matZ = commonCodes.map(c => maps.map(m => m.get(c)[2]));
    const iccMean = mean([computeIcc21(matX), computeIcc21(matY), computeIcc21(matZ)]);
    let spreadSum = 0;
    for (const c of commonCodes) {
      const pts = maps.map(m => m.get(c));
      const cx = mean(pts.map(p => p[0])), cy = mean(pts.map(p => p[1])), cz = mean(pts.map(p => p[2]));
      spreadSum += mean(pts.map(p => Math.hypot((p[0] - cx) * 10, (p[1] - cy) * 10, (p[2] - cz) * 10)));
    }
    const meanSpreadMm = spreadSum / commonCodes.length;
    if (iccBadge) iccBadge.textContent = isDemo ? '格式预览样例 · 非实测标定' : `${maps.length} 位专家 · ${commonCodes.length} 穴已核验`;
    out.textContent = `${isDemo ? '【格式预览样例 · 非实测数据】' : ''}共匹配 ${maps.length} 位评定者 × ${commonCodes.length} 个代表穴：三维均值 ICC(2,1) = ${iccMean.toFixed(3)}，专家间平均三维离散半径 = ${meanSpreadMm.toFixed(1)} mm。`;
  }

  $('icc-download-tpl')?.addEventListener('click', () => {
    const csv = [
      'code,x_cm,y_cm,z_cm,notes',
      'LU9,-24.2,92.1,3.4,太渊（请由针灸教师按实测三维坐标填写）',
      'LI4,-27.5,86.4,2.8,合谷',
      'ST36,11.2,48.5,5.1,足三里',
      'SP6,7.8,24.2,0.8,三阴交',
      'KI3,6.9,9.6,-2.4,太溪',
      'GV4,0.0,104.2,-10.8,命门',
      'ST25,4.6,102.5,11.2,天枢',
      'CV12,0.0,111.6,11.8,中脘',
    ].join('\r\n') + '\r\n';
    downloadTextCsv('络象经纬_专家标定一致率ICC模板.csv', csv);
  });
  $('icc-preview-demo')?.addEventListener('click', () => {
    const base = [
      ['LU9', -24.2, 92.1, 3.4], ['LI4', -27.5, 86.4, 2.8], ['ST36', 11.2, 48.5, 5.1], ['SP6', 7.8, 24.2, 0.8],
      ['KI3', 6.9, 9.6, -2.4], ['GV4', 0.0, 104.2, -10.8], ['ST25', 4.6, 102.5, 11.2], ['CV12', 0.0, 111.6, 11.8],
    ];
    const m1 = new Map(base.map(([c, x, y, z]) => [c, [x, y, z]]));
    const m2 = new Map(base.map(([c, x, y, z], i) => [c, [x + (i % 2 ? 0.35 : -0.30), y + 0.40, z - 0.25]]));
    const m3 = new Map(base.map(([c, x, y, z], i) => [c, [x - 0.20, y + (i % 2 ? -0.35 : 0.30), z + 0.30]]));
    evaluateExpertMaps([m1, m2, m3], true);
  });
  $('icc-csv-files')?.addEventListener('change', async e => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (files.length < 2) {
      if ($('icc-result')) $('icc-result').textContent = '计算 ICC(2,1) 至少需要同时选择 2 份不同专家的标定 CSV 文件。';
      return;
    }
    const maps = [];
    for (const f of files) maps.push(parseExpertCoordCsv(await f.text()));
    evaluateExpertMaps(maps, false);
  });
})();
