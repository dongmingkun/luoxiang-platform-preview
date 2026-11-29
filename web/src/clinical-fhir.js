import { SCHEMA, blankVisit, readRecord, validDate } from "./clinical-record.js";

const label = (code) =>
  code?.text || code?.coding?.find((c) => c.display)?.display || code?.coding?.[0]?.code || "";
const hasCode = (field, code) => field?.coding?.some((c) => c.code === code);
function observation(r) {
  const v = r.valueQuantity;
  const value =
    v?.value != null
      ? [v.comparator, v.value, v.unit || v.code].filter((x) => x != null && x !== "").join(" ")
      : (r.valueString ??
        (typeof r.valueBoolean === "boolean" ? String(r.valueBoolean) : label(r.valueCodeableConcept)));
  return label(r.code) && value !== "" && value != null ? label(r.code) + "　" + value : "";
}
// Only local references in this Bundle are eligible. Never resolve a URL over the network.
export function readFhir(bundle) {
  if (
    !["collection", "document", "searchset"].includes(bundle.type) ||
    !Array.isArray(bundle.entry) ||
    bundle.entry.length > 4000
  )
    throw new Error("支持单人 R4 collection、document 或 searchset Bundle，请核对文件。");
  const map = new Map(),
    items = bundle.entry.map((e) => e?.resource).filter(Boolean);
  for (const e of bundle.entry) {
    const r = e?.resource;
    if (!r) continue;
    for (const key of [r.id && r.resourceType + "/" + r.id, e.fullUrl].filter(Boolean)) {
      if (map.has(key) && map.get(key) !== r) throw new Error("Bundle 中有冲突的资源编号，无法核对归属。");
      map.set(key, r);
    }
  }
  const patients = items.filter((r) => r.resourceType === "Patient");
  if (patients.length !== 1) throw new Error("请选择只含一名 Patient 的 Bundle，避免混入其他患者的资料。");
  const patient = patients[0],
    lookup = (ref) => map.get(ref?.reference),
    visits = new Map();
  let skipped = 0,
    imported = 0;
  for (const e of items.filter((r) => r.resourceType === "Encounter")) {
    const date = e.period?.start?.slice(0, 10);
    if (
      lookup(e.subject) !== patient ||
      !["in-progress", "finished", "onleave"].includes(e.status) ||
      !validDate(date)
    ) {
      skipped++;
      continue;
    }
    const v = blankVisit(date);
    v.source = "FHIR R4 · Encounter 就诊起始日期";
    v.chief = (e.reasonCode || []).map(label).filter(Boolean).join("；");
    visits.set(e, v);
    imported++;
  }
  if (!visits.size) throw new Error("没有可归属于该患者、带有效起始日期的就诊记录。");
  const external = [];
  for (const r of items) {
    if (["Patient", "Encounter"].includes(r.resourceType)) continue;
    if (!["Observation", "Condition", "AllergyIntolerance", "MedicationStatement"].includes(r.resourceType)) {
      skipped++;
      continue;
    }
    if (lookup(r.subject || r.patient) !== patient) {
      skipped++;
      continue;
    }
    const ref = r.encounter || r.context,
      visit = ref && visits.get(lookup(ref));
    if (ref && !visit) {
      skipped++;
      continue;
    }
    let desc = "",
      date = "";
    if (r.resourceType === "Observation" && ["final", "amended", "corrected"].includes(r.status)) {
      const result = observation(r);
      if (result) desc = "检查记录 · " + result;
      date = r.effectiveDateTime || r.effectivePeriod?.start || r.issued;
    }
    if (
      r.resourceType === "Condition" &&
      !hasCode(r.verificationStatus, "entered-in-error") &&
      !hasCode(r.verificationStatus, "refuted") &&
      label(r.code)
    ) {
      desc = "原病历问题 · " + label(r.code) + "（" + (label(r.verificationStatus) || "核实状态未载") + "）";
      date = r.recordedDate;
    }
    if (
      r.resourceType === "AllergyIntolerance" &&
      !hasCode(r.verificationStatus, "entered-in-error") &&
      !hasCode(r.verificationStatus, "refuted") &&
      label(r.code)
    ) {
      desc =
        "过敏记录 · " +
        label(r.code) +
        "（" +
        (label(r.clinicalStatus) || "临床状态未载") +
        " / " +
        (label(r.verificationStatus) || "核实状态未载") +
        "）";
      date = r.recordedDate;
    }
    if (r.resourceType === "MedicationStatement" && r.status === "active") {
      const medication = lookup(r.medicationReference);
      const name =
        label(r.medicationCodeableConcept) ||
        (medication?.resourceType === "Medication" ? label(medication.code) : "");
      if (name) desc = "用药陈述 · " + name + "（记录状态 active）";
      date = r.dateAsserted || r.effectiveDateTime || r.effectivePeriod?.start;
    }
    if (!desc) {
      skipped++;
      continue;
    }
    const line =
      (typeof date === "string" && validDate(date.slice(0, 10)) ? date.slice(0, 10) : "日期未载") +
      "　" +
      desc;
    if (visit) visit.findings = [visit.findings, line].filter(Boolean).join("\n");
    else external.push(line);
    imported++;
  }
  const record = readRecord({
    schema: SCHEMA,
    alias: "外部导入病例",
    external: external.join("\n"),
    visits: [...visits.values()],
  });
  return {
    record,
    note:
      "已读取 " +
      visits.size +
      " 次就诊，共 " +
      imported +
      " 条记录；另有 " +
      skipped +
      " 条未纳入。外院过敏和用药条目保留原状态，须逐项核实后录入本次记录。",
  };
}
