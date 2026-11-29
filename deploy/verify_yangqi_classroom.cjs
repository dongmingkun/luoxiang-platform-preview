/* Browser acceptance for the classroom and its platform entry points. */
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const { measureKidneyRoute } = require('./verify_meridian_inspector.cjs');

const base = process.env.TCM_TEST_URL || 'http://127.0.0.1:8020';
const out = process.env.TCM_TEST_OUT || path.resolve(__dirname, '../challenge_cup/evidence/yangqi_2026-11-27');
const pages = ['/', '/showcase.html', '/structure.html', '/yangqi.html', '/dataset.html',
  '/herbs.html', '/research.html', '/teacher.html', '/judge.html', '/lab.html', '/clinic.html'];
const report = { base, pages: {}, errors: [], failedRequests: [], writes: [], external: [], classroom: [] };

function observe(context) {
  context.on('page', page => {
    page.on('pageerror', error => report.errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') report.errors.push(message.text());
    });
  });
  context.on('response', response => {
    if (response.status() >= 400) report.failedRequests.push(`${response.status()} ${response.url()}`);
  });
  context.on('request', request => {
    if (!['GET', 'HEAD'].includes(request.method())) report.writes.push(request.method());
    if (new URL(request.url()).origin !== new URL(base).origin) report.external.push(request.url());
  });
}

async function noOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
}

async function followClassroom(browser, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  observe(context);
  const page = await context.newPage();
  await page.goto(base + '/yangqi.html');
  await page.locator('#canvas-wrap[data-model="ready"]').waitFor({ timeout: 45000 });
  assert.equal(await page.locator('#canvas-wrap canvas').count(), 1);
  assert.equal(await page.locator('#loading').isVisible(), false);
  assert.ok(await noOverflow(page), `${width}px initial layout`);
  async function sceneState() {
    return page.evaluate(() => {
      const scene = window.__yangqiScene;
      return {
        sex: scene.sex, phase: scene.dayNight, organs: scene.affectedOrgans,
        meridians: scene.affectedMeridians,
        routeMeshes: scene.scene.getObjectByName('Lesson routes').children.length,
      };
    });
  }
  assert.equal((await sceneState()).routeMeshes, 6);
  assert.match(await page.locator('#source-link').getAttribute('href'), /huang-di-nei-jing/);
  await page.locator('#quiz-choices').getByRole('button', { name: '心 → 肺', exact: true }).click();
  assert.equal(await page.locator('#quiz-result').getAttribute('data-correct'), 'false');
  assert.deepEqual((await sceneState()).organs, ['Kidneys']);
  await page.locator('#quiz-choices').getByRole('button', { name: '足少阴 → 肾', exact: true }).click();
  assert.equal(await page.locator('#quiz-result').getAttribute('data-correct'), 'true');
  await page.locator('#relation-map').getByRole('button', { name: '肾 → 心', exact: true }).click();
  const male = await sceneState();
  assert.deepEqual(male, { sex: 'male', phase: 'night', organs: ['Kidneys', 'Heart'], meridians: [], routeMeshes: 3 });
  assert.equal(await page.locator('#view-caption').textContent(), await page.locator('#step-title').textContent());
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(out, `wei-${width}.png`), fullPage: true });
  let female = null;
  if (await page.locator('#btn-sex-female').isEnabled()) {
    await page.locator('#btn-sex-female').click();
    await page.locator('#btn-sex-female[aria-pressed="true"]').waitFor({ timeout: 45000 });
    female = await sceneState();
    assert.deepEqual(female, { ...male, sex: 'female' });
  } else {
    assert.match(await page.locator('[data-view-release]').textContent(), /女模(版本不符|文件缺失|无法读取)/);
  }
  await page.locator('#lesson-switch').getByRole('button', { name: '脾胃升降' }).click();
  await page.locator('#relation-map').getByRole('button', { name: '胃主降' }).click();
  assert.deepEqual((await sceneState()).organs, ['Stomach']);
  assert.equal((await sceneState()).routeMeshes, 3);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(out, `pivot-${width}.png`), fullPage: true });
  await page.locator('#lesson-switch').getByRole('button', { name: '十二经配时' }).click();
  assert.match(await page.locator('#source-link').getAttribute('href'), /shidianguji/);
  assert.equal(await page.locator('#relation-map button').count(), 12);
  for (const [short, code] of [['戌', 'PC'], ['亥', 'TE'], ['子', 'GB'], ['丑', 'LR'], ['寅', 'LU']]) {
    await page.locator('#relation-map').getByRole('button', { name: short, exact: true }).click();
    assert.deepEqual((await sceneState()).meridians, [code]);
    assert.equal((await sceneState()).routeMeshes, 6); // Each side has a tube, direction arrow and endpoint.
  }
  await page.locator('#step-play').click();
  await page.waitForFunction(() => document.getElementById('step-count').textContent === '2 / 12');
  await page.locator('#step-play').click();
  assert.equal(await page.locator('#step-play').getAttribute('aria-pressed'), 'false');
  assert.ok(await noOverflow(page), `${width}px after interactions`);
  report.classroom.push({ width, male, female, verified: ['wrong and correct feedback', 'map and 3D sync', 'stomach descent', 'five corrected period mappings', 'continuous playback', 'no horizontal overflow'] });
  await context.close();
}

