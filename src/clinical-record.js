export const SCHEMA = "luoxiang.clinical-review/1";
export const signs = [
  ["inspection", "望诊"],
  ["listening", "闻诊"],
  ["inquiry", "问诊"],
  ["palpation", "切诊"],
];
export const chartFields = [
  ["chief", "主诉"],
  ["history", "既往史与诊疗经过"],
  ...signs,
  ["findings", "外院记录与辅助检查"],
  ["adherence", "上次方药的实际服用情况"],
  ["response", "服后变化与不适（自述）"],
  ["disease", "医师记录的病名"],
  ["pattern", "医师辨证记录"],
  ["reason", "辨证依据与待核实线索"],
  ["plan", "复诊安排"],
];
export const reviewFields = [
  ["intent", "立方思路与本次调整理由"],
  ["usage", "剂数、用法与疗程"],
  ["review", "医师 / 药师复核意见"],
  ["reviewAuthor", "复核意见来源与角色"],
];
export const allergyLabels = { unknown: "尚未核实", reported: "有过敏记录", denied: "询问后否认已知过敏" };
export const drugFields = ["name", "amount", "unit", "preparation"];
const fieldKeys = [...chartFields, ...reviewFields].map(([key]) => key);
const obj = (v) => v && typeof v === "object" && !Array.isArray(v);

function field(value, max = 6000) {
  if (value == null) return "";
  if (typeof value !== "string" || value.length > max)
    throw new Error("有字段类型或长度不符，请核对原文件。");
  return value;
}
export function localDate() {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function validDate(text) {
  if (!/^\d{4}-\d\d-\d\d$/.test(text)) return false;
  const date = new Date(text + "T12:00:00Z");
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === text;
}
export function blankVisit(date = localDate()) {
  const id = globalThis.crypto?.randomUUID?.() || "v-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  return {
    id,
    date,
    source: "",
    allergyState: "unknown",
    allergies: "",
    medicines: "",
    rx: [],
    ...Object.fromEntries(fieldKeys.map((k) => [k, ""])),
  };
}
export const blankCase = () => ({ schema: SCHEMA, alias: "", external: "", visits: [blankVisit()] });
export const blankDrug = () => ({ name: "", amount: "", unit: "g", preparation: "" });
export function readRecord(data) {
  if (
    !obj(data) ||
    data.schema !== SCHEMA ||
    !Array.isArray(data.visits) ||
    data.visits.length < 1 ||
    data.visits.length > 80
  )
    throw new Error("请选择本台导出的记录，或含单名患者的 FHIR R4 Bundle。");
  const ids = new Set();
  const visits = data.visits.map((v) => {
    if (
      !obj(v) ||
      !validDate(v.date) ||
      typeof v.id !== "string" ||
      !/^[\w.-]{1,80}$/.test(v.id) ||
      ids.has(v.id)
    )
      throw new Error("就诊日期或记录编号无效或重复。");
    if (!Object.hasOwn(allergyLabels, v.allergyState) || !Array.isArray(v.rx) || v.rx.length > 80)
      throw new Error("过敏状态或药味列表格式不符。");
    ids.add(v.id);
    return {
      id: v.id,
      date: v.date,
      source: field(v.source, 200),
      allergyState: v.allergyState,
      allergies: field(v.allergies),
      medicines: field(v.medicines),
      ...Object.fromEntries(fieldKeys.map((k) => [k, field(v[k])])),
      rx: v.rx.map((row) => {
        if (!obj(row)) throw new Error("药味行格式不符。");
        return Object.fromEntries(drugFields.map((k) => [k, field(row[k], k === "preparation" ? 400 : 80)]));
      }),
    };
  });
  return { schema: SCHEMA, alias: field(data.alias, 80), external: field(data.external), visits };
}
export function sampleCase() {
  const a = blankVisit("2026-10-12"),
    b = blankVisit("2026-10-26");
  Object.assign(a, {
    source: "假设病例 · 初诊带教记录",
    chief: "餐后脘胀两周。",
    history: "饮食作息近期有变化，曾自行服用成药，具体名称待补。",
    inspection: "舌淡，苔薄白。",
    listening: "语声较低。",
    inquiry: "自述晚餐后较明显；食欲较前下降。",
    palpation: "记录为脉缓。",
    pattern: "初诊医师记录倾向脾气虚，待复核。",
    reason: "纳少与脘胀同见。请核对饮食变化及既往用药的时间关系。",
    allergyState: "reported",
    allergies: "薄荷",
    medicines: "既往成药名称待核",
    plan: "下次带来药盒并补充既往检查。",
    intent: "历史记录摘录，课堂仅比较药名和炮制书写。",
    rx: [
      { name: "陈皮", amount: "", unit: "g", preparation: "" },
      { name: "白术", amount: "", unit: "g", preparation: "炒" },
    ],
  });
  Object.assign(b, {
    source: "假设病例 · 复诊访谈摘要",
    chief: "餐后仍间歇脘胀。",
    history: "带来初诊笔记，成药包装尚未带来。",
    inspection: "舌苔薄白。",
    inquiry: "自述进食时间不规律，食欲较上次有变化。",
    reason: "补问脘胀与进食的关系，再记录本次辨证依据。",
    allergyState: "reported",
    allergies: "薄荷",
    medicines: "患者提及一种成药，名称待核。",
    plan: "复核药盒及外院检查来源。",
    adherence: "患者记得有漏服，次数待与初诊笔记核对。",
    response: "自述腹胀波动，尚需追问出现时间及有无新发不适。",
    rx: [
      { name: "陈皮", amount: "", unit: "g", preparation: "" },
      { name: "白术", amount: "", unit: "g", preparation: "" },
    ],
  });
  return { schema: SCHEMA, alias: "教学例 01 · 假设病例", external: "", visits: [a, b] };
}
export function orderedVisits(record) {
  return [...record.visits].sort((a, b) => a.date.localeCompare(b.date));
}
const normalize = (s) => s.normalize("NFKC").toLowerCase().replace(/\s/g, "");
const tokens = (s) =>
  new Set(
    s
      .split(/[、，,；;\n]+/)
      .map(normalize)
      .filter(Boolean),
  );
