import {
  allergyLabels,
  blankCase,
  blankDrug,
  blankVisit,
  chartFields,
  drugDescription,
  drugDiff,
  orderedVisits,
  readRecord,
  reviewFields,
  reviewNotes,
  sampleCase,
  validDate,
} from "./clinical-record.js";
import { readFhir } from "./clinical-fhir.js";
import { download } from "./teaching-record.js";
import { evaluateRxTeachingRules } from "./tcm-rule-checker.js?v=20261130rules";

const $ = (id) => document.getElementById(id);
let record,
  visit,
  prior,
  pane = "chart",
  dirty = false,
  generation = 0;
const inputs = new Map();
const textNode = (tag, text) => {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
};
const status = (text) => {
  $("clinic-status").textContent = text;
};
const change = () => {
  dirty = true;
  generation++;
  status("");
};
const mayReplace = () => !dirty || window.confirm("替换后，当前标签页未保存的改动会丢失。继续替换？");
const show = (s) => s?.trim() || "未记录";
const previousValue = (v, k) => (k === "allergyState" ? allergyLabels[v.allergyState] : v[k]);
const columns = [
  ...chartFields.slice(0, 7),
  ["allergyState", "过敏核实情况"],
  ["allergies", "过敏条目"],
  ["medicines", "当前用药"],
  ...chartFields.slice(7),
];

