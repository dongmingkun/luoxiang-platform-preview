import { catalogClient } from './catalog-client.mjs';
import { mountHerbAnalysis } from './herbs-ml.js';
import { FORMULAS, PATTERNS } from './knowledge.js?v=20261107defense';

// Reverse index from classic curriculum herb name -> teaching formulas in this platform
const HERB_FORMULAS = new Map();
for (const formula of Object.values(FORMULAS)) {
  const patName = PATTERNS[formula.pattern]?.name?.split(' / ')[0] || '';
  for (const h of formula.herbs || []) {
    if (!HERB_FORMULAS.has(h)) HERB_FORMULAS.set(h, []);
    HERB_FORMULAS.get(h).push({ name: formula.name, pattern: patName });
  }
}

const $ = id => document.getElementById(id);
const format = value => Number(value).toLocaleString('zh-CN');
let page = 1, loaded = false, synthetic = false, token = 0;
let client, timer, analysis;
const quick = [...document.querySelectorAll('[data-quick-herb]')];
const defaults = quick.map(b => b.dataset.quickHerb);
const inputs = ['herb-query', 'herb-nature', 'herb-taste', 'herb-channel', 'herb-clear'];
$('herb-query').value = (new URLSearchParams(location.search).get('q') || '').slice(0, 100);

