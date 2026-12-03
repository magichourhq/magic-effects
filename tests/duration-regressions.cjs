// Actual-UI duration regression suite. Run after the owner rebuilds the launcher.
// Engine access is read only. No document API mutators or synthetic output.
const {chromium}=require(process.env.MFX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),base=(process.env.MFX_URL||'http://127.0.0.1:8145').replace(/\/$/,''),origin=new URL(base).origin,out=path.join(root,'evidence/duration-regressions');fs.mkdirSync(out,{recursive:true});
const hash=b=>crypto.createHash('sha256').update(b).digest('hex'),norm=s=>s.replace(/\s/g,'');
const report={schema:'magic-effects/duration-regressions/1',startedAt:new Date().toISOString(),status:'running',method:'Actual UI duration edits, timeline controls, playback and undo/redo. Engine/model access is read only. Preview screenshots are actual browser frames. No human timing claims.',checks:[],dialogs:[],errors:[],remote:[]};
let browser,page;
const write=()=>fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2)+'\n');
const ready=async()=>{await page.waitForFunction(()=>window.magicEffects?.animation?.isLoaded&&!magicEffects.busy);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
const state=()=>page.evaluate(()=>({project:structuredClone(magicEffects.project),history:[...magicEffects.history],future:[...magicEffects.future],frame:magicEffects.frame,playing:magicEffects.playing,dirty:magicEffects.dirty}));
const field=async(sel,value)=>{await page.locator(sel).fill(String(value));await page.locator(sel).press('Tab');await ready();};
const frame=async n=>{await page.locator('#timeline-range').evaluate((el,n)=>{el.value=String(n);el.dispatchEvent(new Event('input',{bubbles:true}));},n);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));};
async function template(id){
 const serial=await page.evaluate(()=>magicEffects.renderSerial);
 await page.locator('#tab-templates').click();const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/templates/'+id+'.mfx'&&r.ok());await page.locator(`[data-template="${id}"]`).click();await(await response).finished();
 await page.waitForFunction(({id,serial})=>magicEffects.project.referenceId===id&&magicEffects.renderSerial>serial&&!magicEffects.dirty&&magicEffects.animation?.isLoaded,{id,serial});await ready();
}
async function check(name,fn){try{report.checks.push({name,passed:true,...await fn()});}catch(e){report.checks.push({name,passed:false,error:e.message});throw e;}finally{write();}}
function retimed(source,duration){
 const p=structuredClone(source),ratio=(Math.round(duration*30)-1)/(Math.round(source.duration*30)-1);p.duration=duration;
 for(const l of p.layers)l.keyframes=[...new Map(l.keyframes.map(k=>{const n={...k,frame:Math.round(k.frame*ratio)};return[n.frame,n];})).values()].sort((a,b)=>a.frame-b.frame);
 return p;
}
async function visiblePreview(name,duration){
 await page.locator('#canvas-summary').click();await page.keyboard.press('Escape');await ready();const f=Math.floor((duration*30-1)/2);await frame(f);
 const dom=await page.evaluate(()=>{
  const svg=document.querySelector('#preview svg');function visible(el){let o=1;for(let p=el;p&&p!==svg.parentElement;p=p.parentElement){const s=getComputedStyle(p);if(s.display==='none'||s.visibility==='hidden')return false;o*=Number(s.opacity||1);}return o>.99;}
  return {frame:magicEffects.frame,rendererFrame:magicEffects.animation.currentFrame,text:[...svg.querySelectorAll('text')].filter(el=>el.textContent.trim()&&!el.closest('defs')&&visible(el)).map(el=>el.textContent).join(''),layers:magicEffects.project.layers.filter(l=>l.visible&&magicEffects.getPose(l.id).opacity>99).map(l=>({id:l.id,type:l.type,name:l.name,text:l.text})),warnings:[...magicEffects.warnings]};
 });
 assert.equal(dom.frame,f);assert.equal(dom.rendererFrame,f);const p=(await state()).project;
 for(const l of p.layers.filter(l=>l.type==='text'))assert(norm(dom.text).includes(norm(l.text)),name+' text missing at retimed hold: '+l.name);
 for(const l of p.layers.filter(l=>l.type==='image'))assert(dom.layers.some(v=>v.id===l.id),name+' logo missing at retimed hold');
 const file=path.join(out,name+'.png');await page.locator('#preview').screenshot({path:file});return {...dom,file:path.relative(root,file)};
}
async function exportMP4(name,duration){
 const hold=Math.floor((duration*30-1)/2);await frame(hold);
 const regions=await page.evaluate(()=>{
  const svg=document.querySelector('#preview svg'),inverse=svg.getCTM().inverse(),normalized=s=>s.replace(/\s/g,'');
  function box(node){const b=node.getBBox(),m=inverse.multiply(node.getCTM()),p=[[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]].map(([x,y])=>new DOMPoint(x,y).matrixTransform(m)),xs=p.map(v=>v.x),ys=p.map(v=>v.y);return{x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)};}
  const groups=[...svg.querySelectorAll('[aria-label]')].filter(g=>g.querySelector('text')&&!g.closest('defs'));
  const text=magicEffects.project.layers.filter(l=>l.type==='text'&&l.visible).map(l=>{const g=groups.find(g=>normalized(g.getAttribute('aria-label'))===normalized(l.text));if(!g)throw Error('Missing text region '+l.name);return{layer:l.name,color:l.color,...box(g)};});
  const image=[...svg.querySelectorAll('image')].filter(g=>!g.closest('defs')).map(g=>({layer:'replaceable logo',color:'#f9df3c',...box(g)}));
  return{text,image,background:magicEffects.project.background,width:magicEffects.project.width,height:magicEffects.project.height};
 });
 assert(regions.image.length>0,'Expected a replaceable raster logo');const file=path.join(out,name+'.mp4');await page.locator('#open-export').click();await page.locator('input[name=format][value=mp4]').check();assert.equal(await page.locator('#export-alpha').isChecked(),false);
 const waiting=page.waitForEvent('download',{timeout:600000});await page.locator('#start-export').click();const download=await waiting;await download.saveAs(file);assert.equal(await download.failure(),null);await page.waitForFunction(()=>!magicEffects.busy&&!document.querySelector('#start-export').disabled);assert.equal(await page.locator('#export-error').isVisible(),false);await page.locator('#export-dialog .modal-close').click();await ready();
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height,avg_frame_rate,nb_frames,pix_fmt:format=duration','-of','json',file],{encoding:'utf8',timeout:60000})),stream=probe.streams[0];assert.equal(stream.codec_name,'h264');assert.equal(stream.width,1920);assert.equal(stream.height,1080);assert.equal(Number(stream.nb_frames),duration*30);assert.equal(stream.avg_frame_rate,'30/1');assert(Math.abs(Number(probe.format.duration)-duration)<.04);
 execFileSync('ffmpeg',['-v','error','-threads','2','-i',file,'-f','null','-'],{timeout:180000,stdio:['ignore','pipe','pipe']});
 const png=path.join(out,name+'-decoded-frame-'+hold+'.png');execFileSync('ffmpeg',['-v','error','-threads','2','-i',file,'-vf','select=eq(n\\,'+hold+')','-vsync','0','-frames:v','1','-threads','2','-y',png],{timeout:90000,stdio:['ignore','pipe','pipe']});
 const python=String.raw`import json,sys,math
from PIL import Image,ImageChops,ImageStat
p=json.loads(sys.argv[2]);im=Image.open(sys.argv[1]).convert('RGB')
def count(region,color,tolerance,near):
 target=Image.new('RGB',region.size,tuple(bytes.fromhex(color.lstrip('#'))));c=ImageChops.difference(region,target).split();d=ImageChops.lighter(ImageChops.lighter(c[0],c[1]),c[2]);return d.point(lambda x:255 if (x<=tolerance if near else x>tolerance) else 0).histogram()[255]
visible=count(im,p['background'],22,False);assert visible>1000,'Decoded frame is blank'
checks=[]
for item in p['text']+p['image']:
 x0=max(0,math.floor(item['x'])-2);y0=max(0,math.floor(item['y'])-2);x1=min(im.width,math.ceil(item['x']+item['width'])+2);y1=min(im.height,math.ceil(item['y']+item['height'])+2)
 assert x1>x0 and y1>y0,'Empty geometry';region=im.crop((x0,y0,x1,y1));n=count(region,item['color'],70,True);assert n>=max(3,int(region.width*region.height*.001)),'Missing foreground for '+item['layer'];checks.append({'layer':item['layer'],'matchingForegroundPixels':n,'regionPixels':region.width*region.height})
print(json.dumps({'visibleForegroundPixels':visible,'regions':checks,'rgbStdDev':ImageStat.Stat(im).stddev}))`;
 const pixel=JSON.parse(execFileSync('python3',['-c',python,png,JSON.stringify(regions)],{encoding:'utf8',timeout:60000}));return{file:path.relative(root,file),bytes:fs.statSync(file).size,sha256:hash(fs.readFileSync(file)),frames:duration*30,duration,probe,fullDecodePassed:true,decodedSample:{frame:hold,seconds:hold/30,file:path.relative(root,png),...pixel},regions};
}
async function freshTitle(){await page.locator('#new-project').click();await page.waitForFunction(()=>magicEffects.project.layers.length===0);await ready();await page.locator('#tab-layers').click();await page.locator('#add-text').click();await ready();await page.locator('#tab-content').click();await field('#layer-text','DURATION CHECK TITLE');}
(async()=>{try{
 browser=await chromium.launch({executablePath:process.env.MFX_CHROMIUM,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});page=await browser.newPage({viewport:{width:1600,height:1000},acceptDownloads:true});page.setDefaultTimeout(30000);
 page.on('pageerror',e=>report.errors.push(e.message));page.on('dialog',async d=>{report.dialogs.push({type:d.type(),message:d.message(),decision:d.type()==='confirm'?'accept fixture replacement':'dismiss'});if(d.type()==='confirm')await d.accept();else await d.dismiss();});
 await page.route('**/*',r=>{const u=r.request().url();let ok=u.startsWith('data:')||u.startsWith('blob:'+origin);try{ok=ok||new URL(u).origin===origin;}catch{}if(ok)return r.continue();report.remote.push(u);return r.abort();});await page.goto(base);await ready();report.browser=await browser.version();report.sourceHashes={};
 for(const f of ['app.js','engine.js','index.html','style.css']){const b=await(await page.request.get(base+'/'+f)).body();report.sourceHashes[f]=hash(b);assert.equal(hash(b),hash(fs.readFileSync(path.join(root,'public',f))),'Stale embedded '+f);}
 for(const id of ['kinetic-title','lower-third','logo-reveal'])for(const duration of [1,5,30])await check(id+' at '+duration+' seconds preserves motion and readable hold',async()=>{
  await template(id);await frame(75);const before=await state();await field('#duration',duration);const after=await state();assert.deepEqual(after.project,retimed(before.project,duration));assert.equal(after.frame,Math.round(before.frame*(duration*30-1)/(before.project.duration*30-1)));assert.equal(after.playing,false);
  for(const l of after.project.layers){assert.equal(l.keyframes[0].frame,0);assert.equal(l.keyframes.at(-1).frame,duration*30-1);}
  const expectedText=before.project.layers.filter(l=>l.type==='text').map(l=>({id:l.id,text:l.text}));const preview=await visiblePreview(id+'-'+duration+'s',duration);
  let undoRedo='unchanged duration';if(duration!==5){await page.locator('#undo').click();await ready();assert.deepEqual((await state()).project,before.project);await page.locator('#redo').click();await ready();assert.deepEqual((await state()).project,after.project);undoRedo='exact documents restored';}
  return {duration,expectedText,sourceTextPreserved:true,keyframes:after.project.layers.map(l=>({id:l.id,frames:l.keyframes.map(k=>k.frame)})),normalizedPlayhead:after.frame,preview,undoRedo};
 });
 await check('Duration change pauses an actively playing preview and preserves normalized playhead',async()=>{
  await template('logo-reveal');await frame(75);await page.locator('#play').click();await page.waitForFunction(()=>magicEffects.playing&&magicEffects.frame>78);
  await page.locator('#duration').evaluate(el=>el.addEventListener('change',()=>{window.mfxDurationBefore={frame:magicEffects.frame,duration:magicEffects.project.duration,playing:magicEffects.playing};},{once:true,capture:true}));await field('#duration',30);const old=await page.evaluate(()=>window.mfxDurationBefore),after=await state();assert.equal(old.playing,true);assert.equal(after.playing,false);assert.equal(after.frame,Math.round(old.frame*899/(old.duration*30-1)));return {before:old,after:{frame:after.frame,playing:after.playing,duration:after.project.duration}};
 });
 await check('Invalid UI durations preserve exact document, undo and redo history',async()=>{
  await template('kinetic-title');await field('#duration',1);await page.locator('#undo').click();await ready();const before=await state();assert(before.future.length>0);for(const value of ['0','31','']){await field('#duration',value);assert.deepEqual(await state(),before,'Invalid duration changed state: '+JSON.stringify(value));}return {values:['0','31','empty'],documentHistoryFutureFrameIdentical:true};
 });
 await freshTitle();for(const duration of [1,5,30])await check('New static title at '+duration+' seconds',async()=>{const before=(await state()).project;await field('#duration',duration);const after=(await state()).project;assert.deepEqual(after,retimed(before,duration));assert.equal(after.layers[0].keyframes.length,0);return {duration,preview:await visiblePreview('new-static-'+duration+'s',duration)};});
 await check('New three-key opacity pulse retains its peak and endpoints when shrunk and extended',async()=>{
  await field('#duration',5);await page.locator('#tab-layers').click();const id=(await state()).project.layers[0].id;await page.locator(`[data-layer="${id}"]`).click();await page.locator('#tab-animate').click();if(await page.locator('#record').getAttribute('aria-pressed')!=='true')await page.locator('#record').click();
  for(const [f,o]of[[0,0],[75,100],[149,0]]){await frame(f);await field('#transform-opacity',o);}const original=(await state()).project;assert.deepEqual(original.layers[0].keyframes.map(k=>[k.frame,k.opacity]),[[0,0],[75,100],[149,0]]);
  const stages=[];for(const duration of [1,30,5]){const before=(await state()).project;await field('#duration',duration);const after=(await state()).project;assert.deepEqual(after,retimed(before,duration));assert.equal(after.layers[0].keyframes.length,3);const peak=after.layers[0].keyframes.find(k=>k.opacity===100);assert(peak);await frame(peak.frame);const read=await page.evaluate(()=>({pose:magicEffects.getPose(magicEffects.project.layers[0].id),text:[...document.querySelectorAll('#preview text')].map(t=>t.textContent).join('')}));assert(Math.abs(read.pose.opacity-100)<.000001,'Pulse peak opacity differs from100');assert(norm(read.text).includes('DURATIONCHECKTITLE'));stages.push({duration,keys:after.layers[0].keyframes.map(k=>[k.frame,k.opacity])});await page.locator('#undo').click();await ready();assert.deepEqual((await state()).project,before);await page.locator('#redo').click();await ready();assert.deepEqual((await state()).project,after);}
  return {stages,allThreeKeysPreserved:true,undoRedoExact:true};
 });
 await check('Actual one-second logo-reveal MP4 retains readable text and logo',async()=>{await template('logo-reveal');await field('#duration',1);return await exportMP4('logo-reveal-1s',1);});
 await check('Actual thirty-second title MP4 retains title and logo beyond five seconds',async()=>{await template('kinetic-title');await field('#duration',30);return await exportMP4('kinetic-title-30s',30);});
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.remote,[]);report.status='passed';
}catch(e){report.status='failed';report.failure={message:e.message,stack:e.stack};if(page)await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});throw e;}
finally{if(browser)await browser.close();report.completedAt=new Date().toISOString();write();console.log(JSON.stringify({status:report.status,checks:report.checks.length,passed:report.checks.filter(c=>c.passed).length}));}
})().catch(e=>{console.error(e);process.exitCode=1;});
