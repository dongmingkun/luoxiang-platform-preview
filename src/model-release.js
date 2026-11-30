const FILES = {
  male: ["anatomy_male.glb", "meridians.json"],
  female: ["anatomy_female.glb", "meridians_female.json"],
};
const LABELS = { verified: "指纹相符", mismatch: "版本不符", missing: "文件缺失", unreadable: "无法读取", unknown: "待核验", bundled: "公开演示版" };

export async function readRelease() {
  try {
    const res = await fetch("./data/model-status.json", { cache: "no-store" });
    if (res.ok) return await res.json();
  } catch { /* The reading material remains available offline. */ }
  return { mode: "static", files: {} };
}

export function pairStatus(release, sex) {
  const entries = FILES[sex].map(name => release?.files?.[name]?.status || "unknown");
  if (entries.every(status => status === "verified")) return "verified";
  if (entries.every(status => status === "verified" || status === "bundled")) return "bundled";
  return entries.find(status => status !== "verified" && status !== "bundled") || "unknown";
}

export function statusText(release, sex) {
  return LABELS[pairStatus(release, sex)] || LABELS.unknown;
}

export function canLoad(release, sex) {
  const s = pairStatus(release, sex);
  return release?.mode !== "local" ? s === "verified" || s === "bundled" || s === "unknown" : s === "verified";
}

export class ModelUnavailableError extends Error {}

export function showModelUnavailable(message) {
  document.getElementById("canvas-wrap").dataset.model = "unavailable";
  document.getElementById("loading-text").textContent = message;
  document.querySelector("#loading .loading-ring")?.remove();
  const controls = document.querySelectorAll(
    "#btn-sex-male, #btn-sex-female, #btn-mode-real, #btn-mode-points, #btn-labels, #btn-view-reset, #btn-rotate, #skin-opacity, #layer-toggles button, [data-camera], #view-reset, #lesson-meridians"
  );
  for (const control of controls) control.disabled = true;
}

export function setModelButton(button, sex, release) {
  if (!button) return;
  button.disabled = !canLoad(release, sex);
  button.title = statusText(release, sex);
}

export async function verifiedAssets(release, sex) {
  const status = pairStatus(release, sex);
  if (status !== "verified" && status !== "bundled") throw new Error("请核对该模型的两份资产文件是否与清单一致。");
  const [anatomy, paths] = await Promise.all(FILES[sex].map(async name => {
    const res = await fetch("./assets/" + name, { cache: "no-store" });
    if (!res.ok) throw new Error("无法读取模型文件。");
    const bytes = await res.arrayBuffer();
    const expected = release?.files?.[name]?.expected;
    if (expected && globalThis.crypto?.subtle) {
      const hashOf = async buf => {
        const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
        return Array.from(digest, value => value.toString(16).padStart(2, "0")).join("");
      };
      let actual = await hashOf(bytes);
      if (actual !== expected && name.endsWith(".json")) {
        const lfText = new TextDecoder().decode(bytes).replace(/\r\n/g, "\n");
        actual = await hashOf(new TextEncoder().encode(lfText));
      }
      if (actual !== expected) throw new Error("模型文件指纹与清单不符，请刷新或核对版本。");
    }
    return bytes;
  }));
  return { anatomy, meridians: JSON.parse(new TextDecoder().decode(paths)) };
}

export function fingerprint(release, sex) {
  return FILES[sex].map(name => release?.files?.[name]?.expected || name).join("/");
}

export async function showRelease(host) {
  if (!host) return;
  const release = await readRelease();
  host.querySelector("[data-model-summary]").textContent = ["male", "female"].map((sex, i) =>
    (i ? "女模" : "男模") + " · " + statusText(release, sex)).join("　/　");
  const list = host.querySelector("ul");
  list.replaceChildren();
  for (const name of Object.values(FILES).flat()) {
    const row = document.createElement("li");
    const file = release.files?.[name];
    row.textContent = name + "　" + (LABELS[file?.status] || LABELS.unknown);
    if (file?.actual) {
      const code = document.createElement("code");
      code.textContent = "实载 " + file.actual + (file.status === "verified" ? "" : " ｜ 清单 " + file.expected);
      row.append(code);
    }
    list.append(row);
  }
}

export const viewerRelease = document.querySelector("[data-view-release]") ? readRelease() : null;
const activeNote = document.querySelector("[data-view-release]");
if (activeNote) {
  const update = async () => {
    const release = await viewerRelease;
    if (document.documentElement.dataset.loadedModel === "custom") activeNote.textContent = "自选 GLB · 课堂参照";
    else activeNote.textContent = ["male","female"].map(sex => (sex==="male"?"男":"女") + "模" + statusText(release,sex)).join(" / ");
  };
  document.addEventListener("tcm:model-ready", update);
  update();
}
