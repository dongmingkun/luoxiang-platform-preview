/* All health records in this acceptance run are synthetic and kept in memory. */
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");
const base = process.env.TCM_TEST_URL || "http://127.0.0.1:8020";
const out =
  process.env.TCM_TEST_OUT || path.join(__dirname, "../challenge_cup/evidence/clinical_demo_2026-11-28");
const report = { base, checks: [], errors: [], http: [], external: [], writes: [] };
const match = (page, sel, part) =>
  page.waitForFunction(([s, t]) => document.querySelector(s)?.textContent.includes(t), [sel, part]);
async function noOverflow(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), page.url());
}
const fixture = (name, data) => ({
  name,
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify(data)),
});
async function save(page, control) {
  const action = page.waitForEvent("download");
  await page.locator(control).click();
  return fs.readFile(await (await action).path(), "utf8");
}
function bundle() {
  const patient = {
    resourceType: "Patient",
    id: "p",
    name: [{ text: "QA-NAME-MUST-NOT-IMPORT" }],
    identifier: [{ value: "QA-ID-MUST-NOT-IMPORT" }],
  };
  const subject = { reference: "urn:uuid:p" },
    encounter = { reference: "Encounter/e" };
  return {
    resourceType: "Bundle",
    type: "collection",
    entry: [
      patient,
      {
        resourceType: "Encounter",
        id: "e",
        subject,
        status: "finished",
        period: { start: "2026-03-07" },
        reasonCode: [{ text: "测试主诉" }],
      },
      {
        resourceType: "Observation",
        id: "o",
        subject,
        encounter,
        status: "final",
        code: { text: "课堂测试项" },
        valueQuantity: { value: 3, unit: "测试单位" },
      },
      {
        resourceType: "Observation",
        id: "o2",
        subject: { reference: "Patient/foreign" },
        encounter,
        status: "final",
        code: { text: "FORBIDDEN-OTHER" },
        valueString: "x",
      },
      {
        resourceType: "MedicationStatement",
        subject,
        status: "active",
        medicationCodeableConcept: { text: "测试既往用药" },
      },
      {
        resourceType: "Condition",
        subject,
        encounter,
        code: { text: "原始病历问题" },
        verificationStatus: { coding: [{ code: "confirmed" }] },
      },
      {
        resourceType: "AllergyIntolerance",
        patient: subject,
        code: { text: "测试过敏物" },
        verificationStatus: { coding: [{ code: "unconfirmed" }] },
      },
      {
        resourceType: "MedicationRequest",
        subject,
        medicationCodeableConcept: { text: "FORBIDDEN-AUTO-RX" },
      },
    ].map((r) => (r === patient ? { fullUrl: "urn:uuid:p", resource: r } : { resource: r })),
  };
}
async function clinical(page) {
  await page.goto(base + "/clinic.html");
  await match(page, "#visit-title", "2026-10-26");
  assert.equal(await page.locator("#visit-list button").count(), 2);
  const all = await page.locator("#clinical-compare tr").count();
  await page.locator("#changed-only").check();
  assert.ok((await page.locator("#clinical-compare tr").count()) < all);
  await page.locator("#changed-only").uncheck();
  await noOverflow(page);
  await page.screenshot({ path: path.join(out, "history-1280.png") });
  await page.locator("[data-pane=rx]").click();
  await match(page, "#drug-changes", "有调整");
  assert.match(await page.locator("#drug-changes").textContent(), /白术/);
  assert.ok(await page.locator("#copy-old").isDisabled());
  await page.locator("#add-visit").click();
  await page.locator("#clinical-chief").fill("QA-复诊");
  await page.locator("#clinical-source").fill("QA-模拟课堂");
  await page.locator("#clinical-date").fill("2026-11-20");
  await page.locator("#clinical-date").press("Tab");
  await page.locator("#clinical-allergyState").selectOption("reported");
  await page.locator("#clinical-allergies").fill("陈皮、测试名");
  await page.locator("#clinical-medicines").fill("白术");
  await page.locator("#finish-edit").click();
  await match(page, "#clinical-compare", "QA-复诊");
  await page.locator("[data-pane=rx]").click();
  await page.locator("#copy-old").click();
  assert.equal(await page.locator(".drug-row").count(), 2);
  await page.locator("#add-herb").click();
  await page.locator("[data-drug=name]").last().fill("陈皮");
  await page.locator("[data-drug=amount]").last().fill("3");
  await page.locator("#add-herb").click();
  await page.locator("[data-drug=name]").last().fill("薄荷");
  await page.locator("#clinical-intent").fill("测试药味变更理由");
  assert.equal(
    await page.locator(".drug-tools a").first().getAttribute("href"),
    "herbs.html?q=" + encodeURIComponent("陈皮"),
  );
  await page.locator("[data-pane=handover]").click();
  for (const term of ["重复", "过敏条目同名", "当前用药同名", "既往病历曾列 薄荷", "正数用量", "人工复核"])
    await match(page, "#review-items", term);
  await page.locator("#clinical-review").fill("模拟复核意见");
  await match(page, "#review-items", "来源与角色");
  await page.locator("#clinical-reviewAuthor").fill("模拟带教药师");
  const handoff = await save(page, "#export-summary");
  assert.match(handoff, /模拟复核意见/);
  assert.match(handoff, /测试药味变更理由/);
  const raw = JSON.parse(await save(page, "#export-case"));
  assert.equal(raw.visits.length, 3);
  await page.locator("#new-case").click();
  await page.locator("#record-file").setInputFiles(fixture("saved.json", raw));
  await match(page, "#clinic-status", "已恢复");
  assert.deepEqual(JSON.parse(await save(page, "#export-case")), raw);
  const bad = structuredClone(raw);
  bad.visits[0].date = "2026-02-30";
  await page.locator("#record-file").setInputFiles(fixture("bad.json", bad));
  await match(page, "#clinic-status", "无效");
  assert.equal(await page.locator("#visit-list button").count(), 3);
  const fhir = bundle();
  const multiple = structuredClone(fhir);
  multiple.entry.push({ resource: { resourceType: "Patient", id: "p2" } });
  await page.locator("#record-file").setInputFiles(fixture("multiple.json", multiple));
  await match(page, "#clinic-status", "一名 Patient");
  assert.equal(await page.locator("#visit-list button").count(), 3);
  await page.locator("#record-file").setInputFiles(fixture("fhir.json", fhir));
  await match(page, "#clinic-status", "1 次就诊");
  const safe = JSON.parse(await save(page, "#export-case"));
  assert.equal(safe.visits[0].date, "2026-03-07");
  assert.equal(safe.visits[0].rx.length, 0);
  assert.equal(safe.visits[0].allergyState, "unknown");
  assert.match(safe.visits[0].findings, /课堂测试项　3 测试单位/);
  assert.match(safe.visits[0].findings, /原始病历问题/);
  assert.match(safe.external, /测试既往用药/);
  assert.match(safe.external, /unconfirmed/);
  assert.doesNotMatch(JSON.stringify(safe), /QA-NAME|QA-ID|FORBIDDEN/);
  assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
  await page.locator("#load-sample").click();
  await page.setViewportSize({ width: 390, height: 844 });
  for (const pane of ["chart", "rx", "handover"]) {
    await page.locator('[data-pane="' + pane + '"]').click();
    await noOverflow(page);
  }
  await page.setViewportSize({ width: 718, height: 773 });
  await page.locator("[data-pane=rx]").click();
  await page.locator(".chart-work").scrollIntoViewIfNeeded();
  await noOverflow(page);
  await page.locator(".chart-work").screenshot({ path: path.join(out, "prescription-718.png") });
  report.checks.push(
    "Three dated visits, prior comparison, explicitly carried prescription with duplicate/allergy/current medicine checks, handoff text, native file round trip, invalid file retains current chart, confirmed local-only browser storage",
    "Single-patient FHIR R4 excerpt with scoped encounter, patient-wide notes, retained verification statuses, multi-patient and mismatched-reference protections, original patient identifiers excluded",
    "Clinic chart, Rx and handoff panes at 390, 718 and 1280 CSS pixels",
  );
}
async function teaching(page) {
  await page.setViewportSize({ width: 718, height: 773 });
  await page.goto(base + "/lab.html?material=LU9#source-library");
  await page.locator("#lab-canvas[data-ready=yes]").waitFor({ timeout: 90000 });
  await match(page, "#library-detail", "太渊");
  await page.getByRole("button", { name: "用于本次示教" }).click();
  await page.locator(".lab-canvas.points-view [data-tag=source]:visible").waitFor();
  await match(page, "[data-tag=source]", "太渊 LU9");
  assert.ok(await page.locator("#body-locator").isVisible());
  const pin = await page.locator("[data-leader=source] circle").evaluate((el) => {
    const panel = document.querySelector("#lab-canvas");
    return [+el.getAttribute("cx") / panel.clientWidth, +el.getAttribute("cy") / panel.clientHeight];
  });
  assert.ok(pin.every((n) => Math.abs(n - 0.5) < 0.1));
  report.wristNormalized = pin;
  await page.locator(".model-stage").screenshot({ path: path.join(out, "wrist-718.png") });
  if (process.env.TCM_CAPTURE_HERO)
    await page
      .locator("#lab-canvas")
      .screenshot({ path: process.env.TCM_CAPTURE_HERO, type: "jpeg", quality: 90 });
  const library = page.locator("#source-library summary");
  await library.click();
  await page.locator("#library-query").fill("");
  await page.locator('[data-kind="解剖"]').click();
  await page.getByRole("button", { name: /肘、前臂与桡尺骨/ }).click();
  await page.getByRole("button", { name: "素材全部演示", exact: true }).click();
  await match(page, "#deck-counter", "1 / 2");
  await match(page, "#feature-title", "LU5");
  assert.equal(await page.locator("#deck-toggle").getAttribute("aria-pressed"), "false");
  assert.equal(await page.locator("#bone-reference").getAttribute("aria-pressed"), "true");
  await page.locator("#bone-reference").click();
  assert.ok(await page.locator("#lab-canvas.points-view").isVisible());
  await page.locator("#bone-reference").click();
  await page.locator(".model-stage").screenshot({ path: path.join(out, "elbow-deck-718.png") });
  await page.locator("#deck-next").click();
  await match(page, "#feature-title", "SI8");
  assert.equal(await page.locator("#deck-toggle").textContent(), "从头重播");
  await page.locator("#deck-prev").click();
  assert.equal(await page.locator("#deck-toggle").textContent(), "继续连播");
  await page.locator("[data-sex=female]").click();
  await page.locator("[data-sex=female][aria-pressed=true]").waitFor({ timeout: 90000 });
  await match(page, "#feature-title", "LU5");
  await page.locator("#present-large").click();
  assert.ok(await page.locator(".model-stage.is-projecting").isVisible());
  await noOverflow(page);
  await page.keyboard.press("Escape");
  await page.locator("#deck-end").click();
  await page.locator("#begin-practice").click();
  for (const id of ["body-locator", "source-library", "lesson-strip", "demo-deck"])
    assert.ok(await page.locator("#" + id).isHidden());
  assert.ok(await page.locator("[data-tag=source]").isHidden());
  await page.locator("#cancel-practice").click();
  await library.click();
  await page.locator('[data-kind="经穴"]').click();
  await page.locator("#play-matches").click();
  await match(page, "#deck-counter", "1 / 361");
  for (let i = 1; i < 9; i++) await page.locator("#deck-next").click();
  await match(page, "#deck-source", "素材 9 / 361");
  await page.locator("#deck-end").click();
  await library.click();
  await page.locator('[data-kind="经典"]').click();
  await page.getByRole("button", { name: /脾胃升降 经典/ }).click();
  await page.getByRole("button", { name: "素材全部演示", exact: true }).click();
  await match(page, "#deck-counter", "1 / 2");
  await page.locator("#deck-next").click();
  await match(page, "#model-title", "胃主降");
  assert.ok(await page.locator("#begin-practice").isDisabled());
  await page.locator("#deck-end").click();
  await library.click();
  await page.locator("#library-query").fill("QA-EMPTY-CATALOG");
  assert.ok(await page.locator("#play-matches").isDisabled());
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.locator("#library-query").fill("");
  await page.locator('[data-kind="解剖"]').click();
  await page.locator('[data-id="bone-LU5"]').click();
  await page.locator(".material-play").click();
  await match(page, "#deck-counter", "1 / 2");
  assert.equal(await page.locator("#deck-toggle").getAttribute("aria-pressed"), "true");
  await match(page, "#deck-counter", "2 / 2");
  assert.ok(await page.locator("#deck-next").isDisabled());
  report.checks.push(
    "LU9 centered and enlarged with whole-body locator; named LU5 / SI8 slide deck, back / next / replay state, male-female continuity, expand and Escape, no hint in student practice, full 361-result queue, classic lesson stages and empty search",
  );
}
async function mainFlow(page) {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(base + "/index.html?demo=1");
  await page.waitForFunction(() => window.__tcmScene?.meridians?.meridians.length);
  await page.locator("#tab-layers").click();
  await page.locator("#panel-layers .flow-settings summary").click();
  await page.locator("[data-flow=width]").selectOption("1.85");
  report.mainMotion = await page.evaluate(() => {
    const system = window.__tcmScene.meridians,
      route = system.meridians[0],
      speed = document.querySelector("[data-flow=speed]");
    const advance = (value) => {
      speed.value = value;
      speed.dispatchEvent(new Event("change"));
      const before = route.phase;
      system.tick(1, 0.035);
      return route.phase - before;
    };
    const slow = advance("0.5"),
      fast = advance("2"),
      radius = route.mesh.geometry.parameters.radius;
    return { fastSlow: fast / slow, wide: (radius + route.material.uniforms.uRadiusOffset.value) / radius };
  });
  assert.ok(Math.abs(report.mainMotion.fastSlow - 4) < 0.001);
  assert.ok(Math.abs(report.mainMotion.wide - 1.85) < 0.001);
  await page.locator("#btn-sex-female").click();
  await page.waitForFunction(() => window.__tcmScene.sex === "female");
  await page.waitForFunction(
    () => !document.querySelector("#btn-sex-female").disabled && window.__tcmScene.meridians.flowSpeed === 2,
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.ok(
    await page.evaluate(() => {
      const system = window.__tcmScene.meridians,
        route = system.meridians[0],
        before = route.phase;
      system.tick(1, 0.035);
      return (
        route.phase === before &&
        Math.abs(route.material.uniforms.uRadiusOffset.value / route.mesh.geometry.parameters.radius - 0.85) <
          0.00001
      );
    }),
  );
  report.checks.push(
    "Actual 3D workbench speed and width multipliers, retained on female model, stationary meridian phase for reduced motion",
  );
}
async function flows(page) {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(base + "/yangqi.html");
  await page.locator("#canvas-wrap[data-model=ready]").waitFor({ timeout: 90000 });
  await page.locator("#lesson-switch").getByRole("button", { name: "十二经配时" }).click();
  await page.locator("[data-flow=speed]").selectOption("2");
  await page.locator("[data-flow=width]").selectOption("1.85");
  report.motion = await page.evaluate(() => {
    const s = window.__yangqiScene,
      group = s.scene.getObjectByName("Lesson routes"),
      u = group.children[0].material.uniforms;
    function set(key, value) {
      const el = document.querySelector("[data-flow=" + key + "]");
      el.value = value;
      el.dispatchEvent(new Event("change"));
    }
    function advance(speed) {
      set("speed", speed);
      const before = u.cursor.value;
      s.onFrame(0.12);
      return ((u.cursor.value - before) / 0.95 + 1) % 1;
    }
    s.onFrame(0);
    const fast = advance("2"),
      slow = advance("0.5"),
      wide = u.radiusOffset.value;
    set("width", "0.65");
    s.onFrame(0);
    const thin = u.radiusOffset.value;
    const radius = group.children[0].geometry.parameters.radius;
    return {
      fastSlow: fast / slow,
      wideThin: (radius + wide) / (radius + thin),
      parts: group.children.length,
      skin: s.visualMode,
      selected: s.affectedMeridians[0],
    };
  });
  assert.ok(Math.abs(report.motion.fastSlow - 4) < 0.001);
  assert.ok(Math.abs(report.motion.wideThin - 1.85 / 0.65) < 0.001);
  assert.equal(report.motion.parts, 6);
  assert.equal(report.motion.skin, "points");
  assert.equal(report.motion.selected, "LU");
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.ok(
    await page.evaluate(() => {
      const s = window.__yangqiScene,
        u = s.scene.getObjectByName("Lesson routes").children[0].material.uniforms;
      s.onFrame(0.1);
      const v = u.cursor.value;
      s.onFrame(0.5);
      return u.cursor.value === v;
    }),
  );
  await page.locator("[data-flow=width]").selectOption("1.85");
  await page.locator(".classroom-view").screenshot({ path: path.join(out, "flow-718.png") });
  report.checks.push(
    "Actual lesson shader and cursor at matched dt, reduced-motion stationary direction, only two active surface curves in selected clock step",
  );
}
(async () => {
  await fs.mkdir(out, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.TCM_CHROMIUM,
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  });
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 830 },
    acceptDownloads: true,
    reducedMotion: "reduce",
  });
  ctx.on("request", (r) => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== new URL(base).origin)
      report.external.push(r.url());
    if (!["GET", "HEAD"].includes(r.method())) report.writes.push(r.method());
  });
  ctx.on("response", (r) => {
    if (r.status() >= 400) report.http.push([r.status(), r.url()]);
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => report.errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") report.errors.push(m.text());
  });
  page.on("dialog", (d) => d.accept());
  try {
    report.browser = browser.version();
    await clinical(page);
    await teaching(page);
    await flows(page);
    await mainFlow(page);
    for (const key of ["errors", "http", "external", "writes"]) assert.deepEqual(report[key], [], key);
    report.passed = true;
  } finally {
    await browser.close();
    await fs.writeFile(path.join(out, "checks.json"), JSON.stringify(report, null, 2) + "\n");
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
