// Focused actual-UI regressions. Uses an existing Playwright/Chromium install.
// Run only after the owning task hands off its local server/browser lane.
// The engine is read only; document changes use the app's controls and shortcuts.
const {chromium}=require(process.env.MFX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),base=(process.env.MFX_URL||'http://127.0.0.1:8145').replace(/\/$/,''),origin=new URL(base).origin;
const out=path.join(root,'evidence','regressions');
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const shortcut=process.platform==='darwin'?'Meta+s':'Control+s';
const report={startedAt:new Date().toISOString(),status:'running',method:'Actual browser UI and native confirmation dialogs; engine state access is read only.',checks:[],dialogs:[],errors:[],remote:[]};
fs.mkdirSync(out,{recursive:true});
let browser,page,pendingDialog=null;
const ready=async()=>{await page.waitForFunction(()=>window.magicEffects?.animation?.isLoaded&&!magicEffects.busy);await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));};
const state=()=>page.evaluate(()=>({project:JSON.stringify(magicEffects.project),history:[...magicEffects.history],future:[...magicEffects.future],selectedId:magicEffects.selectedId,frame:magicEffects.frame,dirty:magicEffects.dirty,canUndo:magicEffects.canUndo,canRedo:magicEffects.canRedo}));
const field=async(selector,value)=>{await page.locator(selector).fill(value);await page.locator(selector).press('Tab');await ready();};
async function check(name,fn){const start=performance.now();try{const details=await fn();report.checks.push({name,passed:true,milliseconds:Math.round(performance.now()-start),...details});}catch(error){report.checks.push({name,passed:false,milliseconds:Math.round(performance.now()-start),error:error.message});throw error;}finally{fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2)+'\n');}}
async function confirm(decision,action){
  assert.equal(pendingDialog,null);let timeout;
  const seen=new Promise((resolve,reject)=>{pendingDialog={decision,resolve,reject};timeout=setTimeout(()=>reject(Error('Expected an unsaved-changes confirmation dialog.')),30000);});
  const operation=action();operation.catch(()=>{});
  try{const dialog=await seen;await operation;await ready();return dialog;}
  finally{clearTimeout(timeout);pendingDialog=null;await operation.catch(()=>{});}
}
async function downloadSave(filename,trigger=()=>page.locator('#save-project').click()){
  const downloading=page.waitForEvent('download',{timeout:30000});await trigger();const download=await downloading;
  assert(download.suggestedFilename().endsWith('.mfx'));const destination=path.join(out,filename+'.mfx');await download.saveAs(destination);assert.equal(await download.failure(),null);await ready();
  return {project:JSON.parse(fs.readFileSync(destination,'utf8')),file:path.relative(root,destination),sha256:hash(fs.readFileSync(destination))};
}
async function chooseFile(filename){const choosing=page.waitForEvent('filechooser');await page.locator('#open-project').click();const chooser=await choosing;await chooser.setFiles(filename);}
async function renameStart(id){await page.locator(`[data-rename="${id}"]`).dblclick();const input=page.locator(`[data-rename="${id}"] input`);await input.waitFor({state:'visible'});await input.click();return input;}
async function selectLayer(id){await page.locator('#tab-layers').click();await page.locator(`[data-layer="${id}"]`).click();await ready();}

