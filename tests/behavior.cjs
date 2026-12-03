const {chromium} = require(process.env.MFX_PLAYWRIGHT_PATH || 'playwright');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), base = process.env.MFX_URL || 'http://127.0.0.1:8145';
const out = path.join(root, 'evidence', 'behavior'); fs.mkdirSync(out, {recursive:true});
(async () => {
  const browser = await chromium.launch({executablePath:process.env.MFX_CHROMIUM,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const page = await browser.newPage({viewport:{width:1600,height:1000},acceptDownloads:true});
  const errors=[],remote=[],checks=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():(remote.push(r.request().url()),r.abort()));
  const wait = async () => {await page.waitForFunction(()=>magicEffects.animation?.isLoaded && !magicEffects.busy);await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));};
  const field = async (selector,value) => {await page.locator(selector).fill(String(value));await page.locator(selector).press('Tab');await wait();};
  const frame = async value => page.locator('#timeline-range').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));},value);
  try {
    await page.goto(base);await page.waitForFunction(()=>window.magicEffects?.animation?.isLoaded);
    for(const id of ['kinetic-title','lower-third','logo-reveal']) {
      const serial=await page.evaluate(()=>magicEffects.renderSerial);await page.click('#tab-templates');
      const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/templates/'+id+'.mfx'&&r.ok());await page.click(`[data-template="${id}"]`);await(await response).finished();
      await page.waitForFunction(({id,serial})=>magicEffects.project.referenceId===id&&magicEffects.renderSerial>serial&&magicEffects.animation.isLoaded,{id,serial});await wait();
      const target=await page.evaluate(()=>magicEffects.project.layers.find(l=>l.slot && l.type==='text' && !['Subheading','Role'].includes(l.slot)).id);
      const text=id==='lower-third'?'Alexandra Rivera Chen, Creative Production Lead':'Create a title once, then give every story its own words and a fresh new identity';
      await field(`#slot-${target}`,text);
      await page.click('#tab-layers');await page.click(`[data-layer="${target}"]`);
      await field('#font-family','A Font That Is Not Installed 2026');
      assert.match((await page.evaluate(()=>magicEffects.warnings)).join(' '),/unavailable.*bundled MFX Sans/);
      assert.equal(await page.evaluate(id=>magicEffects.project.layers.find(l=>l.id===id).text,target),text,'The long-title fixture must remain in the actual model.');
      for(const size of ['1920x1080','1080x1080','1080x1920']) {
        await page.selectOption('#canvas-size',size);await wait();await frame(75);
        const bounds=await page.evaluate(()=>{
          const svg=document.querySelector('#preview svg'),r=svg.getBoundingClientRect();
          return [...svg.querySelectorAll('text')].filter(t=>!t.closest('defs') && t.textContent.trim()).map(t=>{const b=t.getBoundingClientRect();return {text:t.textContent,left:b.left-r.left,top:b.top-r.top,right:r.right-b.right,bottom:r.bottom-b.bottom};});
        });
        assert(bounds.length>0);for(const b of bounds)assert(Math.min(b.left,b.top,b.right,b.bottom)>=-2,JSON.stringify({id,size,...b}));
        assert(!(await page.evaluate(()=>magicEffects.warnings)).some(w=>w.includes('Export is paused')));
        await page.evaluate(()=>magicEffects.select(null));
        await page.screenshot({path:path.join(out,`${id}-${size}.png`)});
        checks.push({test:'long text, missing font and resize',template:id,size,text,bounds});
      }
      const serialized=await page.evaluate(()=>JSON.stringify(magicEffects.project));
      const downloadEvent=page.waitForEvent('download');await page.click('#save-project');const saved=await downloadEvent;
      const sourcePath=path.join(out,id+'-resized.mfx');await saved.saveAs(sourcePath);
      await page.click('#new-project');await page.waitForFunction(()=>magicEffects.project.layers.length===0);
      await page.locator('#open-input').setInputFiles(sourcePath);await wait();
      assert.equal(await page.evaluate(()=>JSON.stringify(magicEffects.project)),serialized);
      checks.push({test:'actual save/open download round trip',template:id,identical:true});
    }
    await page.click('#new-project');await page.waitForFunction(()=>magicEffects.project.layers.length===0);
    await page.click('#add-text');await field('#layer-text','Original editable title');await page.check('#expose-slot');await field('#slot-name','Headline');
    await page.click('#tab-animate');await frame(0);await page.click('#record');await field('#transform-opacity',0);
    await frame(24);await field('#transform-opacity',100);await page.selectOption('#easing','ease-in-out');await wait();
    const authorId=await page.evaluate(()=>magicEffects.selectedId);
    const original=await page.evaluate(()=>JSON.stringify(magicEffects.project));
    const key=page.locator(`[data-key-layer="${authorId}"][data-key-frame="24"]`), kb=await key.boundingBox(),gb=await page.locator('#timeline-grid').boundingBox();
    await page.mouse.move(kb.x+kb.width/2,kb.y+kb.height/2);await page.mouse.down();await page.mouse.move(kb.x+kb.width/2+gb.width*12/149,kb.y+kb.height/2,{steps:6});await page.mouse.up();await wait();
    const frames=await page.evaluate(()=>magicEffects.project.layers[0].keyframes.map(k=>k.frame));assert(!frames.includes(24));assert(frames.some(f=>Math.abs(f-36)<=1));
    await page.click('#undo');await wait();assert.equal(await page.evaluate(()=>JSON.stringify(magicEffects.project)),original);
    await page.click('#redo');await wait();assert(!await page.evaluate(()=>magicEffects.project.layers[0].keyframes.some(k=>k.frame===24)));
    checks.push({test:'UI authoring, Auto-key, easing, diamond drag, undo and redo',frames});
    await page.click('#tab-layers');await page.click('#duplicate-layer');await wait();assert.equal(await page.evaluate(()=>magicEffects.project.layers.length),2);
    const duplicate=await page.evaluate(()=>magicEffects.selectedId);await page.click(`[data-visibility="${duplicate}"]`);await wait();assert.equal(await page.evaluate(id=>magicEffects.project.layers.find(l=>l.id===id).visible,duplicate),false);
    await page.click(`[data-lock="${duplicate}"]`);await wait();assert(await page.locator('#delete-layer').isDisabled());
    await page.click(`[data-lock="${duplicate}"]`);await page.click('#delete-layer');await wait();assert.equal(await page.evaluate(()=>magicEffects.project.layers.length),1);
    checks.push({test:'duplicate, visibility, lock, unlock and delete',passed:true});
    const defenses=await page.evaluate(async()=>{
      const api=await import('/engine.js');const e=magicEffects,base=JSON.stringify(e.project),results=[];
      for(const mutation of [p=>{p.width=3840},p=>{p.fps=60},p=>{p.duration=31},p=>{p.layers[0].type='video'},p=>{const l=structuredClone(p.layers[0]);l.id='duplicate-slot';p.layers.push(l)},p=>{p.layers.push({id:'bad-image',type:'image',name:'Bad image',asset:'https://example.invalid/image.png'})},p=>{p.layers.push({id:'bad-image',type:'image',name:'Bad image',asset:'data:image/png;base64,AAAA'})}]) {
        const p=JSON.parse(base);mutation(p);let rejected=false;try{await e.load(p)}catch{rejected=true}if(!rejected||JSON.stringify(e.project)!==base)throw Error('Invalid document changed the current project');results.push('rejected without replacing current project');
      }
      let p=JSON.parse(base);p.layers[0].keyframes[0].easing='toString';p=api.validate(p);api.compile(p);results.push('prototype easing normalized safely');
      p=JSON.parse(base);p.duration=10;p.layers[0].keyframes=Array.from({length:200},(_,frame)=>({frame,x:.5,y:.5,scale:100,rotation:0,opacity:100,easing:'linear'}));await e.load(p);
      let rejected=false;try{e.addKeyframe(e.project.layers[0].id,{frame:250})}catch{rejected=true}if(!rejected||e.project.layers[0].keyframes.length!==200)throw Error('Keyframe cap failed');await e.load(JSON.parse(JSON.stringify(e.project)));results.push('200-key save/open boundary');return results;
    });checks.push({test:'document import defenses',results:defenses});
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
    fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({at:new Date().toISOString(),method:'Automated actual UI plus explicitly identified importer API checks',checks,errors,remote},null,2)+'\n');
    console.log(JSON.stringify({passed:checks.length,errors,remote}));
  } catch(e) {await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});throw e;}
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
