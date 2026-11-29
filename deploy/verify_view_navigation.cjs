/* Acceptance uses actual pointer gestures and measures projected model landmarks. */
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const base=process.env.TCM_TEST_URL || 'http://127.0.0.1:8020';
const out=process.env.TCM_TEST_OUT || path.join(__dirname,'../challenge_cup/evidence/clinical_teaching_2026-11-27');
const report={base,desktop:{},touch:{},errors:[]};
const views=[
  ['index','index.html','#btn-view-reset'], ['structure','structure.html','#reset-view'],
  ['yangqi','yangqi.html','#view-reset'], ['dataset','dataset.html?demo=1','#btn-view-reset'],
  ['lab','lab.html','#lab-recenter'],
];
const pan='button[data-drag-mode=pan]', rotate='button[data-drag-mode=rotate]', canvas='canvas[data-drag-mode]';
const frames=(page,n)=>page.evaluate(count=>new Promise(resolve=>{
  function tick(){ if(--count<=0) resolve(); else requestAnimationFrame(tick); }
  requestAnimationFrame(tick);
}),n);
async function frame(page) {
  return page.evaluate(()=>{
    const s=window.__tcmScene || window.__datasetScene || window.__yangqiScene;
    if(s) {
      const c=s.renderer.domElement;
      const point=key=>{const p=s.organs.get(key).center.clone().project(s.camera);return [(p.x+1)*c.clientWidth/2,(1-p.y)*c.clientHeight/2];};
      return {a:point('Kidneys'),b:point('Heart'),offset:s.camera.position.clone().sub(s.controls.target).toArray()};
    }
    const dot=e=>[Number(e.getAttribute('cx')),Number(e.getAttribute('cy'))];
    if(document.getElementById('lab-canvas')) {
      return {a:dot(document.querySelector('[data-leader=region] circle')),b:dot(document.querySelector('[data-leader=source] circle'))};
    }
    const nodes=document.querySelectorAll('#leader-lines circle');
    return {a:dot(nodes[4]),b:dot(nodes[0])};
  });
}
const gap=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const rounded=n=>+n.toFixed(2);

