/**
 * 络象经纬（阳迹枢机）· PWA 离线缓存 Service Worker
 * 缓存核心移动页面、样式、离线机器学习引擎与中医图标，支持弱网/断网秒开。
 */
const CACHE_NAME = "luoxiang-tcm-app-v20261210";
const CORE_ASSETS = [
  "./mobile.html",
  "./showcase.html",
  "./index.html",
  "./judge.html",
  "./herbs.html",
  "./dataset.html",
  "./lab.html",
  "./teacher.html",
  "./site.webmanifest",
  "./favicon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png",
  "./mobile-app.css",
  "./digital-twin.css",
  "./ml-pages.css",
  "./src/mobile-app.js",
  "./src/ml-predictor.js",
  "./src/ml-suite.js",
  "./src/knowledge.js",
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 网络优先 + 离线缓存回退（确保最新升级即时生效，断网自动走本地缓存）
  event.respondWith(
    fetch(req)
      .then(res => {
        if (res && res.status === 200 && res.type === "basic") {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then(hit => hit || caches.match("./mobile.html"))),
  );
});