(async()=>{
  try{
    browser=await chromium.launch({executablePath:process.env.MFX_CHROMIUM,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
    page=await browser.newPage({viewport:{width:1600,height:1000},acceptDownloads:true});page.setDefaultTimeout(30000);
    page.on('pageerror',error=>report.errors.push(error.message));
    page.on('dialog',async dialog=>{
      const info={type:dialog.type(),message:dialog.message(),at:new Date().toISOString()};report.dialogs.push(info);
      const pending=pendingDialog;
      if(pending&&dialog.type()==='confirm'){
        pendingDialog=null;info.decision=pending.decision;
        try{pending.decision==='accept'?await dialog.accept():await dialog.dismiss();pending.resolve(info);}catch(error){pending.reject(error);}
      }else if(dialog.type()==='beforeunload'){info.decision='dismiss during test cleanup';await dialog.dismiss();}
      else{info.decision='dismiss unexpected dialog';report.errors.push('Unexpected '+dialog.type()+': '+dialog.message());await dialog.dismiss();}
    });
    await page.route('**/*',route=>{const url=route.request().url();let allowed=url.startsWith('data:')||url.startsWith('blob:'+origin);try{allowed=allowed||new URL(url).origin===origin;}catch{}if(allowed)return route.continue();report.remote.push(url);return route.abort();});
    await page.goto(base);await ready();report.browser=await browser.version();
    const served=await page.request.get(base+'/app.js');report.appSHA256=hash(await served.body());assert.equal(report.appSHA256,hash(fs.readFileSync(path.join(root,'public','app.js'))),'Rebuild the embedded launcher before the UI regression run.');
    await page.locator('#new-project').click();await page.waitForFunction(()=>magicEffects.project.layers.length===0);await page.locator('#tab-content').click();
    await page.locator('#add-text').click();await ready();const first=await page.evaluate(()=>magicEffects.selectedId);await field('#layer-text','First editable layer');
    await page.locator('#add-text').click();await ready();const second=await page.evaluate(()=>magicEffects.selectedId);await field('#layer-text','Second editable layer');

    await check('Selected-layer double-click, input click, typing and Enter',async()=>{
      const input=await renameStart(second);await input.fill('Selected layer renamed');await input.press('Enter');await ready();
      assert.equal(await page.evaluate(id=>magicEffects.project.layers.find(l=>l.id===id).name,second),'Selected layer renamed');
      return {id:second};
    });
    await check('Unselected-layer double-click survives selection rerender',async()=>{
      assert.notEqual(await page.evaluate(()=>magicEffects.selectedId),first);const input=await renameStart(first);await input.fill('Unselected layer renamed');await input.press('Enter');await ready();
      assert.equal(await page.evaluate(id=>magicEffects.project.layers.find(l=>l.id===id).name,first),'Unselected layer renamed');
      return {id:first};
    });
    await check('Escape cancels a rename without changing document or undo',async()=>{
      const before=await state();const input=await renameStart(first);await input.fill('This name must be discarded');await input.press('Escape');await ready();
      assert.deepEqual(await state(),before);return {documentAndUndoIdentical:true};
    });
    await check('Blur commits a rename once',async()=>{
      const input=await renameStart(first);await input.fill('Blur committed name');await page.locator('#tab-content').click();await ready();
      assert.equal(await page.evaluate(id=>magicEffects.project.layers.find(l=>l.id===id).name,first),'Blur committed name');
      return {id:first};
    });
    await check('Empty rename preserves its previous name',async()=>{
      await page.locator('#tab-layers').click();const before=await state();const input=await renameStart(first);await input.fill('');await input.press('Enter');await ready();assert.deepEqual(await state(),before);return {documentAndUndoIdentical:true};
    });
    await check('Ctrl/Command+S commits a focused unexposed text edit',async()=>{
      await selectLayer(first);await page.locator('#tab-content').click();const value='Focused text is part of the saved project';await page.locator('#layer-text').fill(value);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'layer-text');
      const saved=await downloadSave('focused-text',()=>page.keyboard.press(shortcut));
      assert.equal(saved.project.layers.find(l=>l.id===first).text,value);assert.deepEqual(saved.project,JSON.parse((await state()).project));assert.equal((await state()).dirty,false);
      return {file:saved.file,sha256:saved.sha256};
    });
    await check('Ctrl/Command+S commits a focused project name',async()=>{
      await page.locator('#project-name').fill('Focused project name');assert.equal(await page.evaluate(()=>document.activeElement.id),'project-name');
      const saved=await downloadSave('focused-project-name',()=>page.keyboard.press(shortcut));assert.equal(saved.project.name,'Focused project name');assert.deepEqual(saved.project,JSON.parse((await state()).project));
      return {file:saved.file,sha256:saved.sha256};
    });
    await check('Ctrl/Command+S commits a focused rename input',async()=>{
      await page.locator('#tab-layers').click();const input=await renameStart(first);await input.fill('Shortcut committed layer name');
      const saved=await downloadSave('focused-layer-rename',()=>page.keyboard.press(shortcut));assert.equal(saved.project.layers.find(l=>l.id===first).name,'Shortcut committed layer name');assert.deepEqual(saved.project,JSON.parse((await state()).project));
      return {file:saved.file,sha256:saved.sha256};
    });
    const fixture=await downloadSave('open-target');const openPath=path.join(root,fixture.file);
    const fixtureJSON=JSON.stringify(fixture.project);
    async function dirtySeed(label){
      if((await state()).dirty)await confirm('accept',()=>chooseFile(openPath));else{await chooseFile(openPath);await ready();}
      await page.waitForFunction(json=>JSON.stringify(magicEffects.project)===json,fixtureJSON);await selectLayer(first);await page.locator('#tab-content').click();
      await field('#layer-text','Unsaved changes for '+label);assert.equal((await state()).dirty,true);assert.equal((await state()).canUndo,true);
    }
    await dirtySeed('New');
    await check('Dirty New: Cancel preserves exact document and undo',async()=>{
      const before=await state();const dialog=await confirm('dismiss',()=>page.locator('#new-project').click());assert.deepEqual(await state(),before);return {dialog:dialog.message,documentAndUndoIdentical:true};
    });
    await check('Dirty New: explicit discard creates a blank document',async()=>{
      await confirm('accept',()=>page.locator('#new-project').click());const after=await state();assert.equal(JSON.parse(after.project).layers.length,0);assert.equal(after.history.length,0);assert.equal(after.future.length,0);assert.equal(after.dirty,false);return {blank:true,undoResetAfterExplicitDiscard:true};
    });
    await dirtySeed('template');await page.locator('#tab-templates').click();const template=await page.evaluate(()=>magicEffects.templates[0].id);
    await check('Dirty gallery selection: Cancel preserves exact document and undo',async()=>{
      const before=await state();await confirm('dismiss',()=>page.locator(`[data-template="${template}"]`).click());assert.deepEqual(await state(),before);return {documentAndUndoIdentical:true};
    });
    await check('Dirty gallery selection: explicit discard opens selected template',async()=>{
      await confirm('accept',()=>page.locator(`[data-template="${template}"]`).click());await page.waitForFunction(id=>magicEffects.project.referenceId===id,template);const after=await state();assert.equal(after.history.length,0);assert.equal(after.dirty,false);return {template,undoResetAfterExplicitDiscard:true};
    });
    await dirtySeed('Open');
    await check('Dirty Open: Cancel after choosing a file preserves document and undo',async()=>{
      const before=await state();await confirm('dismiss',()=>chooseFile(openPath));assert.deepEqual(await state(),before);return {documentAndUndoIdentical:true};
    });
    await check('Dirty Open: explicit discard loads the actual chosen file',async()=>{
      await confirm('accept',()=>chooseFile(openPath));const after=await state();assert.equal(after.project,fixtureJSON);assert.equal(after.history.length,0);assert.equal(after.dirty,false);return {file:fixture.file,exactFileRestored:true,undoResetAfterExplicitDiscard:true};
    });
    assert.deepEqual(report.errors,[]);assert.deepEqual(report.remote,[]);report.status='passed';
  }catch(error){report.status='failed';report.failure={message:error.message,stack:error.stack};if(page)await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});throw error;}
  finally{if(browser)await browser.close();report.completedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,checks:report.checks.length,passed:report.checks.filter(c=>c.passed).length}));}
})().catch(error=>{console.error(error);process.exitCode=1;});