export const drugDescription = (row) =>
  [
    row.name || "未填药名",
    row.amount ? row.amount + (row.unit || "（单位待补）") : "用量待补",
    row.preparation,
  ]
    .filter(Boolean)
    .join(" · ");
function groupRows(rows) {
  const groups = new Map();
  for (const r of rows) {
    const name = normalize(r.name);
    if (name) {
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(r);
    }
  }
  return groups;
}
export function drugDiff(previous, current) {
  const before = groupRows(previous?.rx || []),
    after = groupRows(current.rx);
  return [...new Set([...before.keys(), ...after.keys()])].map((name) => {
    const a = before.get(name) || [],
      b = after.get(name) || [];
    const key = (rows) =>
      rows
        .map((r) => {
          const amount = normalize(r.amount);
          return JSON.stringify([
            /^\d+(?:\.\d+)?$/.test(amount) ? Number(amount) : amount,
            normalize(r.unit),
            normalize(r.preparation),
          ]);
        })
        .sort()
        .join("|");
    return {
      name: (b[0] || a[0]).name,
      status: !a.length ? "新增" : !b.length ? "移出" : key(a) !== key(b) ? "有调整" : "沿用",
      before: a,
      after: b,
    };
  });
}
export function reviewNotes(v, history = []) {
  const notes = [];
  if (!v.source.trim()) notes.push("病历来源尚未填写。");
  if (!v.pattern.trim() || !v.reason.trim()) notes.push("本次辨证记录或依据待医师补充。");
  if (v.allergyState === "unknown") notes.push("过敏情况尚未核实。");
  if (v.allergyState === "reported" && !v.allergies.trim()) notes.push("有过敏记录，条目待补。");
  if (v.allergyState === "denied" && v.allergies.trim())
    notes.push("否认过敏的状态与已填条目不一致，请回查原记录。");
  if (!v.medicines.trim()) notes.push("当前用药待当面核对。");
  if (history.some((p) => p.rx.length) && (!v.adherence.trim() || !v.response.trim()))
    notes.push("既往有方药记录，需补问实际服用情况、服后变化与不适。");
  const allergens = tokens(v.allergies),
    medicines = tokens(v.medicines);
  const priorAllergies = new Map();
  for (const past of history) {
    if (past.allergyState === "reported")
      for (const value of tokens(past.allergies)) priorAllergies.set(value, past.date);
  }
  for (const [name, rows] of groupRows(v.rx)) {
    if (rows.length > 1)
      notes.push(rows[0].name + "在草稿中出现 " + rows.length + " 次，请核对重复录入或炮制差别。");
    if (allergens.has(name)) notes.push(rows[0].name + "与已填过敏条目同名，请回查原记录。");
    else if (priorAllergies.has(name))
      notes.push(
        priorAllergies.get(name) +
          " 的既往病历曾列 " +
          rows[0].name +
          " 为过敏条目，本次草稿中再次出现，请核对两次记录。",
      );
    if (medicines.has(name)) notes.push(rows[0].name + "与已填当前用药同名，请复核是否重复。");
  }
  v.rx.forEach((r, i) => {
    if (
      !r.name.trim() ||
      !/^\d+(?:\.\d+)?$/.test(r.amount) ||
      !(Number(r.amount) > 0) ||
      !Number.isFinite(Number(r.amount)) ||
      !r.unit.trim()
    )
      notes.push("第 " + (i + 1) + " 行药名、正数用量或单位待核对。");
  });
  if (v.rx.length && (!v.intent.trim() || !v.usage.trim()))
    notes.push("方药调整理由或剂数、用法与疗程待补。");
  if (v.rx.length && !v.review.trim()) notes.push("尚未记录人工复核意见。");
  if (v.review.trim() && !v.reviewAuthor.trim()) notes.push("请注明本次复核意见的来源与角色。");
  return notes;
}