function make(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function render(result) {
  page = result.page;
  $('herb-results').replaceChildren();
  for (const entry of result.rows) {
    const card = make('li');
    const top = make('div', 'herb-card-top');
    top.append(make('span', 'herb-row-id', `${synthetic ? '样例' : '原记录'} #${entry.id}`));
    if (entry.sameName > 1) top.append(make('span', 'herb-same-name', `同名 ${entry.sameName} 条 · 未合并`));
    card.append(top, make('h4', '', entry.name));
    const dl = make('dl');
    for (const [label, value] of [['性', entry.nature], ['味', entry.taste], ['归经', entry.channel]]) {
      dl.append(make('dt', '', label), make('dd', '', value?.trim() || '未提供'));
    }
    const effect = make('p', 'herb-effect');
    effect.append(make('b', '', synthetic ? '模拟标签' : '原文功效 · 待审'), document.createTextNode(entry.effect?.trim() || '未提供'));
    card.append(dl, effect);
    const refs = HERB_FORMULAS.get(entry.name.trim());
    if (refs?.length) {
      const refBox = make('div', 'herb-formula-ref');
      refBox.append(make('span', '', '教学经典方关联：'));
      for (const f of refs) {
        const link = make('a', '', `${f.name}（${f.pattern}）↗`);
        link.href = 'teacher.html#knowledge';
        refBox.append(link);
      }
      card.append(refBox);
    }
    $('herb-results').append(card);
  }
  $('herb-empty').hidden = result.total > 0;
  $('herb-range').textContent = `${format(result.total)} 条匹配 · 显示 ${format(result.start)}–${format(result.end)} 条`;
  $('herb-page').textContent = `第 ${page} / ${result.pages} 页`;
  $('herb-prev').disabled = page <= 1;
  $('herb-next').disabled = page >= result.pages;
  $('herb-results').setAttribute('aria-busy', 'false');
}

function enable(on) {
  for (const element of [...inputs.map($), ...quick]) if (element) element.disabled = !on;
}

function showError(error) {
  loaded = false;
  enable(false);
  $('herb-status').textContent = `资料加载失败。${error.message} 可点击重试。`;
  $('herb-status').classList.add('is-error');
  $('herb-retry').hidden = false;
  $('herb-ml-section').hidden = true;
  $('herb-results').replaceChildren();
  $('herb-results').setAttribute('aria-busy', 'false');
  $('herb-range').textContent = '—';
  $('herb-prev').disabled = $('herb-next').disabled = true;
}

async function search(requested = 1) {
  if (!loaded) return;
  clearTimeout(timer);
  const current = ++token;
  const filters = {
    query: $('herb-query').value, nature: $('herb-nature').value,
    taste: $('herb-taste').value, channel: $('herb-channel').value,
  };
  $('herb-results').setAttribute('aria-busy', 'true');
  try {
    const result = await client.call('search', {filters, page: requested});
    if (current === token) render(result);
  } catch (error) {
    if (current === token) showError(error);
  }
}

function profile(meta, examples) {
  synthetic = meta.profile === 'synthetic';
  $('record-count').textContent = format(meta.row_count);
  $('name-count').textContent = format(meta.unique_names);
  $('duplicate-count').textContent = format(meta.duplicate_name_groups);
  $('quality-note').textContent = synthetic
    ? '随平台附带的虚构条目，只用于测试检索、重名处理、缺失字段与聚类。'
    : `来源为${meta.source}。许可${meta.license}，内容审校${meta.content_review}。完全重复行多出 ${format(meta.extra_identical_rows)} 条，仍保留原行。归经缺失 ${format(meta.missing_by_field['归经'])} 条，功效缺失 ${format(meta.missing_by_field['功效'])} 条。`;
  $('herb-profile').textContent = synthetic ? '虚构样例 · 无医学含义' : '教学检索 · 来源及许可待核';
  $('profile-detail').textContent = synthetic ? '条目名和属性组合均为虚构。可尝试搜索“样例甲1”来比较两条同名记录。'
    : '保留同名记录与缺失字段。条目数与名称数均不代表独立物种数，内容待教学团队审阅。';
  $('herb-query').placeholder = synthetic ? '例如 样例甲1、模拟标签 B' : '例如 黄芪、金银花';
  document.querySelector('.quick-label').textContent = synthetic ? '样例' : '常用药签';
  quick.forEach((button,i) => {
    const name = synthetic ? examples[i] : defaults[i];
    button.hidden = !name;
    button.dataset.quickHerb = name || '';
    button.querySelector('span').textContent = name || '';
  });
  $('herb-status').textContent = `${synthetic ? '虚构样例' : '教学目录'}共 ${format(meta.row_count)} 条，SHA-256 核对通过。${client.mode} · 按原文检索，同名资料不合并。`;
}

async function load() {
  loaded = false;
  client?.close();
  analysis?.destroy();
  $('herb-status').classList.remove('is-error');
  $('herb-status').textContent = '正在读取并核对资料目录，请稍候…';
  $('herb-retry').hidden = true;
  enable(false);
  try {
    client = await catalogClient();
    const [metaResponse, dataResponse] = await Promise.all([
      fetch('data/herbs/quality.json', {cache: 'no-store'}),
      fetch('data/herbs/catalog.json', {cache: 'no-store'}),
    ]);
    if (!metaResponse.ok || !dataResponse.ok) throw new Error('数据文件暂时不可用。');
    const meta = await metaResponse.json(), buffer = await dataResponse.arrayBuffer();
    const result = await client.call('init', {meta, buffer});
    profile(meta, result.examples);
    loaded = true;
    await search();
    if (!loaded) return;
    enable(true);
    analysis = mountHerbAnalysis(client.call, synthetic ? result.examples[0] : '附子');
  } catch (error) {
    showError(error);
  }
}

$('herb-form').addEventListener('submit', event => { event.preventDefault(); search(); });
$('herb-query').addEventListener('input', () => {
  token++;
  clearTimeout(timer);
  $('herb-results').setAttribute('aria-busy','true');
  timer = setTimeout(() => search(), 100);
});
for (const id of ['herb-nature', 'herb-taste', 'herb-channel']) $(id).addEventListener('change', () => search());
$('herb-clear').addEventListener('click', () => {
  for (const id of inputs.slice(0,-1)) $(id).value = '';
  search();
});
for (const btn of quick) {
  btn.addEventListener('click', () => {
    $('herb-query').value = btn.dataset.quickHerb;
    search();
    analysis?.select(btn.dataset.quickHerb);
    $('results-title').scrollIntoView({ block: 'start' });
  });
}
for (const [id, delta] of [['herb-prev', -1], ['herb-next', 1]]) {
  $(id).addEventListener('click', () => { search(page + delta); $('results-title').scrollIntoView({block:'start'}); });
}
$('herb-retry').addEventListener('click', load);
window.addEventListener('pagehide', e => {
  if (!e.persisted) { client?.close(); analysis?.destroy(); }
});
load();
