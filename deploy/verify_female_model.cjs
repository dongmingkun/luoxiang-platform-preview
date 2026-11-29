/* Run with Playwright and the locally integrated preview on 8020. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const { measureKidneyRoute } = require('./verify_meridian_inspector.cjs');

const base = process.env.TCM_TEST_URL || 'http://127.0.0.1:8020';
const out = process.env.TCM_TEST_OUT || path.resolve(__dirname, '../challenge_cup/evidence/female_model_2026-11-27');
const checks = { preview: base, pages: {}, consoleErrors: [], failedResponses: [] };

async function sex(page, value, selector = '#btn-sex-') {
  const button = page.locator(selector === '#btn-sex-' ? selector + value : `[data-sex="${value}"]`);
  await button.click();
  await page.locator(`html[data-loaded-model="${value}"]`).waitFor();
  await page.waitForFunction(b => b.getAttribute('aria-pressed') === 'true', await button.elementHandle());
}

async function atlasSex(page, value) {
  await page.selectOption('#integrated-sex', value);
  await page.locator(`html[data-loaded-model="${value}"]`).waitFor();
}

async function pick(page, route, point) {
  await page.getByRole('button', { name: '经脉索引', exact: true }).click();
  const card = page.locator('.meridian-info');
  await card.getByRole('button', { name: route }).first().click();
  await card.getByRole('button', { name: point }).first().click();
}

async function sceneSnapshot(page) {
  return page.evaluate(() => {
    const s = window.__tcmScene || window.__datasetScene;
    return { height: s.modelHeight, organs: [...s.organs.keys()].sort(), layers: s.layers,
      routes: s.meridians.meridians.map(e => [e.id, e.acuGroup.children.map(n => n.userData.acupointName)]),
      selection: s.meridianInspector.selection, position: s.meridianInspector.glow?.position.toArray() };
  });
}

async function run() {
  await fs.mkdir(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.TCM_CHROMIUM,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  try {
    checks.browser = browser.version();
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
    page.setDefaultTimeout(60000);
    page.on('console', msg => { if (msg.type() === 'error') checks.consoleErrors.push(msg.text()); });
    page.on('pageerror', e => checks.consoleErrors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) checks.failedResponses.push([r.status(), r.url()]); });
    const release = await (await page.request.get(base + '/data/model-status.json')).json();
    assert.equal(release.mode, 'local');
    assert.equal(Object.keys(release.files).length, 4);
    for (const f of Object.values(release.files)) assert.equal(f.status, 'verified');
    checks.files = Object.fromEntries(Object.entries(release.files).map(([k, v]) => [k, v.actual]));

    await page.goto(base + '/index.html');
    await page.locator('#stage-ready.is-ready').waitFor();
    await pick(page, /肺经.*左/, /LU/);
    const male = await sceneSnapshot(page);
    await sex(page, 'female');
    const female = await sceneSnapshot(page);
    assert.equal(female.organs.length, 14);
    assert.equal(female.routes.length, 26);
    assert.deepEqual(female.organs, male.organs);
    assert.deepEqual(female.routes, male.routes);
    assert.deepEqual(female.layers, male.layers);
    assert.deepEqual(female.selection, male.selection);
    assert.equal(female.selection.id, 'LU_L');
    assert.notDeepEqual(female.position, male.position);
    assert.ok(Math.abs(female.height - 1.595) < .003);
    await page.screenshot({ path: path.join(out, 'female-point.png') });
    await sex(page, 'male');
    assert.deepEqual((await sceneSnapshot(page)).selection, male.selection);
    checks.pages.index = { femaleHeightM: female.height, organCount: female.organs.length,
      routeCount: female.routes.length, routePointInstances: female.routes.flatMap(row => row[1]).length,
      selectedPoint: female.selection, malePositionM: male.position, femalePositionM: female.position };

    await page.goto(base + '/structure.html');
    await page.locator('#anatomy-labels button').first().waitFor();
    await page.locator('#show-skin').uncheck();
    await page.locator('#organ-list button').filter({ has: page.getByText('Lungs', { exact: true }) }).click();
    await atlasSex(page, 'female');
    await page.locator('#model-badge').filter({ hasText: '女性' }).waitFor();
    assert.match(await page.locator('#selected-name').innerText(), /肺/);
    assert.equal(await page.locator('#show-skin').isChecked(), false);
    assert.equal(await page.locator('#show-skeleton').isChecked(), true);
    await page.screenshot({ path: path.join(out, 'female-lungs.png') });
    await page.locator('#clear-selection').click();
    await page.locator('#atlas-meridians').check();
    await pick(page, /任脉/, /中脘 CV12/);
    await atlasSex(page, 'male');
    await page.locator('.meridian-info h3').filter({ hasText: '中脘 CV12' }).waitFor();
    assert.ok(await page.locator('#atlas-meridians').isChecked());
    checks.pages.structure = { organ: '肺', skinVisible: false, skeletonVisible: true, restoredPoint: '中脘 CV12' };

    await page.goto(base + '/dataset.html?demo=1');
    await page.locator('.meridian-index-toggle:visible').waitFor();
    await pick(page, /任脉/, /关元 CV4/);
    await sex(page, 'female');
    const dataset = await sceneSnapshot(page);
    assert.equal(dataset.selection.point, '关元 CV4');
    checks.pages.dataset = { selection: dataset.selection, routeCount: dataset.routes.length };

    await page.goto(base + '/yangqi.html');
    await page.locator('#canvas-wrap[data-model=ready]').waitFor();
    await page.locator('#relation-map').getByRole('button', { name: '足少阴 → 肾' }).click();
    await sex(page, 'female');
    const trace = await measureKidneyRoute(page);
    assert.equal(trace.inside, trace.samples);
    assert.ok(trace.endToKidney < .001);
    checks.pages.yangqi = trace;

    await page.goto(base + '/lab.html');
    await page.locator('#lab-canvas[data-ready=yes]').waitFor();
    await sex(page, 'female', '[data-sex]');
    await page.locator('#prep-tools summary').click();
    const download = page.waitForEvent('download');
    await page.locator('#export-plan').click();
    const plan = JSON.parse(await fs.readFile(await (await download).path(), 'utf8'));
    assert.equal(plan.sex, 'female');
    assert.equal(plan.fingerprint, [checks.files['anatomy_female.glb'], checks.files['meridians_female.json']].join('/'));
    checks.pages.lab = { sex: plan.sex, planFingerprint: plan.fingerprint };
    assert.deepEqual(checks.consoleErrors, []);
    assert.deepEqual(checks.failedResponses, []);
  } finally {
    await browser.close();
    await fs.writeFile(path.join(out, 'checks.json'), JSON.stringify(checks, null, 2) + '\n');
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