function makeField(host, key, title, type = "textarea", max = 6000) {
  const label = textNode("label", title);
  const el = document.createElement(
    type === "select" ? "select" : type === "textarea" ? "textarea" : "input",
  );
  if (type === "select") Object.entries(allergyLabels).forEach(([id, name]) => el.add(new Option(name, id)));
  else if (type === "textarea") el.rows = 2;
  else el.type = type;
  if (type !== "date" && type !== "select") el.maxLength = max;
  el.id = "clinical-" + key;
  el.autocomplete = "off";
  label.append(el);
  host.append(label);
  inputs.set(key, el);
  el.addEventListener(type === "select" || type === "date" ? "change" : "input", () => {
    if (type === "date" && !validDate(el.value)) {
      el.value = visit.date;
      status("请输入有效的就诊日期。");
      return;
    }
    visit[key] = el.value;
    change();
    if (key === "date") {
      pickPrior();
      drawTimeline();
    }
    if (key === "source" || key === "chief") drawTimeline();
    drawValues();
  });
}
function setEditor(isOpen) {
  $("chart-editor").hidden = !isOpen;
  $("edit-record").setAttribute("aria-expanded", String(isOpen));
  $("edit-record").textContent = isOpen ? "收起编辑" : "填写本次记录";
}
function showPane(id) {
  pane = id;
  document
    .querySelectorAll("[data-pane]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pane === id)));
  for (const k of ["chart", "rx", "handover"]) $("pane-" + k).hidden = k !== id;
  drawValues();
}
function earlier() {
  const list = orderedVisits(record);
  return list.slice(
    0,
    list.findIndex((v) => v.id === visit.id),
  );
}
function pickPrior() {
  prior = earlier().at(-1) || null;
}
function selectVisit(id) {
  visit = record.visits.find((v) => v.id === id);
  pickPrior();
  setEditor(false);
  render();
}
function setCase(next) {
  record = next;
  dirty = false;
  generation++;
  visit = orderedVisits(record).at(-1);
  pickPrior();
  pane = "chart";
  setEditor(false);
  render();
  showPane("chart");
}
function drawTimeline() {
  $("visit-count").textContent = record.visits.length + " 次";
  $("visit-list").replaceChildren(
    ...orderedVisits(record)
      .reverse()
      .map((v) => {
        const b = document.createElement("button");
        b.type = "button";
        b.setAttribute("aria-current", String(v.id === visit.id));
        b.append(textNode("strong", v.date), textNode("small", v.chief || v.source || "就诊记录待填"));
        b.onclick = () => selectVisit(v.id);
        return b;
      }),
  );
  const select = $("compare-visit");
  select.replaceChildren(new Option("无对照", ""));
  for (const v of earlier().reverse())
    select.add(new Option(v.date + " · " + (v.chief || v.source || "记录").slice(0, 14), v.id));
  select.disabled = select.options.length === 1;
  select.value = prior?.id || "";
}
function compare() {
  $("compare-heading").textContent = prior ? prior.date + " 对照" : "无对照";
  $("current-heading").textContent = visit.date + " 本次";
  $("changed-only").disabled = !prior;
  const rows = [];
  for (const [key, name] of [["source", "病历来源"], ...columns]) {
    const old = prior && previousValue(prior, key)?.trim(),
      current = previousValue(visit, key)?.trim();
    const verified = key !== "allergyState" || visit.allergyState !== "unknown";
    if (prior && $("changed-only").checked && current && old === current && verified) continue;
    const tr = document.createElement("tr"),
      th = textNode("th", name);
    th.scope = "row";
    tr.append(th);
    if (prior && old !== current)
      th.append(textNode("small", !current ? "本次待补" : !old ? "本次新录" : "记录有别"));
    for (const v of [prior, visit]) {
      const value = v ? previousValue(v, key) : "";
      const cell = textNode("td", v ? show(value) : "—");
      if (!value?.trim()) cell.className = "missing";
      tr.append(cell);
    }
    rows.push(tr);
  }
  if (!rows.length) {
    const row = document.createElement("tr"),
      cell = textNode("td", "所列资料完整，两次记录的文字相同。");
    cell.colSpan = 3;
    row.append(cell);
    rows.push(row);
  }
  $("clinical-compare").replaceChildren(...rows);
}
function drawDrugRows() {
  const rows = $("rx-rows");
  rows.replaceChildren();
  if (!visit.rx.length) rows.append(textNode("p", "草稿尚未填写药味。"));
  visit.rx.forEach((row, i) => {
    const line = document.createElement("div");
    line.className = "drug-row";
    const lookup = textNode("a", "查药材");
    lookup.target = "_blank";
    lookup.rel = "noopener";
    function setLink() {
      lookup.hidden = !row.name.trim();
      lookup.href = "herbs.html?q=" + encodeURIComponent(row.name.trim());
    }
    for (const [key, title] of [
      ["name", "药名（仅教学讨论）"],
      ["preparation", "配伍要点 / 炮制说明（不含剂量）"],
    ]) {
      const label = textNode("label", title),
        field = document.createElement("input");
      field.value = row[key] || "";
      field.maxLength = key === "preparation" ? 400 : 80;
      field.autocomplete = "off";
      field.dataset.drug = key;
      field.setAttribute("aria-label", "第 " + (i + 1) + " 味" + title);
      field.oninput = () => {
        row[key] = field.value;
        row.amount = "";
        row.unit = "";
        change();
        setLink();
        drawValues();
      };
      label.append(field);
      line.append(label);
    }
    const actions = document.createElement("div");
    actions.className = "drug-tools";
    const remove = textNode("button", "移除");
    remove.type = "button";
    remove.setAttribute("aria-label", "移除第 " + (i + 1) + " 味");
    remove.onclick = () => {
      visit.rx.splice(i, 1);
      change();
      drawDrugRows();
      drawValues();
    };
    setLink();
    actions.append(lookup, remove);
    line.append(actions);
    rows.append(line);
  });
}
function diffView() {
  const changes = drugDiff(prior, visit),
    host = $("drug-changes");
  if (!prior) {
    host.replaceChildren(textNode("p", "选择较早就诊后可逐味对照。"));
    return;
  }
  if (!changes.length) {
    host.replaceChildren(textNode("p", "两次记录均无已命名药味。"));
    return;
  }
  host.replaceChildren(
    ...changes.map((d) => {
      const el = document.createElement("div");
      el.className = "change-line" + (d.status === "沿用" ? "" : " changed");
      const describe = (rows) => (rows.length ? rows.map(drugDescription).join(" / ") : "无");
      el.append(
        textNode("small", d.status),
        textNode("strong", d.name),
        textNode("span", "对照　" + describe(d.before) + "\n本次　" + describe(d.after)),
      );
      return el;
    }),
  );
}
function summary() {
  const notes = reviewNotes(visit, earlier());
  return [
    show(record.alias) + "　" + visit.date + "　复诊带教交接",
    "记录来源　" + show(visit.source),
    "对照就诊　" + (prior?.date || "无"),
    ...chartFields.map(([k, n]) => n + "　" + show(visit[k])),
    "本次过敏核实　" + allergyLabels[visit.allergyState] + "　" + show(visit.allergies),
    "当前用药　" + show(visit.medicines),
    "方药草稿　" + (visit.rx.map(drugDescription).join(" / ") || "未录入"),
    ...reviewFields.map(([k, n]) => n + "　" + show(visit[k])),
    "逐味比较　" +
      (prior
        ? drugDiff(prior, visit)
            .map((d) => d.name + "（" + d.status + "）")
            .join("、") || "无已命名药味"
        : "无对照"),
    "待核对　" + (notes.join("\n　") || "请结合原始病历进行人工复核。"),
  ].join("\n");
}
function renderRuleChecks() {
  const host = $("rx-rule-list");
  const badge = $("rx-rule-badge");
  const summaryEl = $("rx-rule-summary");
  const panel = $("rx-conflict-panel");
  if (!host || !badge || !summaryEl || !panel) return null;

  const evalRes = evaluateRxTeachingRules(visit);
  const { checkedCount, patternHint, findings } = evalRes;
  const hasDanger = findings.some((f) => f.level === "danger");
  const hasWarn = findings.some((f) => f.level === "warn");

  panel.classList.remove("is-danger", "is-warn", "is-ok");
  badge.classList.remove("is-danger", "is-warn", "is-ok");
  const state = hasDanger ? "danger" : hasWarn ? "warn" : "ok";
  panel.classList.add("is-" + state);
  badge.classList.add("is-" + state);

  badge.textContent = hasDanger
    ? `检出 ${findings.length} 项禁忌/冲突`
    : hasWarn
      ? `检出 ${findings.length} 项偏性提醒`
      : checkedCount
        ? "配伍与辨证一致"
        : "待录入药味";
  summaryEl.textContent = `已检 ${checkedCount} 味 · 辨证偏性识别：${patternHint}`;

  if (!findings.length) {
    host.replaceChildren(
      textNode(
        "p",
        checkedCount
          ? "未检出传统十八反/十九畏配伍冲突，亦未检出明显与当前辨证寒热相悖的苦寒或辛热单味药。"
          : "在下方添加药味后，将自动对照传统十八反/十九畏歌诀及《素问》寒热原则实时校验。",
      ),
    );
    return evalRes;
  }

  host.replaceChildren(
    ...findings.map((f) => {
      const item = document.createElement("article");
      item.className = "rx-rule-item is-" + f.level;
      const top = document.createElement("div");
      top.className = "rx-rule-item-top";
      top.append(textNode("span", f.category), textNode("strong", f.title));
      const desc = textNode("p", f.detail);
      const cite = document.createElement("div");
      cite.className = "rx-rule-cite";
      cite.append(textNode("span", "依据：" + f.source));
      for (const h of f.herbs) {
        const a = textNode("a", `核查「${h}」原行号 ↗`);
        a.href = "herbs.html?q=" + encodeURIComponent(h);
        a.target = "_blank";
        a.rel = "noopener";
        cite.append(a);
      }
      item.append(top, desc, cite);
      return item;
    }),
  );
  return evalRes;
}
function drawValues() {
  $("visit-source").textContent = visit.source || "本次就诊";
  $("visit-title").textContent = visit.date + " 就诊";
  if (pane === "chart") compare();
  if (pane === "rx") {
    $("copy-old").disabled = !prior?.rx.length || Boolean(visit.rx.length);
    $("drug-context").textContent = prior
      ? "对照 " + prior.date + " 的记录。可将旧方带入空草稿，再逐项核对。"
      : "先填写本次药味。有较早就诊记录时可进行逐味比较。";
    renderRuleChecks();
    diffView();
  }
  if (pane === "handover") {
    const notes = reviewNotes(visit, earlier());
    const evalRes = evaluateRxTeachingRules(visit);
    const ruleNotes = evalRes.findings.map((f) => `【${f.category}】${f.title}（${f.source}）`);
    const allNotes = [...ruleNotes, ...notes];
    $("review-items").replaceChildren(
      ...(allNotes.length ? allNotes : ["未发现上述缺项、配伍冲突或同名条目，请结合原始病历进行人工复核。"]).map((s) =>
        textNode("li", s),
      ),
    );
    $("handover-text").textContent = summary();
  }
}
function render() {
  $("case-alias").value = record.alias;
  for (const [k, el] of inputs) el.value = visit[k];
  $("external-chart").hidden = !record.external;
  $("external-text").textContent = record.external || "";
  drawTimeline();
  drawDrugRows();
  drawValues();
}
const chart = $("chart-fields");
makeField(chart, "date", "就诊日期", "date");
makeField(chart, "source", "病历来源", "text", 200);
for (const [key, title] of chartFields) makeField(chart, key, title);
makeField(chart, "allergyState", "过敏核实情况", "select");
makeField(chart, "allergies", "过敏名称（多条用顿号分隔）");
makeField(chart, "medicines", "当前用药（多条用顿号分隔）");
for (const [key, title] of reviewFields) {
  const review = key === "review" || key === "reviewAuthor";
  makeField(
    review ? $("review-field") : $("rx-fields"),
    key,
    title,
    key === "reviewAuthor" ? "text" : "textarea",
  );
}
document.querySelectorAll("[data-pane]").forEach((b) => (b.onclick = () => showPane(b.dataset.pane)));
$("case-alias").oninput = (e) => {
  record.alias = e.target.value;
  change();
  drawValues();
};
$("compare-visit").onchange = (e) => {
  prior = earlier().find((v) => v.id === e.target.value) || null;
  drawValues();
};
$("changed-only").onchange = compare;
window.addEventListener("beforeunload", (event) => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = "";
  }
});
$("edit-record").onclick = () => {
  setEditor($("chart-editor").hidden);
  if (!$("chart-editor").hidden) inputs.get("chief").focus();
};
$("finish-edit").onclick = () => {
  setEditor(false);
  $("edit-record").focus();
};
$("add-visit").onclick = () => {
  if (record.visits.length >= 80) {
    status("每份教学记录最多容纳 80 次就诊。");
    return;
  }
  const v = blankVisit();
  record.visits.push(v);
  change();
  selectVisit(v.id);
  showPane("chart");
  setEditor(true);
  inputs.get("chief").focus();
};
$("add-herb").onclick = () => {
  if (visit.rx.length >= 80) {
    status("每次就诊最多录入 80 行药味。");
    return;
  }
  visit.rx.push(blankDrug());
  change();
  drawDrugRows();
  drawValues();
  $("rx-rows").lastElementChild.querySelector("input").focus();
};
let conflictSnapshot = null;
$("btn-rx-demo-conflict")?.addEventListener("click", () => {
  if (!conflictSnapshot) {
    conflictSnapshot = {
      pattern: visit.pattern,
      rx: visit.rx.map((r) => ({ ...r })),
    };
  }
  if (!/(阳虚|虚寒|畏寒|怕冷)/.test(visit.pattern || "")) {
    visit.pattern = (visit.pattern ? visit.pattern + "；" : "") + "肾阳虚畏寒（教学试错样例）";
    const patternInput = inputs.get("pattern");
    if (patternInput) patternInput.value = visit.pattern;
  }
  const existing = new Set(visit.rx.map((r) => r.name.trim()));
  for (const [name, prep] of [
    ["附子", "试错样例 · 辛甘大热（测试十八反）"],
    ["半夏", "试错样例 · 辛温化痰（与附子反）"],
    ["黄连", "试错样例 · 苦寒清热（与阳虚偏寒冲突）"],
  ]) {
    if (!existing.has(name)) visit.rx.push({ name, amount: "", unit: "", preparation: prep });
  }
  change();
  drawDrugRows();
  drawValues();
  if ($("btn-rx-demo-restore")) $("btn-rx-demo-restore").hidden = false;
  status("已注入教学试错样例（附子+半夏十八反、阳虚证+黄连寒热冲突），点击「还原草稿」可恢复原状。");
});
$("btn-rx-demo-restore")?.addEventListener("click", () => {
  if (!conflictSnapshot) return;
  visit.pattern = conflictSnapshot.pattern;
  visit.rx = conflictSnapshot.rx.map((r) => ({ ...r }));
  conflictSnapshot = null;
  const patternInput = inputs.get("pattern");
  if (patternInput) patternInput.value = visit.pattern;
  $("btn-rx-demo-restore").hidden = true;
  drawDrugRows();
  drawValues();
  status("已还原至注入冲突样例前的方药草稿。");
});
$("copy-old").onclick = () => {
  if (prior?.rx.length && !visit.rx.length) {
    visit.rx = prior.rx.map((r) => ({ ...r }));
    change();
    drawDrugRows();
    drawValues();
    status("已带入 " + prior.date + " 的药味，请核对后填写本次立方思路和用法。");
  }
};
$("new-case").onclick = () => {
  if (mayReplace()) {
    setCase(blankCase());
    setEditor(true);
    dirty = true;
    status("已新建空白教学病例。");
    $("case-alias").focus();
  }
};
$("load-sample").onclick = () => {
  if (mayReplace()) {
    setCase(sampleCase());
    status("已载入假设病例，两次就诊可用于练习。");
  }
};
$("export-case").onclick = () => {
  download("络象经纬_复诊教学记录.json", JSON.stringify(record, null, 2));
  dirty = false;
  status("已生成本机记录文件。");
};
$("export-summary").onclick = () =>
  download("络象经纬_复诊交接摘要.txt", summary(), "text/plain;charset=utf-8");
$("record-file").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const started = generation;
  try {
    if (file.size > 80 * 1024 * 1024) throw new Error("文件过大，请使用单人脱敏记录。");
    const raw = JSON.parse(await file.text());
    if (raw?.resourceType === "Bundle" && file.size > 1024 * 1024)
      throw new Error("请选择 1 MB 以内的单人 FHIR 摘要。");
    const result =
      raw?.resourceType === "Bundle"
        ? readFhir(raw)
        : { record: readRecord(raw), note: "已恢复本台导出的历次记录和方药草稿。" };
    if (generation !== started) {
      status("读取期间当前记录已变化，请重新选择文件。");
      return;
    }
    if (mayReplace()) {
      setCase(result.record);
      status(result.note);
    }
  } catch (error) {
    status(error instanceof SyntaxError ? "文件无法解析，请检查 JSON 格式。" : error.message);
  }
};
setCase(sampleCase());
