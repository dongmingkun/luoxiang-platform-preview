/**
 * 络象经纬 · 移动端 App 底座脚本
 * 1. 自动注册离线 Service Worker (sw.js)，支持 PWA 安装与断网访问
 * 2. 在移动端视口 (<=860px) 自动注入原生 5 键底部 Tab 导航栏
 * 3. 捕获 beforeinstallprompt 暴露给一键安装按钮
 */

const TABS = [
  { href: "mobile.html", match: ["mobile.html", "showcase.html"], icon: "☯", label: "首页" },
  { href: "index.html?demo=1&case=kidneyYang", match: ["index.html"], icon: "✦", label: "3D气机" },
  { href: "dataset.html?demo=1", match: ["dataset.html"], icon: "📈", label: "ML预测" },
  { href: "herbs.html", match: ["herbs.html"], icon: "🌿", label: "本草库" },
  { href: "judge.html", match: ["judge.html", "lab.html", "teacher.html"], icon: "📋", label: "带教评委" },
];

function registerSW() {
  if (!("serviceWorker" in navigator)) return;
  if (location.protocol !== "https:" && location.hostname !== "127.0.0.1" && location.hostname !== "localhost") return;
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

function mountMobileTabbar() {
  if (document.querySelector(".lx-mobile-tabbar")) return;
  const path = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  const nav = document.createElement("nav");
  nav.className = "lx-mobile-tabbar";
  nav.setAttribute("aria-label", "移动端主导航");
  for (const t of TABS) {
    const a = document.createElement("a");
    a.href = t.href;
    if (t.match.includes(path)) {
      a.className = "is-active";
      a.setAttribute("aria-current", "page");
    }
    a.innerHTML = `<span class="mt-ic" aria-hidden="true">${t.icon}</span><span>${t.label}</span>`;
    nav.appendChild(a);
  }
  document.body.appendChild(nav);
}

window.__lxDeferredInstall = null;
window.addEventListener("beforeinstallprompt", ev => {
  ev.preventDefault();
  window.__lxDeferredInstall = ev;
  window.dispatchEvent(new Event("tcm:pwa-installable"));
});

registerSW();
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountMobileTabbar, { once: true });
} else {
  mountMobileTabbar();
}
