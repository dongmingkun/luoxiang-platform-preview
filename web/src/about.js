import { currentManifest, verifyFiles, offlineState, installEdition, clearEdition } from './release.mjs';
import { readRelease, pairStatus, statusText } from './model-release.js';

const $ = id => document.getElementById(id);
let edition, cached, busy = false, report;
const runtime = {};
const offlineAllowed = !!(navigator.serviceWorker && globalThis.caches);

function note(message, kind = '') {
  $('status').textContent = message;
  $('status').dataset.kind = kind;
}

async function environment() {
  const release = await readRelease();
  for (const sex of ['male','female']) {
    $(sex).textContent = statusText(release,sex);
    runtime[sex] = pairStatus(release,sex);
  }
  runtime.workers = typeof Worker === 'function';
  $('runtime').textContent = runtime.workers ? '支持后台线程' : '浏览器兼容模式';
  try {
    const response = await fetch('data/herbs/quality.json',{cache:'no-store'});
    if (!response.ok) throw new Error();
    const meta = await response.json();
    runtime.catalog = meta.profile === 'synthetic' ? 'synthetic' : 'reference';
    $('herbs').textContent = (runtime.catalog === 'synthetic' ? '虚构样例' : '教学目录 · 许可待核') +
      ' · ' + Number(meta.row_count).toLocaleString('zh-CN') + ' 条';
  } catch {
    runtime.catalog = 'unavailable';
    $('herbs').textContent = '暂不可用';
  }
}

function controls() {
  $('check').disabled = busy || !edition;
  $('install').disabled = busy || !edition || !offlineAllowed || !navigator.onLine;
  $('remove').disabled = busy || !cached;
  $('download').disabled = busy || !report;
  $('install').textContent = cached ? '更新离线包' : '准备离线包';
  $('check').textContent = !navigator.onLine && cached ? '核验离线文件' : '核验平台文件';
}

async function refreshOffline() {
  try {
    cached = await offlineState();
    $('offline').textContent = cached ? '已保存 ' + cached.info.build + ' · ' + cached.info.sha256.slice(0,12) :
      offlineAllowed ? '当前浏览器未保存离线包' : '当前环境不支持离线存储';
  } catch {
    cached = null;
    $('offline').textContent = '未能读取离线存储，请检查浏览器设置。';
  }
}

function showEdition(info) {
  edition = info;
  $('product').textContent = info.name;
  $('product-version').textContent = info.version;
  $('build').textContent = info.build;
  $('digest').textContent = info.sha256;
  const bytes = info.files.reduce((n,f) => n + f.bytes,0);
  $('size').textContent = `${info.files.length} 个文件 · ${(bytes/1048576).toFixed(2)} MiB`;
}

async function action(mode) {
  if (busy) return;
  busy = true;
  report = null;
  controls();
  const meter = $('progress');
  meter.value = 0;
  const progress = (n,total) => { meter.max = total; meter.value = n; };
  try {
    if (mode === 'clear') {
      await clearEdition();
      note('当前目录的离线包已移除。', 'ok');
      return;
    }
    note(mode === 'install' ? '正在核验并保存网页…' : '正在逐项比对文件…');
    const local = !navigator.onLine;
    if (local && !cached) throw new Error('尚未准备离线包。');
    const info = local ? cached.info : await currentManifest();
    showEdition(info);
    await environment();
    if (mode === 'install') {
      await installEdition(info, progress);
    } else {
      const sourceCache = local ? await caches.open(cached.key) : null;
      await verifyFiles(info,progress,{sourceCache});
    }
    report = { name: info.name, version: info.version, build: info.build, sha256: info.sha256, baseline:info.baseline,
      checkedAt:new Date().toISOString(), checked:info.files.length, result:'matched',
      source:local?'offline':'platform', environment:{...runtime}, fixture:'synthetic' };
    const detail = mode === 'install' ? '离线包已就绪。' : '可导出本次核验结果。';
    note(`${info.files.length} 个平台文件指纹全部相符。${detail}${local?'本次核验使用离线副本。':''}`, 'ok');
  } catch (error) {
    note('操作未完成。' + error.message, 'error');
  } finally {
    await refreshOffline();
    busy = false;
    controls();
  }
}

$('check').addEventListener('click', () => action('check'));
$('install').addEventListener('click', () => action('install'));
$('remove').addEventListener('click', () => action('clear'));
$('download').addEventListener('click', () => {
  if (!report) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)], {type:'application/json'}));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'luoxiang-' + report.sha256.slice(0,12) + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

async function initialize() {
  try {
    await Promise.all([environment(),refreshOffline()]);
    showEdition(await currentManifest());
  } catch (error) {
    $('build').textContent = '待核对';
    $('size').textContent = '清单暂不可用';
    $('digest').textContent = '—';
    note(error.message,'error');
  }
  controls();
}
for (const event of ['online','offline']) window.addEventListener(event, () => {
  if (!busy) { report = null; initialize(); }
});
initialize();