async function touchDrag(c,from,to) {
  const dispatch=(type,pts)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],i)=>({x,y,id:i+1}))});
  await dispatch('touchStart',from);
  for(let j=1;j<=10;j++) await dispatch('touchMove',from.map(([x,y],i)=>[x+(to[i][0]-x)*j/10,y+(to[i][1]-y)*j/10]));
  await dispatch('touchEnd',[]);
}
async function check(browser,touch) {
  const width=touch?390:1280, height=touch?844:800;
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,deviceScaleFactor:1});
  ctx.on('page',page=>{
    page.on('pageerror',e=>report.errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
  });
  for (const [id,url,reset] of views) {
    const page=await ctx.newPage();
    const c=await ctx.newCDPSession(page);
    await page.goto(base+'/'+url);
    await page.locator(pan+':enabled').waitFor({timeout:60000});
    await page.locator(pan).click();
    await page.locator(reset).click();
    await page.locator(canvas).scrollIntoViewIfNeeded();
    await frames(page,110);
    const original=await frame(page);
    const box=await page.locator(canvas).boundingBox();
    const x=box.x+box.width*.51,y=box.y+box.height*.48,dx=touch?36:60,dy=touch?19:32;
    if(touch) await touchDrag(c,[[x,y]],[[x+dx,y+dy]]);
    else {
      await page.mouse.move(x,y); await page.mouse.down();
      await page.mouse.move(x+dx,y+dy,{steps:12}); await page.mouse.up();
    }
    await frames(page,80);
    const after=await frame(page);
    const displacement=after.a.map((v,i)=>rounded(v-original.a[i]));
    assert.ok(displacement[0]>15 && displacement[1]>8,id+' expected rightward and downward pan, actual '+displacement);
    if (original.offset) assert.ok(gap(original.offset,after.offset)<.001,id+' pan changed orientation or camera distance');
    else assert.ok(after.b[0]>original.b[0]+12 && after.b[1]>original.b[1]+6,id+' secondary landmark failed to translate');
    assert.ok(await page.locator('.model-info-card:visible').count()===0,id+' pan opened a card');
    await page.locator(reset).click();
    await frames(page,115);
    const restored=await frame(page), error=gap(restored.a,original.a);
    assert.ok(error<1.5,id+' reset delta '+error);
    await page.locator(canvas).scrollIntoViewIfNeeded();
    if(touch) await touchDrag(c,[[x-27,y],[x+27,y]],[[x-44,y],[x+44,y]]);
    else {await page.mouse.move(x,y);await page.mouse.wheel(0,-180);}
    await frames(page,65);
    const zoomed=await frame(page);
    assert.ok(gap(zoomed.a,zoomed.b)>gap(restored.a,restored.b)+.6,id+' failed to zoom');
    await page.locator(rotate).click();
    assert.equal(await page.locator(canvas).getAttribute('data-drag-mode'),'rotate');
    assert.equal(await page.locator(rotate).getAttribute('aria-pressed'),'true');
    if(id==='index' && !touch) {
      await page.locator(pan).click();
      await page.locator('#btn-ink').click(); assert.ok(await page.locator(pan).isDisabled());
      await page.locator('#btn-ink').click(); assert.ok(await page.locator(pan).isEnabled());
      await page.locator('#btn-rotate').click();
      assert.equal(await page.locator(rotate).getAttribute('aria-pressed'),'true');
    }
    if(id==='lab' && !touch) {
      const beforeShortcut=await frame(page);
      await page.locator(canvas).scrollIntoViewIfNeeded();
      await page.mouse.move(x,y);await page.mouse.down({button:'right'});
      await page.mouse.move(x+30,y,{steps:6});await page.mouse.up({button:'right'});
      await frames(page,65);
      const afterShortcut=await frame(page);
      assert.ok(afterShortcut.a[0]>beforeShortcut.a[0]+12,'right drag should pan in rotate mode');
      await page.locator(canvas).focus();await page.keyboard.press('ArrowLeft');await frames(page,65);
      assert.ok(gap((await frame(page)).a,afterShortcut.a)>2,'focused keyboard pan');
      await page.locator('#begin-practice').click(); await page.locator(pan).click();
      await page.locator(canvas).scrollIntoViewIfNeeded();
      const b=await page.locator(canvas).boundingBox(), ax=b.x+b.width*.5,ay=b.y+b.height*.48;
      await page.mouse.move(ax,ay);await page.mouse.down();await page.mouse.move(ax+45,ay,{steps:7});
      await page.mouse.move(ax,ay,{steps:7});await page.mouse.up();
      assert.match(await page.locator('#pick-status').textContent(),/等待点选/);
      await page.locator('#lab-recenter').click();
      await page.locator(canvas).click({position:{x:b.width*.5,y:b.height*.48}});
      await page.waitForFunction(()=>document.getElementById('pick-status').textContent.includes('已记录'));
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id+' viewport width');
    (touch?report.touch:report.desktop)[id]={panDeltaPx:displacement,resetErrorPx:rounded(error),zoom:true};
    await page.close();
  }
  await ctx.close();
}
(async()=>{
  await fs.mkdir(out,{recursive:true});
  const opts=process.platform==='win32'?['--enable-gpu','--use-angle=d3d11']:['--enable-unsafe-swiftshader','--use-angle=swiftshader'];
  const browser=await chromium.launch({executablePath:process.env.TCM_CHROMIUM,args:opts});
  report.browser=browser.version();
  try {
    await check(browser,false);await check(browser,true);
    assert.deepEqual(report.errors,[]);
    report.passed=true;
  } finally {
    await browser.close();
    await fs.writeFile(path.join(out,'navigation.json'),JSON.stringify(report,null,2)+'\n');
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
