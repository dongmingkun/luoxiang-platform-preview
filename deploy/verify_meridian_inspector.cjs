/* Browser regression checks for the 3D interactions on port 8020. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const base = process.env.TCM_TEST_URL || 'http://127.0.0.1:8020';
const out = process.env.TCM_TEST_OUT || path.resolve(__dirname, '../challenge_cup/evidence/meridian_inspector_2026-11-27');
const report = { base, consoleErrors: [], unavailable: [], checks: [] };

async function go(page, url, ready) {
  const response = await page.goto(base + url);
  assert.equal(response.status(), 200);
  await page.locator(ready).first().waitFor({ timeout: 45000 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), url);
}

async function selectFromIndex(page, name) {
  await page.getByRole('button', { name: '经脉索引', exact: true }).click();
  await page.locator('.meridian-info').getByRole('button', { name }).first().click();
}

async function clickProjection(page, type) {
  const projected = await page.evaluate(type => {
    const scene = window.__tcmScene;
    const inspector = scene.meridianInspector;
    const box = scene.renderer.domElement.getBoundingClientRect();
    const entry = scene.meridians.meridians.find(m => m.baseId === 'LU' && m.curve.getPointAt(0.5).x > 0);
    inspector.updateVisibility();
    const markers = scene.meridians.meridians.flatMap(m => m.acuGroup.children.filter(n => n.visible));
    function screen(pos) {
      const v = pos.clone().project(scene.camera);
      return {x:box.left+(1+v.x)*box.width/2, y:box.top+(1-v.y)*box.height/2};
    }
    const options = type === 'point' ? entry.acuGroup.children.filter(n=>n.visible).map(n=>n.position)
      : entry.curve.getSpacedPoints(120).slice(3,-3);
    for (const pos of options) {
      if (scene.bodySurface.occludes(scene.camera.position,pos)) continue;
      const {x,y}=screen(pos);
      if (markers.some(n=>{
        if (n.position===pos) return false;
        const p=screen(n.position);
        return Math.hypot(x-p.x,y-p.y)<12;
      })) continue;
      if (document.elementFromPoint(x, y) === scene.renderer.domElement) return { x, y };
    }
    return null;
  }, type);
  assert.ok(projected, 'a model mark is clickable in the viewport');
  await page.mouse.click(projected.x, projected.y);
}

function measureKidneyRoute(page) {
  return page.evaluate(async () => {
    const THREE = await import('/vendor/three.module.js');
    const scene = window.__yangqiScene;
    const route = scene.scene.getObjectByName('Lesson routes').children[0];
    const points = route.geometry.parameters.path.getSpacedPoints(80);
    const skin = scene.skin;
    const old = skin.material.side;
    skin.material.side = THREE.DoubleSide;
    const ray = new THREE.Raycaster();
    const directions = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)];
    const inside = points.filter(p => directions.some(direction => {
      ray.set(p, direction);
      const hits = ray.intersectObject(skin, false);
      // Coalesce nearby crossings from the model's paired skin shells in scene units.
      return hits.filter((hit, i) => !i || hit.distance - hits[i - 1].distance > 0.006).length % 2 === 1;
    })).length;
    skin.material.side = old;
    const organ = scene.organs.get('Kidneys'), attrs = organ.mesh.geometry.attributes.position;
    const vertex = new THREE.Vector3();
    let nearest = Infinity;
    for (let i=0;i<attrs.count;i++) nearest = Math.min(nearest, vertex.fromBufferAttribute(attrs,i).distanceTo(organ.anchor));
    return { samples: points.length, inside, footHeight: points[0].y, lowLegBend: points[15].z - points[0].z,
      kidneyAnchorVertexDistance: nearest, endToKidney: points.at(-1).distanceTo(organ.center) };
  });
}

async function run() {
  await fs.mkdir(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.TCM_CHROMIUM,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  try {
    const context = await browser.newContext({ viewport: { width: 718, height: 773 }, acceptDownloads: true });
    context.on('page', page => {
      page.on('pageerror', e => report.consoleErrors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
    });
    context.on('response', r => { if (r.status() >= 400) report.unavailable.push(r.url()); });
    const page = await context.newPage();
    await go(page, '/index.html?demo=1&case=kidneyYang', '#stage-ready.is-ready');
    await page.locator('#studio-menu').click();
    assert.equal(await page.locator('#studio-menu').getAttribute('aria-expanded'), 'true');
    await page.locator('#studio-nav').getByRole('link', { name: '阳气运行' }).waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#studio-menu').getAttribute('aria-expanded'), 'false');
    const before = await page.evaluate(() => window.__tcmScene.camera.position.toArray());
    await page.locator('#btn-rotate').click();
    await page.waitForFunction(old => window.__tcmScene.camera.position.distanceTo({
      x: old[0], y: old[1], z: old[2],
    }) > 0.06, before);
    await page.locator('#btn-rotate').click();
    assert.equal(await page.locator('#btn-rotate').getAttribute('aria-pressed'), 'false');
    await page.evaluate(() => window.__tcmScene.setCameraPreset('front', false));
    await clickProjection(page, 'meridian');
    await page.locator('.meridian-info:visible').waitFor();
    assert.match(await page.locator('.meridian-info .model-info-category').textContent(), /循行|穴位/);
    await selectFromIndex(page, /手太阴肺经.*左|手太阴肺经/);
    const initialGlow = await page.evaluate(() => window.__tcmScene.meridianInspector.glow.material.opacity);
    await page.waitForFunction(value => Math.abs(window.__tcmScene.meridianInspector.glow.material.opacity - value) > 0.14, initialGlow);
    await clickProjection(page, 'point');
    assert.match(await page.locator('.meridian-info .model-info-category').textContent(), /示范穴位/);
    await page.locator('.meridian-info').getByRole('button', { name: '返回经脉' }).click();
    await page.locator('.meridian-info').getByRole('button', { name: /尺泽/ }).click();
    assert.match(await page.locator('.meridian-info h3').textContent(), /尺泽 LU5/);
    await page.screenshot({ path: path.join(out, 'point-card-718.png') });
    await page.locator('.meridian-info').getByRole('button', { name: '关闭信息卡' }).click();
    await page.locator('#btn-ink').click();
    await page.locator('.stage-ink').scrollIntoViewIfNeeded();
    const ink = await page.locator('.stage-ink').boundingBox();
    await page.mouse.move(ink.x + ink.width * .52, ink.y + ink.height * .39);
    await page.mouse.down();
    await page.mouse.move(ink.x + ink.width * .64, ink.y + ink.height * .55, { steps: 8 });
    await page.mouse.up();
    await page.getByRole('button', { name: '文字', exact: true }).click();
    await page.locator('#ink-text').fill('课堂示范标记');
    await page.locator('.stage-ink').click({ position: { x: ink.width * .44, y: ink.height * .64 } });
    await page.locator('#studio-menu').click();
    await page.locator('#studio-nav').getByRole('link', { name: '阳气运行' }).click();
    await page.locator('#ink-dialog[open]').waitFor();
    await page.getByRole('button', { name: '继续编辑' }).click();
    assert.match(page.url(), /index\.html/);
    await page.screenshot({ path: path.join(out, 'notes-718.png'), fullPage: true });
    await page.locator('#studio-menu').click();
    await page.locator('#studio-nav').getByRole('link', { name: '阳气运行' }).click();
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name: '导出并离开' }).click();
    const download = await downloaded;
    const image = await fs.readFile(await download.path());
    assert.equal(image.subarray(1, 4).toString(), 'PNG');
    assert.ok(image.length > 12000, 'screenshot includes model background');
    await fs.writeFile(path.join(out, 'exported-note.png'), image);
    await page.waitForURL('**/yangqi.html');
    report.checks.push('718px drawer, camera orbit, canvas line, point card, glow, pen and text, navigation dialog and PNG');

    await page.setViewportSize({ width: 1196, height: 773 });
    await go(page, '/structure.html?defense=1', '#anatomy-labels button');
    await page.getByRole('button', { name: '聚焦支气管' }).click();
    await page.locator('.model-info-card:not(.meridian-info):visible').waitFor();
    assert.match(await page.locator('.model-info-card:not(.meridian-info) h3').textContent(), /支气管/);
    await page.screenshot({ path: path.join(out, 'structure-card-1196.png') });
    await page.locator('.model-info-card:not(.meridian-info)').getByRole('button', { name: '关闭信息卡' }).click();
    await page.locator('#atlas-meridians').check();
    await selectFromIndex(page, /肾经/);
    assert.match(await page.locator('.meridian-info h3').textContent(), /肾经/);
    report.checks.push('atlas organ zoom card and integrated-channel overlay');

    await go(page, '/dataset.html?demo=1&defense=1', '.meridian-index-toggle');
    assert.match(await page.locator('#defense-relay-bar').textContent(), /导入数据与核验/);
    await selectFromIndex(page, /膀胱经/);
    assert.match(await page.locator('.meridian-info h3').textContent(), /膀胱经/);
    await page.locator('#defense-relay-bar button.dr-station-dot').nth(3).click();
    await page.waitForURL('**/lab.html?**');
    assert.match(await page.locator('#defense-relay-bar').textContent(), /换位复点与讲评/);
    await page.goto(base+'/yangqi.html');
    await page.locator('#canvas-wrap[data-model=ready]').waitFor({ timeout: 45000 });
    await page.locator('#relation-map').getByRole('button', { name: '足少阴 → 肾' }).click();
    await page.locator('[data-camera=back]').click();
    const trace = await measureKidneyRoute(page);
    assert.equal(trace.inside, trace.samples, JSON.stringify(trace));
    assert.equal(trace.kidneyAnchorVertexDistance,0);
    assert.ok(trace.endToKidney<0.001,JSON.stringify(trace));
    assert.ok(Math.abs(trace.lowLegBend) > .025, JSON.stringify(trace));
    report.kidneyRoute = trace;
    await page.waitForFunction(() => {
      const scene=window.__yangqiScene;
      return !scene._cameraTween && scene.camera.position.z < -scene.modelHeight;
    });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(out, 'kidney-back-1196.png'), fullPage: true });
    if (await page.locator('#btn-sex-female').isEnabled()) {
      await page.locator('#btn-sex-female').click();
      await page.locator('#btn-sex-female[aria-pressed=true]').waitFor({ timeout: 45000 });
      assert.ok(await page.evaluate(() => window.__yangqiScene.bodySurface && window.__yangqiScene.scene.getObjectByName('Lesson routes').children.length === 3));
      report.femaleKidneyRoute = await measureKidneyRoute(page);
    } else {
      assert.match(await page.locator('[data-view-release]').textContent(), /女模(版本不符|文件缺失|无法读取)/);
    }
    report.checks.push('distinct defense stops, internal bend and checked live release state');

    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const [url, ready] of [['/index.html', '#stage-ready.is-ready'], ['/structure.html', '#anatomy-labels button'],
        ['/dataset.html?demo=1', '.meridian-index-toggle'], ['/yangqi.html', '#canvas-wrap[data-model=ready]']]) {
        await go(page, url, ready);
      }
    }
    report.checks.push('four Web 3D pages without horizontal overflow at 390px and 1280px');
    assert.deepEqual(report.consoleErrors, []);
    assert.deepEqual(report.unavailable, []);
    await context.close();
  } finally {
    await browser.close();
    await fs.writeFile(path.join(out, 'checks.json'), JSON.stringify(report, null, 2) + '\n');
  }
}
module.exports = { measureKidneyRoute };
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
