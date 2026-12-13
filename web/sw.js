// 离线包仅由版本页显式安装。网络返回值绝不自动写入缓存。
const base = self.registration.scope;
const prefix = 'lx-edition:' + base + ':';
const controlURL = new URL('release.json',base).href;

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // 旧版缓存没有路径前缀，只移除当前应用目录的旧条目。
    const legacy = 'luoxiang-tcm-app-v20261210';
    if (await caches.has(legacy)) {
      const cache = await caches.open(legacy);
      const ours = (await cache.keys()).filter(req => req.url.startsWith(base));
      await Promise.all(ours.map(req => cache.delete(req)));
      if (!(await cache.keys()).length) await caches.delete(legacy);
    }
    await self.clients.claim();
  })());
});

async function fallback(url) {
  const registry = await caches.match(controlURL,{cacheName:prefix + 'active'});
  const key = await registry?.text();
  if (!key?.startsWith(prefix + 'files:')) return;
  // 缓存键由静态白名单生成，查询参数、导入文件及动态状态不会写入离线包。
  url.search = '';
  if (url.href === base) url = new URL('index.html',base);
  return caches.match(url.href,{cacheName:key});
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(base)) return;
  const url = new URL(request.url);
  if (url.searchParams.has('lx-verify') || request.headers.has('Range')) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.status < 500) return response;
      return (await fallback(url)) || response;
    } catch {
      // 未收录的请求不会误收首页 HTML。
      return (await fallback(url)) || Response.error();
    }
  })());
});
