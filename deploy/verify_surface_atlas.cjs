const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const base=process.env.TCM_TEST_URL || 'http://127.0.0.1:8020';
const out=process.env.TCM_TEST_OUT || path.join(__dirname,'../challenge_cup/evidence/surface_atlas_2026-11-28');
const log={url:base,consoleErrors:[],failedResponses:[],checks:{}};

function marks(page) {
  return page.evaluate(()=>{
    const s=window.__tcmScene,box=s.renderer.domElement.getBoundingClientRect();
    s.meridianInspector.updateVisibility();
    return s.meridians.meridians.flatMap(m=>m.acuGroup.children.map(node=>{
      const v=node.position.clone().project(s.camera);
      return {id:m.id,name:node.userData.acupointName,visible:node.visible,
        x:box.left+(1+v.x)*box.width/2,y:box.top+(1-v.y)*box.height/2};
    }));
  });
}
async function tapPoint(page,name,route) {
  const points=await marks(page);
  const p=points.find(v=>v.name===name && v.id===route);
  assert.ok(p.visible,JSON.stringify(p));await page.mouse.click(p.x,p.y);
  const card=page.locator('.meridian-info:visible');
  await card.waitFor();
  if ((await card.locator('h3').innerText()).includes('选择')) {
    await card.getByRole('button',{name:new RegExp(name)}).first().click();
  }
  assert.equal(await card.locator('h3').innerText(),name);
  assert.equal(await page.evaluate(()=>__tcmScene.meridianInspector.selection.id),route);
  return p;
}
async function run() {
  await fs.mkdir(out,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.TCM_CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    log.browser=browser.version();
    const page=await browser.newPage({viewport:{width:718,height:773},hasTouch:true});
    page.setDefaultTimeout(45000);
    page.on('pageerror',e=>log.consoleErrors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')log.consoleErrors.push(m.text());});
    page.on('response',r=>{if(r.status()>=400)log.failedResponses.push(r.url());});
    const release=await (await page.request.get(base+'/data/model-status.json')).json();
    assert.ok(Object.values(release.files).every(f=>f.status==='verified'));
    await page.goto(base+'/index.html');
    await page.locator('#stage-ready.is-ready').waitFor();
    assert.equal(await page.getByRole('button',{name:'全息',exact:true}).count(),0);
    await page.screenshot({path:path.join(out,'anatomy-718.png')});
    await tapPoint(page,'中府 LU1','LU_L');
    await page.locator('.meridian-info .model-info-close').click();
    await page.locator('#btn-mode-points').click();
    await page.getByRole('button',{name:'穴位索引',exact:true}).waitFor();
    assert.equal(await page.locator('.viewport-legend .channel-key:visible').count(),2);
    assert.ok(await page.locator('#btn-labels').isHidden());
    let points=await marks(page);
    assert.equal(points.length,78);
    assert.equal(points.find(v=>v.name==='肾俞 BL23'&&v.id==='BL_L').visible,false);
    const front=points.filter(v=>v.visible);
    assert.ok(front.length>12 && front.length<70);
    assert.ok(await page.evaluate(()=>!__tcmScene.controls.autoRotate && !__tcmScene.clockRing.group.visible && !__tcmScene.taiji.group.visible));
    await page.screenshot({path:path.join(out,'atlas-718.png')});
    const pair=front.flatMap((a,i)=>front.slice(i+1).map(b=>({a,b,d:Math.hypot(a.x-b.x,a.y-b.y)})))
      .filter(o=>o.d>2 && o.d<14 && o.a.y>185 && o.a.y<430).sort((a,b)=>a.d-b.d)[0];
    assert.ok(pair);
    await page.touchscreen.tap((pair.a.x+pair.b.x)/2,(pair.a.y+pair.b.y)/2);
    await page.getByRole('heading',{name:'选择要查看的穴位'}).waitFor();
    const choices=await page.locator('.meridian-info .model-info-actions button').allTextContents();
    assert.ok(choices.some(t=>t.includes(pair.a.name)) && choices.some(t=>t.includes(pair.b.name)));
    await page.screenshot({path:path.join(out,'nearby-718.png')});
    await page.locator('.meridian-info .model-info-actions button').first().click();
    await page.locator('.meridian-info .model-info-close').click();
    await page.locator('#btn-sex-female').click();
    await page.locator('#btn-sex-female[aria-pressed=true]').waitFor();
    assert.equal(await page.locator('#btn-mode-points').getAttribute('aria-pressed'),'true');
    await page.getByRole('button',{name:'穴位索引'}).click();
    await page.getByRole('searchbox',{name:'查找模型穴位'}).fill('右 BL23');
    await page.locator('.point-search-results button').click();
    await page.waitForFunction(()=>__tcmScene.meridianInspector.selection?.id==='BL_R' && __tcmScene.camera.position.z<0);
    await page.waitForFunction(()=>!__tcmScene._cameraTween);
    assert.ok((await marks(page)).find(p=>p.id==='BL_R'&&p.name==='肾俞 BL23').visible);
    assert.equal(await page.locator('[data-camera-view=front]').getAttribute('aria-pressed'),'false');
    await page.screenshot({path:path.join(out,'female-located-718.png'),animations:'disabled'});
    await page.locator('#btn-sex-male').click();
    await page.locator('#btn-sex-male[aria-pressed=true]').waitFor();
    assert.ok((await marks(page)).find(p=>p.id==='BL_R'&&p.name==='肾俞 BL23').visible);
    assert.ok(await page.evaluate(()=>__tcmScene.camera.position.z<0 && __tcmScene.meridianInspector.selection?.id==='BL_R'));
    log.checks.atlas={markers:points.length,frontVisible:front.length,hiddenBack:'BL23',ordinaryTap:'LU_L / LU1',touchChoices:choices,indexLocation:'BL_R / BL23'};
    await page.locator('.meridian-info').getByRole('link',{name:'查看带教素材'}).click();
    const library=page.locator('#source-library');
    await library.locator('#library-detail h3').filter({hasText:'肾俞'}).waitFor();
    await page.locator('#library-query').fill('zu san li');
    await library.locator('#library-detail h3').filter({hasText:'足三里'}).waitFor();
    await page.locator('#library-query').fill('ST-36');
    assert.match(await library.locator('#library-detail').innerText(),/5\.3\.36/);
    await library.getByRole('link',{name:'上巨虚 ST37'}).click();
    await library.locator('#library-detail h3').filter({hasText:'上巨虚'}).waitFor();
    await library.getByRole('link',{name:'足三里 ST36'}).click();
    await page.locator('#library-detail').getByRole('button',{name:'用于本次示教'}).click();
    await page.waitForFunction(()=>document.getElementById('practice-point').value==='ST36');
    assert.equal(await library.getAttribute('open'),null);
    await page.goto(base+'/lab.html#source-library');
    const counts={};
    for (const label of ['全部','经穴','经脉','解剖','对照练习','经典']) {
      await page.locator('.library-filters').getByRole('button',{name:label,exact:true}).click();
      counts[label]=parseInt(await page.locator('#library-count').innerText(),10);
    }
    assert.deepEqual(Object.values(counts),[390,361,14,6,6,3]);
    await page.locator('.library-filters').getByRole('button',{name:'对照练习'}).click();
    await page.locator('#library-query').fill('肘');
    await library.locator('#library-detail h3').filter({hasText:'尺泽'}).waitFor();
    await page.screenshot({path:path.join(out,'materials-718.png')});
    await page.setViewportSize({width:1280,height:850});
    await page.screenshot({path:path.join(out,'materials-1280.png')});
    await page.locator('#library-query').fill('没有这项内容');
    await page.getByRole('heading',{name:'没有匹配的素材'}).waitFor();
    await page.getByRole('button',{name:'清除筛选'}).click();
    await page.locator('#library-next').click(); assert.match(await page.locator('#library-page').innerText(),/^2\b/);
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    log.checks.library={counts,pinyin:'zu san li',code:'ST-36',sourcePage:true,applied:'ST36',narrowWidth:390};
    await page.goto(base+'/dataset.html?demo=1');
    await page.locator('.meridian-index-toggle:visible').waitFor();
    await page.locator('#btn-mode-points').click();
    await page.getByRole('button',{name:'穴位索引'}).waitFor();
    assert.equal(await page.evaluate(()=>__datasetScene.meridians.style),'points');
    log.checks.dataset=true;
    assert.deepEqual(log.consoleErrors,[]);assert.deepEqual(log.failedResponses,[]);
    log.passed=true;
  } finally {
    await browser.close();
    await fs.writeFile(path.join(out,'checks.json'),JSON.stringify(log,null,2)+'\n');
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
