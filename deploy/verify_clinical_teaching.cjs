/* Exercises the lesson with browser gestures. Generated records are QA fixtures only. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const base = process.env.TCM_TEST_URL || 'http://127.0.0.1:8020';
const out = process.env.TCM_TEST_OUT || path.join(__dirname,'../challenge_cup/evidence/clinical_teaching_2026-11-27');
const report = { base, checks:[], consoleErrors:[], httpErrors:[], external:[], writes:[], viewports:{} };

async function contextFor(browser,width,height) {
  const ctx=await browser.newContext({viewport:{width,height}, acceptDownloads:true,reducedMotion:'reduce'});
  ctx.on('page', page=>{
    page.on('pageerror', e=>report.consoleErrors.push(e.message));
    page.on('console', m=>{if(m.type()==='error') report.consoleErrors.push(m.text());});
  });
  ctx.on('request',r=>{
    if(/^https?:/.test(r.url()) && !r.url().startsWith(base+'/')) report.external.push(r.url());
    if(!['GET','HEAD'].includes(r.method())) report.writes.push(r.method());
  });
  ctx.on('response',r=>{if(r.status()>=400) report.httpErrors.push(r.status()+' '+r.url());});
  return ctx;
}
async function download(page,button) {
  const event=page.waitForEvent('download');
  await page.locator(button).click();
  return fs.readFile(await (await event).path(),'utf8');
}
async function point(page,relativeY) {
  const canvas=page.locator('#lab-canvas canvas');
  const box=await canvas.boundingBox();
  await canvas.click({position:{x:box.width/2,y:box.height*relativeY}});
}
const fixture=(name,data)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
async function waitText(page,id,part) {
  await page.waitForFunction(([id,part])=>document.querySelector(id)?.textContent.includes(part),[id,part]);
}
async function checkNoOverflow(page) {
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow at '+page.url());
}

async function exercise(browser,width,height) {
  const ctx=await contextFor(browser,width,height), page=await ctx.newPage();
  try {
    await page.goto(base+'/showcase.html');
    await waitText(page,'#stat-herbs','50,854');
    assert.equal(+(await page.locator('#stat-tools').textContent()),await page.locator('.show-module').count());
    const n=+(await page.locator('#stat-points').textContent());
    await page.locator('a:has(#stat-points)').click();
    await page.locator('#source-library[open]').waitFor();
    await waitText(page,'#library-count','条素材');
    await page.locator('.library-filters [data-kind="经穴"]').click();
    assert.equal(await page.locator('#library-count').textContent(),n+' 条素材');
    assert.equal(n,361);
    const response=await page.goto(base+'/lab.html');
    assert.equal(response.status(),200);
    await page.locator('#lab-canvas[data-ready=yes]').waitFor({timeout:60000});
    const availability=await page.evaluate(()=>performance.now());
    const frameMs=await page.evaluate(()=>new Promise(resolve=>{
      let previous=null;
      const deltas=[];
      function tick(t) {
        if(previous!==null) deltas.push(t-previous);
        previous=t;
        if(deltas.length<30) requestAnimationFrame(tick);
        else { deltas.sort((a,b)=>a-b); resolve({samples:deltas.length,median:+deltas[14].toFixed(1),p95:+deltas[28].toFixed(1)}); }
      }
      requestAnimationFrame(tick);
    }));
    await page.locator('[data-tag=source]:visible').waitFor();
    await checkNoOverflow(page);
    await page.screenshot({path:path.join(out,'lesson-'+width+'.png'),fullPage:true});
    if(process.env.TCM_CAPTURE_HERO && width===1280) {
      await page.locator('.workbench').screenshot({path:process.env.TCM_CAPTURE_HERO,type:'jpeg',quality:87});
    }
    const release=report.release.files;
    const femaleReady=['anatomy_female.glb','meridians_female.json'].every(k=>release[k].status==='verified');
    assert.equal(await page.locator('[data-sex=female]').isEnabled(),femaleReady);
    await page.locator('#prep-tools summary').click();
    const original=JSON.parse(await download(page,'#export-plan'));
    assert.equal(original.origin,'projection');
    await page.locator('#mark-reference').click();
    await point(page,.48);
    await waitText(page,'#ref-origin','教师选定');
    const custom=JSON.parse(await download(page,'#export-plan'));
    assert.notDeepEqual(custom.reference,original.reference);
    await page.locator('#import-plan').setInputFiles(fixture('wrong-version.json',{...custom,fingerprint:'invalid'}));
    await waitText(page,'#lab-message','版本');
    await page.locator('#import-plan').setInputFiles(fixture('bad-face.json',{...custom,reference:{face:-1,weights:[1,0,0]}}));
    await waitText(page,'#lab-message','超出');
    await page.locator('#import-plan').setInputFiles(fixture('saved.json',custom));
    await waitText(page,'#lab-message','已载入');
    assert.deepEqual(JSON.parse(await download(page,'#export-plan')),custom);
    await page.locator('#begin-practice').click();
    assert.ok(await page.locator('#teach-body').isHidden());
    assert.ok(await page.locator('#source-library').isHidden());
    await page.locator('[data-tag=source]').waitFor({state:'hidden'});
    assert.ok(await page.locator('#submit-practice').isDisabled());
    await point(page,.60);
    await waitText(page,'#pick-status','已记录');
    assert.ok(await page.locator('#submit-practice').isDisabled());
    const chosen=width===1280?'heart-lung':'foot-kidney';
    await page.locator('input[value='+chosen+']').check();
    assert.ok(await page.locator('#submit-practice').isDisabled());
    const kidney=(await page.locator('[data-tag=region]').textContent()).slice(-1);
    const spatial=width===1280?kidney:(kidney==='A'?'B':'A');
    await page.locator('input[name=spatial][value='+spatial+']').check();
    await page.locator('#submit-practice').click();
    await waitText(page,'#direction-feedback',width===1280?'再看':'答对');
    const review=JSON.parse(await download(page,'#export-review'));
    assert.deepEqual(review.reference,custom.reference);
    assert.equal(review.direction,chosen);
    assert.equal(review.spatial.selected===review.spatial.kidney,width===1280);
    const expected=Math.hypot(...review.referenceWorld.map((v,i)=>v-review.answerWorld[i]))/review.bodyHeight*100;
    assert.equal(await page.locator('#review-distance').textContent(),expected.toFixed(2)+'%');
    await page.locator('#review-organs').click();
    await page.locator('[data-tag=region]:visible').waitFor();
    assert.equal(await page.locator('[data-tag=region]').textContent(),kidney+' · 肾');
    assert.match(await page.locator('[data-tag=peer]').textContent(),/ · 心$/);
    await page.locator('#review-organs').click();
    await page.locator('.lab-heading').scrollIntoViewIfNeeded();
    await page.screenshot({path:path.join(out,'review-'+width+'.png'),fullPage:true});
    await page.locator('#restart').click();
    await page.locator('#source-library summary').click();
    await page.locator('#library-query').fill('ST41');
    await waitText(page,'#library-detail','解溪');
    await page.locator('#library-detail').getByRole('button',{name:'用于本次示教'}).click();
    assert.ok(await page.locator('#begin-practice').isDisabled());
    await page.locator('#mark-reference').click();
    await point(page,.47);
    await page.locator('#begin-practice').click();
    assert.ok(await page.locator('#direction-field').isHidden());
    await page.locator('#cancel-practice').click();
    await checkNoOverflow(page);
    await page.goto(base+'/teacher.html#pilot');
    assert.equal(await page.locator('#pilot-before').inputValue(),'');
    assert.ok(await page.locator('#pilot-export').isDisabled());
    await page.locator('#review-files').setInputFiles([fixture('review.json',review),fixture('same.json',review),fixture('plan.json',custom),fixture('invalid-answer.json',{...review,answer:{face:-1,weights:[1,0,0]}})]);
    await waitText(page,'#review-status','新增 1 条，重复 1 条，无法使用 2');
    await waitText(page,'#review-groups',expected.toFixed(2)+'%');
    await page.locator('#pilot-date').fill('2026-11-27');
    await page.locator('#pilot-order').selectOption('platform_first');
    await page.locator('#pilot-before').fill('9');
    await page.locator('#pilot-after').fill('12');
    await waitText(page,'#pilot-result','多用 3');
    let csv=await download(page,'#pilot-export');
    assert.ok(csv.includes('9,12,-3,,'));
    await page.locator('#pilot-after').fill('9');
    await waitText(page,'#pilot-result','相同');
    await page.locator('#pilot-after').fill('6');
    await page.locator('#pilot-setup').fill('10');
    await waitText(page,'#pilot-result','需 4 次备课');
    csv=await download(page,'#pilot-export');
    assert.ok(csv.includes('9,6,3,10,4'));
    await checkNoOverflow(page);
    report.viewports[width]={height,availableAfterNavigationMs:Math.round(availability),softwareRafMs:frameMs,examInput:chosen};
    report.checks.push(width+'px: 3D surface pick, hidden reference, randomized organ identification and review, source sequence, recomputed relative distance, lesson round trip, mismatched and invalid files, duplicate import, paired time observations');
  } finally {await ctx.close();}
}

async function checkReleasePaths(browser) {
  for(const mode of ['unavailable','changed-bytes']) {
    const ctx=await contextFor(browser,718,773);
    if(mode==='unavailable') await ctx.route('**/data/model-status.json',r=>r.fulfill({json:{mode:'static',files:{}}}));
    else await ctx.route('**/assets/anatomy_male.glb',r=>r.fulfill({body:'QA damaged resource',status:200}));
    const page=await ctx.newPage();
    await page.goto(base+'/lab.html');
    await page.locator('#lab-canvas[data-ready=no]').waitFor();
    assert.ok(await page.locator('#begin-practice').isDisabled());
    assert.ok(await page.locator('#export-plan').isDisabled());
    await page.locator('#source-library summary').click();
    await page.locator('#library-query').fill('太溪');
    await waitText(page,'#library-detail','足少阴');
    await page.locator('#library-detail').getByRole('button',{name:'用于本次示教'}).click();
    assert.equal(await page.locator('#stage-state').textContent(),'原文阅读');
    await ctx.close();
    report.checks.push(mode+' uses reading-only fallback without a spatial record');
  }
  const dir=process.env.TCM_TEST_FEMALE_ASSETS;
  if(!dir) return;
  const ctx=await contextFor(browser,718,773);
  const release=structuredClone(report.release);
  for(const name of ['anatomy_female.glb','meridians_female.json']) {
    const file=path.join(dir,name), bytes=await fs.readFile(file);
    const hash=createHash('sha256').update(bytes).digest('hex');
    assert.equal(hash,release.files[name].expected);
    release.files[name].actual=hash;
    release.files[name].status='verified';
    await ctx.route('**/assets/'+name,r=>r.fulfill({body:bytes,status:200}));
  }
  await ctx.route('**/data/model-status.json',r=>r.fulfill({json:release}));
  const page=await ctx.newPage();
  await page.goto(base+'/lab.html');
  await page.locator('#lab-canvas[data-ready=yes]').waitFor({timeout:60000});
  await page.locator('[data-sex=female]').click();
  await page.locator('[data-sex=female][aria-pressed=true]').waitFor({timeout:60000});
  await page.locator('#prep-tools summary').click();
  const femalePlan=JSON.parse(await download(page,'#export-plan'));
  assert.ok(femalePlan.fingerprint.startsWith(release.files['anatomy_female.glb'].actual));
  await page.locator('#begin-practice').click(); await point(page,.49);
  await page.locator('input[name=spatial][value=A]').check();
  await page.locator('input[value=foot-kidney]').check(); await page.locator('#submit-practice').click();
  await waitText(page,'#direction-feedback','答对');
  await ctx.close();
  report.checks.push('canonical female files tested in isolated browser routing; live model directory untouched');
}