async function checkFemaleRelease(browser, directory) {
  const manifest = require('../model_manifest.json');
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  observe(context);
  const files = {};
  const release = await (await fetch(base+'/data/model-status.json')).json();
  for (const name of ['anatomy_female.glb', 'meridians_female.json']) {
    const assetPath = path.join(directory, name);
    const bytes = await fs.readFile(assetPath);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    assert.equal(sha256, manifest.files['web/assets/' + name].sha256, name);
    files[name] = sha256;
    release.files[name] = { expected:sha256, actual:sha256, status:'verified' };
    await context.route('**/assets/' + name + '*', route => route.fulfill({ path: assetPath }));
  }
  await context.route('**/data/model-status.json', route=>route.fulfill({json:release}));
  const page = await context.newPage();
  await page.goto(base + '/yangqi.html?lesson=pivot');
  await page.locator('#btn-sex-female').click({ timeout: 45000 });
  await page.locator('#btn-sex-female[aria-pressed="true"]').waitFor({ timeout: 45000 });
  await page.locator('#relation-map').getByRole('button', { name: '胃主降' }).click();
  const displayed = await page.evaluate(() => {
    const scene = window.__yangqiScene;
    return { sex: scene.sex, organs: scene.affectedOrgans, routes: scene.scene.getObjectByName('Lesson routes').children.length };
  });
  assert.deepEqual(displayed, { sex: 'female', organs: ['Stomach'], routes: 3 });
  report.femaleRelease = { files, displayed, method: 'Isolated request routing. Live preview files were untouched.' };
  await page.screenshot({ path: path.join(out, 'pivot-female-release-1280.png'), fullPage: true });
  await page.locator('#lesson-switch').getByRole('button',{name:'卫气昼夜'}).click();
  await page.locator('#relation-map').getByRole('button',{name:'足少阴 → 肾'}).click();
  report.femaleRelease.kidneyRoute = await measureKidneyRoute(page);
  assert.equal(report.femaleRelease.kidneyRoute.kidneyAnchorVertexDistance,0);
  assert.ok(report.femaleRelease.kidneyRoute.endToKidney<0.001);
  await context.close();
}

async function run() {
  await fs.mkdir(out, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.TCM_CHROMIUM,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  report.browser = browser.version();
  try {
    for (const width of [1280, 390]) {
      await followClassroom(browser, width);
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      observe(context);
      for (const route of pages) {
        const page = await context.newPage();
        const response = await page.goto(base + route);
        await page.waitForLoadState('networkidle');
        assert.equal(response.status(), 200, route);
        assert.ok(await noOverflow(page), `${route} at ${width}px`);
        if (route==='/judge.html') {
          await page.locator('#local-reports:visible').waitFor();
          const records=await page.locator('#local-reports a').evaluateAll(async links=>{
            const result={};
            for (const link of links) {
              const r=await fetch(link.href);
              if (!r.ok) throw new Error('Report unavailable: '+link.dataset.report);
              const data=await r.json();
              result[link.dataset.report]=data.passed===true || Boolean(data.yangqi?.pages) || Boolean(data.device?.renderer && data.runs.length);
            }
            return result;
          });
          assert.deepEqual(records,{checks:true,regression:true,graphics:true});
          report.judgeReports=Object.keys(records);
        }
        (report.pages[route] ||= {})[width] = response.status();
        await page.close();
      }
      await context.close();
    }
    const degraded = await browser.newContext();
    observe(degraded);
    await degraded.route('**/anatomy_male.glb*', route => route.fulfill({ body: 'unreadable model' }));
    const page = await degraded.newPage();
    await page.goto(base + '/yangqi.html?lesson=pivot');
    await page.locator('#canvas-wrap[data-model="unavailable"]').waitFor();
    await page.locator('#quiz-choices').getByRole('button', { name: '脾升、胃降' }).click();
    assert.equal(await page.locator('#quiz-result').getAttribute('data-correct'), 'true');
    report.degraded = 'Unreadable GLB: source, relations and quiz available';
    await degraded.close();
    if (process.env.TCM_TEST_FEMALE_ASSETS) {
      await checkFemaleRelease(browser, process.env.TCM_TEST_FEMALE_ASSETS);
    }
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.failedRequests, []);
    assert.deepEqual(report.writes, []);
    assert.deepEqual(report.external, []);
  } finally {
    await browser.close();
    await fs.writeFile(path.join(out, 'checks.json'), JSON.stringify(report, null, 2) + '\n');
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
