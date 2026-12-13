const TABS = [
  { href: "mobile.html", match: ["mobile.html", "showcase.html"], icon: "☯", label: "首页" },
  { href: "index.html?demo=1&case=kidneyYang", match: ["index.html"], icon: "✦", label: "3D气机" },
  { href: "dataset.html?demo=1", match: ["dataset.html"], icon: "📈", label: "数据推演" },
  { href: "herbs.html", match: ["herbs.html"], icon: "🌿", label: "本草库" },
  { href: "judge.html", match: ["judge.html", "lab.html", "teacher.html"], icon: "📋", label: "带教评测" },
];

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

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountMobileTabbar, { once: true });
} else {
  mountMobileTabbar();
}