async function measureGraphics() {
  const browser=await chromium.launch({executablePath:process.env.TCM_CHROMIUM,args:['--enable-gpu','--use-angle=d3d11']});
  const ctx=await browser.newContext({viewport:{width:1280,height:800},reducedMotion:'no-preference'});
  const page=await ctx.newPage();
  const metrics={browser:browser.version(),page:base+'/lab.html',width:1280,height:800,backend:'ANGLE D3D11 requested',runs:[]};
  try {
    await page.goto(metrics.page);
    await page.locator('#lab-canvas[data-ready=yes]').waitFor({timeout:60000});
    const canvas=page.locator('#lab-canvas canvas');
    await canvas.scrollIntoViewIfNeeded();
    metrics.device=await canvas.evaluate(el=>{
      const gl=el.getContext('webgl2') || el.getContext('webgl');
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      return {renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
        width:el.width,height:el.height,dpr:devicePixelRatio};
    });
    const box=await canvas.boundingBox();
    const x=box.x+box.width/2, y=box.y+box.height/2, span=box.width*.22;
    await page.mouse.move(x-span,y); await page.mouse.down();
    for(const end of [x+span,x-span,x+span]) {
      const samples=page.evaluate(()=>new Promise(resolve=>{
        let prev=null; const deltas=[];
        function tick(t) {
          if(prev!==null) deltas.push(t-prev);
          prev=t;
          if(deltas.length<90) requestAnimationFrame(tick);
          else {
            deltas.sort((a,b)=>a-b);
            resolve({samples:deltas.length,medianMs:+((deltas[44]+deltas[45])/2).toFixed(1),p95Ms:+deltas[85].toFixed(1)});
          }
        }
        requestAnimationFrame(tick);
      }));
      await page.mouse.move(end,y,{steps:90});
      metrics.runs.push(await samples);
    }
    await page.mouse.up();
  } finally {
    await browser.close();
    await fs.writeFile(path.join(out,'graphics.json'),JSON.stringify(metrics,null,2)+'\n');
  }
}

(async()=>{
  await fs.mkdir(out,{recursive:true});
  if(process.argv.includes('--graphics')) return measureGraphics();
  report.release=await (await fetch(base+'/data/model-status.json')).json();
  const browser=await chromium.launch({executablePath:process.env.TCM_CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  report.browser=browser.version();
  try {
    for(const size of [[1280,800],[390,844]]) await exercise(browser,...size);
    await checkReleasePaths(browser);
    for(const key of ['consoleErrors','httpErrors','writes','external']) assert.deepEqual(report[key],[],key);
    report.passed=true;
  } finally {
    await browser.close();
    await fs.writeFile(path.join(out,'checks.json'),JSON.stringify(report,null,2)+'\n');
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
