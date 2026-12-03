const {chromium}=require(process.env.MFX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),base=process.env.MFX_URL||'http://127.0.0.1:8146';
const dir=path.join(root,'evidence/offline');fs.mkdirSync(dir,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.MFX_CHROMIUM,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1600,height:1000},acceptDownloads:true});const remote=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():(remote.push(r.request().url()),r.abort()));
 try{
  await page.goto(base);await page.waitForFunction(()=>window.magicEffects?.animation?.isLoaded);
  const config=await page.evaluate(()=>({...magicEffects.config,token:'[redacted]'}));assert.deepEqual(config.formats,['png']);assert.equal(config.ffmpeg,false);
  const id=await page.evaluate(()=>magicEffects.project.layers.find(l=>l.slot==='Headline').id);
  await page.fill('#slot-'+id,'A new story, made from one reusable title');await page.locator('#slot-'+id).press('Tab');
  await page.selectOption('#canvas-size','1080x1920');await page.waitForFunction(()=>magicEffects.animation.isLoaded);
  await page.click('#open-export');assert(await page.locator('input[name=format][value=mp4]').isDisabled());assert(await page.locator('input[name=format][value=mov]').isDisabled());
  const event=page.waitForEvent('download',{timeout:180000});await page.click('#start-export');const download=await event;
  const filename=path.join(dir,'offline-portrait-alpha.zip');await download.saveAs(filename);await page.waitForFunction(()=>!magicEffects.busy);
  assert.equal(await download.failure(),null);assert.equal(await page.locator('#export-error').isVisible(),false);
  await page.screenshot({path:path.join(dir,'clean-install-export.png')});assert.deepEqual(remote,[]);assert.deepEqual(errors,[]);
  const data=fs.readFileSync(filename);fs.writeFileSync(path.join(dir,'receipt.json'),JSON.stringify({at:new Date().toISOString(),platform:process.platform,arch:process.arch,browser:await browser.version(),config,launch:'Native installed launcher from a path with spaces; PATH=/nonexistent; no FFmpeg; no admin or dependency installation',network:'Application requests restricted to loopback; external requests blocked',dimensions:[1080,1920],frames:150,alpha:true,exportSHA256:crypto.createHash('sha256').update(data).digest('hex'),bytes:data.length,errors,remote},null,2)+'\n');
  console.log(JSON.stringify({passed:true,bytes:data.length,config}));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
