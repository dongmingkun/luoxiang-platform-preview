// 版本摘要用来发现缺件与混版。清单本身来自同一服务器，不充当作者签名。
const extras = new Set([
  'robots.txt', 'LICENSE.txt', 'sw.js', 'site.webmanifest',
  'apple-touch-icon.png', 'favicon-32.png', 'favicon.ico', 'favicon.svg', 'icon-192.png', 'icon-512.png',
  'data/model-status.json', 'data/dataset_demo.csv', 'data/dataset_template.csv',
  'data/herbs/catalog.json', 'data/herbs/quality.json', 'assets/showcase-demo.jpg',
  'media/clinical-teaching.jpg', 'vendor/THREE-LICENSE.txt',
]);
const fixtures = new Set(['data/model-status.json','data/herbs/quality.json','data/herbs/catalog.json']);
const source = /^(?:[a-z][a-z0-9-]*\.(?:html|css)|src\/[a-z][a-z0-9-]*\.m?js|vendor\/(?:[a-z]+\/)*[\w.-]+\.js)$/;
const hex = /^[0-9a-f]{64}$/;
const base = new URL('../',import.meta.url).href;
const controlURL = new URL('release.json', base).href;
const prefix = 'lx-edition:' + base + ':';
const control = prefix + 'active';

async function sha256(bytes) {
  if (!globalThis.crypto?.subtle) throw new Error('需要 HTTPS 或本机预览才能核对 SHA-256。');
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,'0')).join('');
}

export async function checkManifest(info) {
  if (info?.schema !== 'luoxiang/platform@1' || !Array.isArray(info.files) || !info.files.length ||
      !hex.test(info.sha256) || ![info.name,info.version,info.build,info.baseline].every(
        value => typeof value === 'string' && value.length && !/[\r\n]/.test(value))) {
    throw new Error('平台清单格式有误。');
  }
  if (Object.hasOwn(info, 'offlineSamples')) {
    const samples = info.offlineSamples;
    if (!samples || typeof samples !== 'object' || Array.isArray(samples) ||
        Object.keys(samples).length !== fixtures.size ||
        ![...fixtures].every(path => Object.hasOwn(samples,path) && typeof samples[path] === 'string' &&
          info.files.some(file => file?.path === path))) throw new Error('离线样例清单不完整。');
  }
  let previous = '';
  let canonical = [info.name,info.version,info.build,info.baseline,''].join('\n');
  for (const {path,bytes,sha256} of info.files) {
    if (typeof path !== 'string' || path <= previous || !(extras.has(path) || source.test(path)) ||
        !Number.isSafeInteger(bytes) || bytes < 0 || !hex.test(sha256)) throw new Error('清单中存在不符合要求的文件。');
    previous = path;
    canonical += `${sha256} ${bytes} ${path}\n`;
  }
  if (await sha256(new TextEncoder().encode(canonical)) !== info.sha256) throw new Error('清单摘要不符。');
  return info;
}

export function sampleURL(path, root = base) {
  const url = new URL(path, root);
  if (fixtures.has(path)) url.searchParams.set('profile','synthetic');
  // 核对时禁止旧缓存掩盖服务器上的缺件。
  url.searchParams.set('lx-verify','1');
  return url.href;
}

export async function verifyResponse(file, response) {
  if (!response || response.status !== 200 || response.redirected) throw new Error('无法读取 ' + file.path);
  const data = await response.arrayBuffer();
  if (file.bytes !== data.byteLength || file.sha256 !== await sha256(data)) throw new Error('指纹不符 ' + file.path);
  if (file.path === 'data/herbs/quality.json' && JSON.parse(new TextDecoder().decode(data)).profile !== 'synthetic') {
    throw new Error('只允许缓存虚构目录。');
  }
  if (file.path === 'data/model-status.json') {
    const value = JSON.parse(new TextDecoder().decode(data));
    if (value.mode !== 'static' || Object.keys(value.files).length) throw new Error('离线包不能携带模型状态。');
  }
}

export async function currentManifest() {
  const response = await fetch(controlURL, {cache:'no-store'});
  if (!response.ok) throw new Error('无法读取平台清单。');
  return checkManifest(await response.json());
}

// 静态托管的公开目录和模型状态只用于在线展示。核验与安装都取清单中的独立样例。
async function editionResponse(info, path, sourceCache) {
  if (sourceCache) return sourceCache.match(new URL(path,base).href);
  if (info.offlineSamples && fixtures.has(path)) {
    return new Response(info.offlineSamples[path], {headers:{'Content-Type':'application/json; charset=utf-8'}});
  }
  return fetch(sampleURL(path), {cache:'no-store',redirect:'error'});
}

export async function verifyFiles(info, progress, {sourceCache, targetCache} = {}) {
  await checkManifest(info);
  const total = info.files.length;
  let cursor = 0, completed = 0, failed;
  async function lane() {
    while (!failed && cursor < total) {
      const file = info.files[cursor++];
      const canonical = new URL(file.path, base).href;
      try {
        const response = await editionResponse(info,file.path,sourceCache);
        const copy = targetCache && response?.clone();
        await verifyResponse(file, response);
        if (targetCache) await targetCache.put(canonical, copy);
        progress?.(++completed, total);
      } catch (error) { failed ??= error; }
    }
  }
  await Promise.all(Array.from({length:6}, lane));
  if (failed) throw failed;
}

export async function offlineState() {
  if (!('caches' in globalThis)) return null;
  const response = await caches.match(controlURL,{cacheName:control});
  if (!response) return null;
  const key = await response.text();
  if (!key.startsWith(prefix + 'files:')) return null;
  const cached = await caches.match(controlURL,{cacheName:key});
  return cached ? {key, info:await checkManifest(await cached.json())} : null;
}

function exclusive(task) {
  return navigator.locks ? navigator.locks.request(prefix,task) : task();
}

async function removeOld(keys) {
  await Promise.all(keys.filter(k => k.startsWith(prefix + 'files:')).map(k => caches.delete(k)));
}

export async function installEdition(info, progress) {
  if (!navigator.serviceWorker || !globalThis.caches) throw new Error('当前浏览器不支持离线存储。');
  return exclusive(async () => {
    const before = await caches.keys();
    const key = prefix + 'files:' + info.sha256 + ':' + crypto.getRandomValues(new Uint32Array(2)).join('-');
    try {
      const stage = await caches.open(key);
      await verifyFiles(info,progress,{targetCache:stage});
      await stage.put(controlURL,new Response(JSON.stringify(info),{headers:{'Content-Type':'application/json'}}));
      const url = new URL('sw.js', base);
      const existing = await navigator.serviceWorker.getRegistration(base);
      if (existing?.scope === base && existing?.active && existing.active.scriptURL !== url.href) {
        throw new Error('当前目录已有其他离线应用，未修改原有设置。');
      }
      await navigator.serviceWorker.register(url, {scope:base, updateViaCache:'none'});
      await navigator.serviceWorker.ready;
      // 仅在所有文件通过校验后切换指针。失败时保留上次可用版本。
      const registry = await caches.open(control);
      await registry.put(controlURL, new Response(key));
    } catch (error) {
      await caches.delete(key);
      throw error;
    }
    await removeOld(before);
  });
}

export async function clearEdition() {
  return exclusive(async () => {
    await caches.delete(control);
    await removeOld(await caches.keys());
    const reg = await navigator.serviceWorker.getRegistration(base);
    if (reg?.scope === base && reg.active?.scriptURL === new URL('sw.js',base).href) await reg.unregister();
  });
}
