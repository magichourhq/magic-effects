import {MFX} from './engine.js';

const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const round = (n, precision = 1) => Number(Number(n).toFixed(precision));
const icons = {
  plus:'<path d="M12 5v14M5 12h14"/>',folder:'<path d="M3 6h6l2 3h10l-3 11H3z"/><path d="M3 9V4h6l2 2h8v3"/>',save:'<path d="M4 3h13l3 3v15H4z"/><path d="M8 3v6h8V3M8 21v-8h8v8"/>',undo:'<path d="m8 4-5 5 5 5M3 9h11a6 6 0 0 1 0 12"/>',redo:'<path d="m16 4 5 5-5 5M21 9H10a6 6 0 0 0 0 12"/>',export:'<path d="M12 15V3m-4 4 4-4 4 4M5 12v9h14v-9"/>',text:'<path d="M4 5h16M12 5v15M8 20h8"/>',square:'<rect x="4" y="4" width="16" height="16" rx="2"/>',image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 6-6 4 4 3-3 5 5"/>', 'arrow-up':'<path d="m6 10 6-6 6 6M12 4v16"/>','arrow-down':'<path d="m6 14 6 6 6-6M12 20V4"/>','arrow-right':'<path d="M4 12h16m-6-6 6 6-6 6"/>',copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 8V3H3v12h5"/>',trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',unlock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0M12 14v3"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.2"/>','safe-area':'<path d="M8 3H3v5M16 3h5v5M21 16v5h-5M8 21H3v-5"/><rect x="7" y="7" width="10" height="10" rx="1"/>',checker:'<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/><path fill="currentColor" stroke="none" d="M3 3h6v6H3zm12 0h6v6h-6zM9 9h6v6H9zm-6 6h6v6H3zm12 0h6v6h-6z"/>','chevron-down':'<path d="m7 10 5 5 5-5"/>',sparkles:'<path d="m12 2 2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8zM20 2v4M18 4h4"/>','skip-back':'<path d="M5 4v16M19 5l-10 7 10 7z"/>','skip-end':'<path d="M19 4v16M5 5l10 7-10 7z"/>',play:'<path d="m7 4 13 8-13 8z"/>',pause:'<path d="M7 4h3v16H7zM14 4h3v16h-3z"/>',shield:'<path d="m12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6z"/><path d="m8 12 3 3 5-6"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',film:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4"/>',frames:'<rect x="3" y="7" width="14" height="14" rx="2"/><path d="M7 7V3h14v14h-4"/>',eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12"/><circle cx="12" cy="12" r="3"/>','eye-off':'<path d="m3 3 18 18M9.5 5.3A12 12 0 0 1 12 5c6 0 10 7 10 7a19 19 0 0 1-3 3.6M6 6.5A22 22 0 0 0 2 12s4 7 10 7a14 14 0 0 0 5.5-1.3M10 10a3 3 0 0 0 4 4"/>','align-left':'<path d="M4 5h16M4 10h10M4 15h16M4 20h10"/>','align-center':'<path d="M4 5h16M7 10h10M4 15h16M7 20h10"/>','align-right':'<path d="M4 5h16M10 10h10M4 15h16M10 20h10"/>',diamond:'<path d="m12 3 9 9-9 9-9-9z"/>',warning:'<path d="m12 3 10 18H2zM12 9v5M12 17v.2"/>',mouse:'<rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 2v7M6 9h12"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.square}</svg>`;
function renderIcons(parent = document) {$$('[data-icon]', parent).forEach(node => {node.innerHTML = icon(node.dataset.icon);});}
renderIcons();

let engine;
let leftTab = 'templates';
let inspectorTab = 'content';
let autoKey = false;
let selectedKey = null;
let activeTemplate = null;
let imageTarget = null;
let exportController = null;
let toastTimer;
let renderPending = false;
let canvasDrag = null;
let timelineDrag = null;

const layerById = id => engine?.project.layers.find(layer => layer.id === id);
const selectedLayer = () => layerById(engine?.selectedId);
const maxFrame = () => Math.max(0, Math.round(engine.project.duration * engine.project.fps) - 1);
const timecode = frame => {const fps=engine?.project.fps || 30; const seconds=Math.floor(Math.max(0,frame)/fps);return `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}:${String(Math.max(0,frame)%fps).padStart(2,'0')}`;};
function status(message) {$('#status-message').innerHTML = `<span class="status-dot"></span> ${escape(message)}`;}
function toast(message) {clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').hidden=false;toastTimer=setTimeout(()=>{$('#toast').hidden=true;},4000);}
async function action(label, callback) {try {const result=await callback();if(label)status(label);return result;}catch(error){const message=error?.message || String(error);status(message);toast(message);return undefined;}}
function busyGuard() {if(!engine)return true;if(engine.busy){toast('Wait for the export, or cancel it to keep editing.');return true;}return false;}
function confirmReplace() {return !engine.dirty || window.confirm('This project has unsaved changes. Discard them and open another project? Choose Cancel to save your current project first.');}
function preserveFocus(callback) {
  const focused=document.activeElement;const id=focused?.id;const selection=focused && ['INPUT','TEXTAREA'].includes(focused.tagName) ? {start:focused.selectionStart,end:focused.selectionEnd}:null;
  callback();
  if(id && focused!==document.activeElement){const next=document.getElementById(id);if(next && !next.disabled){next.focus({preventScroll:true});if(selection?.start!=null && typeof next.setSelectionRange==='function'){try{next.setSelectionRange(selection.start,selection.end);}catch{}}}}
}
function scheduleRender() {if(renderPending)return;renderPending=true;requestAnimationFrame(()=>{renderPending=false;renderAll();});}
function setLeftTab(tab) {leftTab=tab;for(const name of ['templates','layers']){const active=name===tab;$('#tab-'+name).classList.toggle('active',active);$('#tab-'+name).setAttribute('aria-selected',String(active));$('#'+name+'-pane').hidden=!active;}}
function setInspectorTab(tab) {inspectorTab=tab;for(const name of ['content','animate']){const active=name===tab;$('#tab-'+name).classList.toggle('active',active);$('#tab-'+name).setAttribute('aria-selected',String(active));}renderInspector();}

function renderTemplates() {
  $('#template-count').textContent=engine.templates.length;
  $('#template-list').innerHTML=engine.templates.map((template,index)=>{
    const name=template.name || template.id;
    const short=template.id.includes('lower')?'Names, roles & a strong first impression':template.id.includes('logo')?'A mark worth making an entrance': 'Big words. Beautifully in motion.';
    const image=template.poster?`<img src="templates/${encodeURIComponent(template.poster)}" alt="${escape(name)} ${template.referenceThumbnail?'reference design':'preview'}" loading="lazy">`:`<span class="thumb-big">${escape(name)}</span>`;
    return `<button class="template-card ${template.id===activeTemplate?'active':''}" data-template="${escape(template.id)}" aria-label="Use ${escape(name)} template" aria-pressed="${template.id===activeTemplate}"><span class="template-thumb actual-thumb">${image}<span class="template-index">0${index+1}</span><span class="thumb-caption">${template.referenceThumbnail?'REFERENCE DESIGN':'PREVIEW'}</span></span><span class="template-card-info"><span>${escape(name)}</span><span>5 SEC ${icon('arrow-right')}</span></span><span class="template-card-description">${escape(short)}</span></button>`;
  }).join('');
}
function renderLayers() {
  const layers=engine.project.layers;
  $('#layer-count').textContent=layers.length;$('#layer-total').textContent=`${layers.length} ${layers.length===1?'layer':'layers'}`;
  $('#layer-list').innerHTML=layers.length?layers.map(layer=>`<div class="layer-item ${layer.id===engine.selectedId?'selected':''} ${!layer.visible?'hidden-layer':''}" data-layer="${escape(layer.id)}" role="option" tabindex="0" aria-selected="${layer.id===engine.selectedId}" aria-label="${escape(layer.name)}${layer.locked?', locked':''}"><span class="layer-kind">${icon(layer.type==='text'?'text':layer.type==='image'?'image':'square')}</span><span class="layer-name" data-rename="${escape(layer.id)}" title="Double-click to rename">${escape(layer.name)}</span>${layer.slot?'<i class="slot-indicator" title="Reusable content slot"></i>':''}<button class="icon-button" data-visibility="${escape(layer.id)}" title="${layer.visible?'Hide':'Show'} layer" aria-label="${layer.visible?'Hide':'Show'} ${escape(layer.name)}">${icon(layer.visible?'eye':'eye-off')}</button><button class="icon-button" data-lock="${escape(layer.id)}" title="${layer.locked?'Unlock':'Lock'} layer" aria-label="${layer.locked?'Unlock':'Lock'} ${escape(layer.name)}">${icon(layer.locked?'lock':'unlock')}</button></div>`).join(''):`<div class="empty-state">${icon('square')}<strong>A blank canvas, all yours.</strong>Add a text, shape, or image layer to get started.</div>`;
  const selected=selectedLayer();const index=layers.findIndex(layer=>layer.id===engine.selectedId);
  $('#layer-up').disabled=!selected || selected.locked || index===0 || engine.busy;
  $('#layer-down').disabled=!selected || selected.locked || index===layers.length-1 || engine.busy;
  $('#duplicate-layer').disabled=!selected || engine.busy;$('#delete-layer').disabled=!selected || selected.locked || engine.busy;
}
function numericField(id,label,value,options={}) {const {unit='',min='',max='',step='0.1',transform='',layerProp='',disabled=false}=options;return `<label class="field"><span>${escape(label)}</span><div class="input-with-unit"><input id="${id}" type="number" value="${round(value,2)}" ${min!==''?`min="${min}"`:''} ${max!==''?`max="${max}"`:''} step="${step}" ${transform?`data-transform="${transform}"`:''} ${layerProp?`data-layer-prop="${layerProp}"`:''} ${disabled?'disabled':''}>${unit?`<span>${escape(unit)}</span>`:''}</div></label>`;}
function colorField(id,label,value,property) {return `<label class="field"><span>${label}</span><div class="color-control"><input id="${id}" type="color" value="${escape(value)}" data-${property}="color" aria-label="${label}"><input id="${id}-hex" type="text" value="${escape(value).toUpperCase()}" data-${property}="hex" maxlength="7" aria-label="${label} hex value" spellcheck="false"></div></label>`;}
function imageSlot(layer,asSlot=true){return `<div class="slot-field"><div class="slot-label"><span>${escape(asSlot?layer.slot:'Image')}</span><span class="slot-symbol">IMAGE SLOT</span></div><button class="image-slot-preview" data-image="${escape(layer.id)}" aria-label="Replace ${escape(layer.name)}">${layer.asset?`<img src="${escape(layer.asset)}" alt="${escape(layer.name)}">`:`<span class="image-placeholder">${icon('image')}Choose your logo</span>`}</button><div class="image-slot-actions"><button class="link-button" data-image="${escape(layer.id)}">${layer.asset?'Replace image':'Choose image'} ${icon('arrow-right')}</button><span class="muted">PNG, JPG, WebP</span></div></div>`;}
function textSlot(layer){return `<label class="slot-field"><span class="slot-label"><span>${escape(layer.slot)}</span><span class="slot-symbol">TEXT SLOT</span></span><textarea id="slot-${escape(layer.id)}" data-slot-layer="${escape(layer.id)}" rows="2" maxlength="2000" ${layer.locked?'disabled':''}>${escape(layer.text)}</textarea><span class="character-count">${layer.text.length} characters · Auto fit</span></label>`;}
function renderInspector() {
  if(!engine)return;
  const layer=selectedLayer();const p=engine.project;const disabled=layer?.locked || engine.busy;
  preserveFocus(()=>{
    let html='';
    if(inspectorTab==='content'){
      const slots=p.layers.filter(l=>l.slot && ['text','image'].includes(l.type)).sort((a,b)=>(a.type==='image')-(b.type==='image')||a.y-b.y);
      html+=`<section class="inspector-section"><div class="inspector-section-heading"><h3>Your content</h3><span>${slots.length} ${slots.length===1?'SLOT':'SLOTS'}</span></div>${slots.length?slots.map(l=>l.type==='text'?textSlot(l):imageSlot(l)).join(''):`<div class="empty-state">${icon('text')}<strong>Give it your words.</strong>Select a text or image layer and expose a slot to make your design reusable.</div>`}<div class="version-tip">${icon('sparkles')}<span>Swap your content. The motion stays in place. Save a copy to keep every version.</span></div></section>`;
      if(layer){
        html+=`<section class="inspector-section"><div class="inspector-section-heading"><h3 class="selected-layer-label">${icon(layer.type==='text'?'text':layer.type==='image'?'image':'square')}${escape(layer.name)}</h3>${layer.locked?'<span>LOCKED</span>':'<span>LAYER</span>'}</div>`;
        if(layer.type==='text'){
          if(!layer.slot)html+=`<label class="slot-field"><span class="slot-label">Text</span><textarea id="layer-text" data-layer-prop="text" maxlength="2000" ${disabled?'disabled':''}>${escape(layer.text)}</textarea></label>`;
          html+=`<label class="field"><span>Requested font</span><input id="font-family" data-layer-prop="font" type="text" value="${escape(layer.font)}" ${disabled?'disabled':''} spellcheck="false" list="font-options"><datalist id="font-options"><option value="MFX Sans"></datalist></label>`;
          if(layer.font!=='MFX Sans')html+=`<p class="mini-notice">${escape(layer.font)} is unavailable. Bundled MFX Sans is used in your preview and export.</p>`;
          html+=`<div class="field-grid two">${numericField('font-size','Font size',layer.fontSize,{unit:'px',min:12,max:360,step:1,layerProp:'fontSize',disabled})}<label class="field"><span>Weight</span><select id="font-weight" data-layer-prop="fontWeight" ${disabled?'disabled':''}><option value="700" ${layer.fontWeight===700?'selected':''}>Bold</option><option value="400" ${layer.fontWeight===400?'selected':''}>Regular</option></select></label></div><div class="field-grid two">${colorField('text-color','Text color',layer.color,'layer-color')}<label class="field"><span>Alignment</span><div class="align-control">${['left','center','right'].map(align=>`<button type="button" data-align="${align}" class="${layer.align===align?'active':''}" aria-label="Align ${align}" aria-pressed="${layer.align===align}" ${disabled?'disabled':''}>${icon('align-'+align)}</button>`).join('')}</div></label></div><div class="field-grid two">${numericField('box-width','Text box width',layer.w*100,{unit:'%',min:.5,max:200,layerProp:'w',disabled})}${numericField('box-height','Text box height',layer.h*100,{unit:'%',min:.5,max:200,layerProp:'h',disabled})}</div>${numericField('max-lines','Maximum lines',layer.maxLines,{min:1,max:6,step:1,layerProp:'maxLines',disabled})}<p class="panel-hint">Text wraps and shrinks to fit its box. Font size is the preferred size at 1080p.</p>`;
        }else if(layer.type==='image'){
          if(!layer.slot)html+=imageSlot(layer,false);
          html+=`<div class="field-grid two">${numericField('image-width','Image box width',layer.w*100,{unit:'%',min:.5,max:200,layerProp:'w',disabled})}${numericField('image-height','Image box height',layer.h*100,{unit:'%',min:.5,max:200,layerProp:'h',disabled})}</div><p class="panel-hint">Your image keeps its proportions inside this box.</p>`;
        }else{
          html+=`<label class="field"><span>Shape</span><select id="shape-type" data-layer-prop="shape" ${disabled?'disabled':''}><option value="rect" ${layer.shape==='rect'?'selected':''}>Rectangle</option><option value="ellipse" ${layer.shape==='ellipse'?'selected':''}>Ellipse</option></select></label><div class="field-grid two">${numericField('shape-width','Width',layer.w*100,{unit:'%',min:.5,max:200,layerProp:'w',disabled})}${numericField('shape-height','Height',layer.h*100,{unit:'%',min:.5,max:200,layerProp:'h',disabled})}</div>${colorField('shape-color','Fill color',layer.color,'layer-color')}${layer.shape==='rect'?numericField('shape-radius','Corner radius',layer.radius,{unit:'px',min:0,max:300,step:1,layerProp:'radius',disabled}):''}`;
        }
        if(['text','image'].includes(layer.type))html+=`<div class="expose-slot"><label class="checkbox-row"><input id="expose-slot" type="checkbox" ${layer.slot?'checked':''} ${disabled?'disabled':''}><span>Expose as a reusable slot</span></label>${layer.slot?`<label class="field slot-name-field"><span>Slot name</span><input id="slot-name" type="text" value="${escape(layer.slot)}" maxlength="80" ${disabled?'disabled':''}></label>`:''}</div>`;
        html+='</section>';
      }
      html+=`<section class="inspector-section"><div class="inspector-section-heading"><h3>Canvas</h3><span>PROJECT</span></div>${colorField('background-color','Background',p.background,'background')}<p class="panel-hint">Use a transparent export to place your graphic over video.</p></section>`;
    }else if(layer){
      const pose=engine.getPose(layer.id);const key=layer.keyframes.find(k=>k.frame===engine.frame);
      html+=`<section class="inspector-section"><div class="inspector-section-heading"><h3 class="selected-layer-label">${icon(layer.type==='text'?'text':layer.type==='image'?'image':'square')}${escape(layer.name)}</h3><span>${layer.locked?'LOCKED':'TRANSFORM'}</span></div><div class="keyframe-info"><span>At <strong id="pose-time">${timecode(engine.frame)}</strong></span><span id="pose-key-status">${key?'On a keyframe':layer.keyframes.length?`${layer.keyframes.length} keyframes`:'No keyframes yet'}</span></div><div class="field-grid two">${numericField('position-x','Position X',pose.x*100,{unit:'%',transform:'x',disabled})}${numericField('position-y','Position Y',pose.y*100,{unit:'%',transform:'y',disabled})}</div><div class="field-grid two">${numericField('transform-scale','Scale',pose.scale,{unit:'%',min:0,max:1000,transform:'scale',disabled})}${numericField('transform-rotation','Rotation',pose.rotation,{unit:'°',transform:'rotation',disabled})}</div>${numericField('transform-opacity','Opacity',pose.opacity,{unit:'%',min:0,max:100,step:1,transform:'opacity',disabled})}<div class="field-grid two">${numericField('animate-width','Box width',layer.w*100,{unit:'%',min:.5,max:200,layerProp:'w',disabled})}${numericField('animate-height','Box height',layer.h*100,{unit:'%',min:.5,max:200,layerProp:'h',disabled})}</div><p class="panel-hint">${autoKey?'Auto-key is on. Transform changes create a keyframe at the playhead.':'Move the whole animation, or turn on Auto-key to animate a change at the playhead.'}</p></section><section class="inspector-section"><div class="inspector-section-heading"><h3>Motion</h3><span>KEYFRAMES</span></div><label class="field"><span>Ease to the next keyframe</span><select id="easing" ${disabled?'disabled':''}>${['linear','ease-in','ease-out','ease-in-out','hold'].map(value=>`<option value="${value}" ${(key?.easing || pose.easing || 'ease-out')===value?'selected':''}>${({'linear':'Linear','ease-in':'Ease in','ease-out':'Ease out','ease-in-out':'Ease in & out','hold':'Hold'})[value]}</option>`).join('')}</select></label><button class="keyframe-button" id="add-keyframe" ${disabled?'disabled':''}>${icon('diamond')}<span>${key?'Update':'Add'} keyframe at ${timecode(engine.frame)}</span></button><button class="keyframe-delete" id="delete-keyframe" ${!key || disabled?'disabled':''}>Remove keyframe at playhead</button><p class="panel-hint">Scrub to another frame, change a transform, and add a keyframe. Drag diamonds in the timeline to adjust timing.</p></section>`;
    }else html=`<div class="empty-state">${icon('mouse')}<strong>Choose something to move.</strong>Select a layer on the canvas or in the Layers panel to edit its animation.</div>`;
    $('#inspector-content').innerHTML=html;
    if(engine.busy)$$('input,textarea,select,button',$('#inspector-content')).forEach(node=>node.disabled=true);
  });
}
function renderTimeline(){
  const p=engine.project;
  $('#track-labels').innerHTML=p.layers.map(layer=>`<div class="track-label ${layer.id===engine.selectedId?'selected':''}" data-track-label="${escape(layer.id)}" title="${escape(layer.name)}"><span>${icon(layer.type==='text'?'text':layer.type==='image'?'image':'square')}</span><span>${escape(layer.name)}</span></div>`).join('');
  const max=maxFrame();const ticks=Math.max(5,Math.ceil(p.duration));
  $('#timeline-ruler').innerHTML=Array.from({length:ticks+1},(_,i)=>{const seconds=i*p.duration/ticks;const f=Math.min(max,Math.round(seconds*p.fps));return `<div class="ruler-tick" style="left:${f/max*100}%"><span>${round(seconds,1)}s</span></div>`;}).join('');
  $('#timeline-tracks').innerHTML=p.layers.map(layer=>`<div class="timeline-track ${layer.id===engine.selectedId?'selected':''}" data-track="${escape(layer.id)}"><div class="track-span"></div>${layer.keyframes.map(key=>`<button class="keyframe ${key.easing==='hold'?'hold':''} ${selectedKey?.id===layer.id && selectedKey?.frame===key.frame?'active':''}" style="left:${key.frame/max*100}%" data-key-layer="${escape(layer.id)}" data-key-frame="${key.frame}" title="${escape(layer.name)} · ${timecode(key.frame)} · ${escape(key.easing)}" aria-label="${escape(layer.name)} keyframe at ${timecode(key.frame)}" ${layer.locked?'disabled':''}></button>`).join('')}</div>`).join('');
  $('#timeline-range').max=max;$('#timeline-range').value=engine.frame;
  $('#transport-duration').textContent='/ '+timecode(Math.round(p.duration*p.fps));
  $('#duration').value=p.duration;
  $('#timeline-hint').textContent=autoKey?'Auto-key is on':selectedLayer()?'Add a keyframe to make it move':'Select a layer to shape its motion';
  updateFrame();
}
function updateFrame(){
  if(!engine)return;
  const frame=engine.frame;$('#timecode').textContent=timecode(frame);$('#timeline-range').value=frame;
  $('#playhead').style.left=`${frame/maxFrame()*100}%`;
  const layer=selectedLayer();
  if(layer && inspectorTab==='animate'){
    const pose=engine.getPose(layer.id);const key=layer.keyframes.find(k=>k.frame===frame);
    $$('[data-transform]').forEach(input=>{if(input!==document.activeElement)input.value=round(pose[input.dataset.transform]*(input.dataset.transform==='x'||input.dataset.transform==='y'?100:1),2);});
    if($('#pose-time'))$('#pose-time').textContent=timecode(frame);
    if($('#pose-key-status'))$('#pose-key-status').textContent=key?'On a keyframe':`${layer.keyframes.length} keyframes`;
    if($('#add-keyframe span'))$('#add-keyframe span').textContent=`${key?'Update':'Add'} keyframe at ${timecode(frame)}`;
    if($('#delete-keyframe'))$('#delete-keyframe').disabled=!key||layer.locked||engine.busy;
    if($('#easing') && $('#easing')!==document.activeElement)$('#easing').value=key?.easing || pose.easing || 'ease-out';
  }
  updateSelectionOverlay();
}
function updatePlay(){const playing=engine.playing;$('#play').innerHTML=icon(playing?'pause':'play');$('#play').setAttribute('aria-label',playing?'Pause':'Play');$('#play').title=`${playing?'Pause':'Play'} (Space)`;$('#stage-help').innerHTML=playing?'<span class="previewing-indicator"></span> Previewing your motion':'<kbd>Space</kbd> to preview';}
function fitStage(){
  if(!engine)return;
  const area=$('#stage-area');const style=getComputedStyle(area);const w=area.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);const h=Math.max(80,area.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom)-62);const ratio=engine.project.width/engine.project.height;const width=Math.min(w,h*ratio);$('#stage').style.width=`${Math.max(50,width)}px`;$('#stage').style.aspectRatio=String(ratio);$('#zoom-label').textContent=`${Math.round(width/engine.project.width*100)}%`;updateSelectionOverlay();
}
function updateSelectionOverlay(){
  const layer=selectedLayer();if(!layer||!layer.visible){$('#selection-overlay').innerHTML='';return;}
  const pose=engine.getPose(layer.id);const scale=pose.scale/100;const w=layer.w*100*scale;const h=layer.h*100*scale;const align=layer.type==='text'?layer.align:'center';const left=pose.x*100-(align==='center'?w/2:align==='right'?w:0);const top=pose.y*100-h/2;const origin=align==='left'?'0% 50%':align==='right'?'100% 50%':'50% 50%';
  $('#selection-overlay').innerHTML=`<div class="selection-box ${layer.locked?'locked':''}" data-canvas-layer="${escape(layer.id)}" style="left:${left}%;top:${top}%;width:${w}%;height:${h}%;transform:rotate(${pose.rotation}deg);transform-origin:${origin}"><span class="selection-name">${escape(layer.name)}${layer.locked?' · Locked':''}</span><span class="corner"></span></div>`;
}
function renderAll(){
  if(!engine)return;
  preserveFocus(()=>{renderTemplates();renderLayers();renderInspector();});
  renderTimeline();
  if($('#project-name')!==document.activeElement)$('#project-name').value=engine.project.name;
  $('#save-indicator').textContent=engine.dirty?'Unsaved changes':'Local project';
  $('#undo').disabled=!engine.canUndo || engine.busy;$('#redo').disabled=!engine.canRedo || engine.busy;
  $('#save-project').disabled=engine.busy;$('#open-project').disabled=engine.busy;$('#new-project').disabled=engine.busy;
  $('#canvas-summary').innerHTML=`${engine.project.width} × ${engine.project.height} <i>·</i> ${engine.project.fps} fps`;
  const size=`${engine.project.width}x${engine.project.height}`;$('#canvas-size').value=$$('option',$('#canvas-size')).some(option=>option.value===size)?size:'custom';
  $('#stage').classList.toggle('checker',engine.previewAlpha);$('#transparency').setAttribute('aria-pressed',String(engine.previewAlpha));
  const warnings=engine.warnings || [];$('#warnings-bar').hidden=!warnings.length;$('#warnings-bar').innerHTML=icon('warning')+warnings.map(escape).join('<br>');
  fitStage();updatePlay();updateExportSummary();
}
function changeTransform(property,value){
  const layer=selectedLayer();if(!layer||layer.locked||busyGuard())return;
  const desired=Number(value)/(['x','y'].includes(property)?100:1);if(!Number.isFinite(desired))return;
  if(autoKey)engine.addKeyframe(layer.id,{frame:engine.frame,[property]:desired,easing:$('#easing')?.value||'ease-out'});
  else{const pose=engine.getPose(layer.id);engine.changeLayer(layer.id,{[property]:(layer[property]??(property==='scale'||property==='opacity'?100:0))+desired-pose[property]});}
}
function uniqueSlotName(preferred,id){let name=preferred.trim()||'Content';let i=2;while(engine.project.layers.some(layer=>layer.id!==id&&layer.slot===name))name=`${preferred.trim()||'Content'} ${i++}`;return name;}
function newProject(){if(busyGuard()||!confirmReplace())return;activeTemplate=null;selectedKey=null;action('Started a blank composition',()=>engine.load(MFX.defaultProject()));setLeftTab('layers');}
function addLayer(type){if(busyGuard())return;action('Added '+type+' layer',()=>{const id=engine.addLayer(type);setLeftTab('layers');if(type==='image'){imageTarget=id;$('#image-input').click();}return id;});}
function pickImage(id){if(busyGuard())return;const layer=layerById(id);if(layer?.locked){toast('Unlock this layer before replacing its image.');return;}imageTarget=id;$('#image-input').value='';$('#image-input').click();}

$('#tab-templates').addEventListener('click',()=>setLeftTab('templates'));$('#tab-layers').addEventListener('click',()=>setLeftTab('layers'));
$('#tab-content').addEventListener('click',()=>setInspectorTab('content'));$('#tab-animate').addEventListener('click',()=>setInspectorTab('animate'));
$('#new-project').addEventListener('click',newProject);$('#blank-project').addEventListener('click',newProject);
$('#brand-home').addEventListener('click',event=>{event.preventDefault();setLeftTab('templates');});
$('#add-text').addEventListener('click',()=>addLayer('text'));$('#add-shape').addEventListener('click',()=>addLayer('shape'));$('#add-image').addEventListener('click',()=>addLayer('image'));
$('#template-list').addEventListener('click',event=>{const card=event.target.closest('[data-template]');if(!card||busyGuard()||!confirmReplace())return;const id=card.dataset.template;action('Opened '+engine.templates.find(t=>t.id===id)?.name,async()=>{await engine.loadTemplate(id);activeTemplate=id;selectedKey=null;setInspectorTab('content');scheduleRender();});});
$('#open-project').addEventListener('click',()=>{if(!busyGuard()){$('#open-input').value='';$('#open-input').click();}});
$('#open-input').addEventListener('change',event=>{const file=event.target.files[0];if(file&&confirmReplace())action('Opened '+file.name,async()=>{await engine.open(file);activeTemplate=null;selectedKey=null;scheduleRender();});});
$('#image-input').addEventListener('change',event=>{const file=event.target.files[0];if(file&&imageTarget)action('Updated image',()=>engine.replaceImage(imageTarget,file));});
$('#save-project').addEventListener('click',()=>action('Saved editable .mfx project',()=>engine.save()));
$('#undo').addEventListener('click',()=>action('Undid the last change',()=>engine.undo()));$('#redo').addEventListener('click',()=>action('Restored the last change',()=>engine.redo()));
$('#project-name').addEventListener('change',event=>{if(!busyGuard())action('Renamed project',()=>engine.changeProject({name:event.target.value.trim()||'Untitled motion'}));});
$('#duration').addEventListener('change',event=>{if(!busyGuard())action('Stretched animation to the new duration',()=>{engine.changeProject({duration:Number(event.target.value)});selectedKey=null;});});
$('#canvas-size').addEventListener('change',event=>{if(busyGuard())return;const value=event.target.value;if(value==='custom'){$('#custom-width').value=engine.project.width;$('#custom-height').value=engine.project.height;$('#size-dialog').showModal();}else{const [width,height]=value.split('x').map(Number);action('Resized canvas',()=>engine.changeProject({width,height}));}});
$('#size-form').addEventListener('submit',event=>{event.preventDefault();const width=Number($('#custom-width').value);const height=Number($('#custom-height').value);action('Resized canvas',()=>{engine.changeProject({width,height});$('#size-dialog').close();});});$('#close-size').addEventListener('click',()=>{$('#size-dialog').close();renderAll();});
$('#safe-area').addEventListener('click',()=>{const on=$('#safe-area').getAttribute('aria-pressed')!=='true';$('#safe-area').setAttribute('aria-pressed',String(on));$('#safe-area-grid').hidden=!on;});
$('#transparency').addEventListener('click',()=>{if(!busyGuard())action('',()=>engine.setPreviewAlpha(!engine.previewAlpha));});
$('#fit-canvas').addEventListener('click',fitStage);
$('#play').addEventListener('click',()=>{if(engine.playing)engine.pause();else engine.play();});$('#jump-start').addEventListener('click',()=>{engine.pause();engine.setFrame(0);});$('#jump-end').addEventListener('click',()=>{engine.pause();engine.setFrame(maxFrame());});
$('#record').addEventListener('click',()=>{autoKey=!autoKey;$('#record').setAttribute('aria-pressed',String(autoKey));renderInspector();$('#timeline-hint').textContent=autoKey?'Auto-key is on':'Move the whole animation';status(autoKey?'Auto-key on. Transform changes add a keyframe.':'Auto-key off. Transform changes move the whole animation.');});
$('#layer-up').addEventListener('click',()=>action('Brought layer forward',()=>engine.moveLayer(engine.selectedId,-1)));$('#layer-down').addEventListener('click',()=>action('Sent layer backward',()=>engine.moveLayer(engine.selectedId,1)));$('#duplicate-layer').addEventListener('click',()=>action('Duplicated layer',()=>engine.duplicateLayer(engine.selectedId)));$('#delete-layer').addEventListener('click',()=>action('Deleted layer',()=>engine.removeLayer(engine.selectedId)));
$('#layer-list').addEventListener('click',event=>{const visibility=event.target.closest('[data-visibility]');const lock=event.target.closest('[data-lock]');const item=event.target.closest('[data-layer]');if(busyGuard()||event.target.closest('input'))return;if(visibility){const layer=layerById(visibility.dataset.visibility);action('',()=>engine.changeLayer(layer.id,{visible:!layer.visible}));}else if(lock){const layer=layerById(lock.dataset.lock);action('',()=>engine.changeLayer(layer.id,{locked:!layer.locked}));}else if(item&&engine.selectedId!==item.dataset.layer)engine.select(item.dataset.layer);});
$('#layer-list').addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.matches('[data-layer]')){engine.select(event.target.dataset.layer);event.preventDefault();}});
$('#layer-list').addEventListener('dblclick',event=>{const name=event.target.closest('[data-rename]');if(!name||busyGuard())return;const layer=layerById(name.dataset.rename);if(layer.locked)return;const input=document.createElement('input');input.type='text';input.value=layer.name;input.className='layer-name-input';input.maxLength=80;name.replaceChildren(input);input.focus();input.select();let settled=false;const finish=save=>{if(settled)return;settled=true;if(save&&input.value.trim())action('Renamed layer',()=>engine.changeLayer(layer.id,{name:input.value.trim()}));else renderLayers();};input.addEventListener('blur',()=>finish(true));input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();finish(true);}if(event.key==='Escape'){event.preventDefault();finish(false);}});});
$('#inspector-content').addEventListener('input',event=>{const input=event.target;if(input.matches('[data-slot-layer]')){if(busyGuard())return;const layer=layerById(input.dataset.slotLayer);if(layer?.slot)action('',()=>engine.setSlot(layer.slot,input.value));}});
$('#inspector-content').addEventListener('change',event=>{const input=event.target;const layer=selectedLayer();if(busyGuard())return;action('',()=>{
  if(input.dataset.transform){changeTransform(input.dataset.transform,input.value);return;}
  if(input.hasAttribute('data-layer-color')){if(layer&&/^#[0-9a-f]{6}$/i.test(input.value))engine.changeLayer(layer.id,{color:input.value});else scheduleRender();return;}
  if(input.hasAttribute('data-background')){if(/^#[0-9a-f]{6}$/i.test(input.value))engine.changeProject({background:input.value});else scheduleRender();return;}
  if(input.dataset.layerProp&&layer){const property=input.dataset.layerProp;let value=input.value;if(['w','h'].includes(property))value=Number(value)/100;else if(['fontSize','fontWeight','maxLines','radius'].includes(property))value=Number(value);engine.changeLayer(layer.id,{[property]:value});return;}
  if(input.id==='expose-slot'&&layer){engine.changeLayer(layer.id,{slot:input.checked?uniqueSlotName(layer.name,layer.id):null});return;}
  if(input.id==='slot-name'&&layer){const value=input.value.trim();if(!value)throw Error('Give this slot a name.');if(engine.project.layers.some(l=>l.id!==layer.id&&l.slot===value))throw Error('Each slot needs its own name.');engine.changeLayer(layer.id,{slot:value});return;}
  if(input.id==='easing'&&layer)engine.addKeyframe(layer.id,{frame:engine.frame,easing:input.value});
});});
$('#inspector-content').addEventListener('click',event=>{const image=event.target.closest('[data-image]');if(image){pickImage(image.dataset.image);return;}if(busyGuard())return;const align=event.target.closest('[data-align]');if(align&&selectedLayer())action('',()=>engine.changeLayer(engine.selectedId,{align:align.dataset.align}));if(event.target.closest('#add-keyframe'))action('Added keyframe',()=>engine.addKeyframe(engine.selectedId,{frame:engine.frame,easing:$('#easing').value}));if(event.target.closest('#delete-keyframe'))action('Removed keyframe',()=>engine.deleteKeyframe(engine.selectedId,engine.frame));});

function stageCoordinates(event){const rect=$('#stage').getBoundingClientRect();return {x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.height};}
function hitLayer(point){return engine.project.layers.find(layer=>{if(!layer.visible)return false;const pose=engine.getPose(layer.id);if(pose.opacity<1||pose.scale<.1)return false;const ratio=engine.project.width/engine.project.height;const radians=-pose.rotation*Math.PI/180;const dx=(point.x-pose.x)*ratio,dy=point.y-pose.y;const ux=(dx*Math.cos(radians)-dy*Math.sin(radians))/ratio/(pose.scale/100);const uy=(dx*Math.sin(radians)+dy*Math.cos(radians))/(pose.scale/100);const align=layer.type==='text'?layer.align:'center';const left=align==='left'?0:align==='right'?-layer.w:-layer.w/2;return ux>=left&&ux<=left+layer.w&&uy>=-layer.h/2&&uy<=layer.h/2;});}
$('#stage').addEventListener('pointerdown',event=>{if(event.button!==0||busyGuard())return;const point=stageCoordinates(event);const box=event.target.closest('[data-canvas-layer]');const layer=box?layerById(box.dataset.canvasLayer):hitLayer(point);if(!layer){engine.select(null);return;}engine.pause();engine.select(layer.id);if(layer.locked)return;event.preventDefault();$('#stage').setPointerCapture(event.pointerId);const pose=engine.getPose(layer.id);canvasDrag={id:layer.id,start:point,pose,base:{x:layer.x,y:layer.y},pointerId:event.pointerId,pending:null};});
$('#stage').addEventListener('pointermove',event=>{if(!canvasDrag||event.pointerId!==canvasDrag.pointerId)return;const point=stageCoordinates(event);canvasDrag.pending=point;if(canvasDrag.raf)return;canvasDrag.raf=requestAnimationFrame(()=>{const drag=canvasDrag;if(!drag)return;drag.raf=null;const next=drag.pending;const dx=next.x-drag.start.x,dy=next.y-drag.start.y;if(Math.abs(dx)+Math.abs(dy)<.001)return;action('',()=>{if(autoKey)engine.addKeyframe(drag.id,{frame:engine.frame,x:drag.pose.x+dx,y:drag.pose.y+dy});else engine.changeLayer(drag.id,{x:drag.base.x+dx,y:drag.base.y+dy});});});});
function endCanvasDrag(event){if(!canvasDrag||event.pointerId!==canvasDrag.pointerId)return;if(canvasDrag.raf)cancelAnimationFrame(canvasDrag.raf);const drag=canvasDrag;canvasDrag=null;const next=stageCoordinates(event);const dx=next.x-drag.start.x,dy=next.y-drag.start.y;if(Math.abs(dx)+Math.abs(dy)>.001)action('Moved '+layerById(drag.id)?.name,()=>{if(autoKey)engine.addKeyframe(drag.id,{frame:engine.frame,x:drag.pose.x+dx,y:drag.pose.y+dy});else engine.changeLayer(drag.id,{x:drag.base.x+dx,y:drag.base.y+dy});});}
$('#stage').addEventListener('pointerup',endCanvasDrag);$('#stage').addEventListener('pointercancel',event=>{if(canvasDrag?.raf)cancelAnimationFrame(canvasDrag.raf);canvasDrag=null;});
function timelineFrame(event){const rect=$('#timeline-grid').getBoundingClientRect();return Math.round(clamp((event.clientX-rect.left)/rect.width,0,1)*maxFrame());}
$('#timeline-grid').addEventListener('pointerdown',event=>{if(event.button!==0||busyGuard())return;event.preventDefault();engine.pause();const key=event.target.closest('[data-key-layer]');const track=event.target.closest('[data-track]');const frame=timelineFrame(event);$('#timeline-grid').setPointerCapture(event.pointerId);if(key&&!key.disabled){const id=key.dataset.keyLayer,from=Number(key.dataset.keyFrame);engine.select(id);engine.setFrame(from);selectedKey={id,frame:from};const current=$$('[data-key-layer]',$('#timeline-tracks')).find(node=>node.dataset.keyLayer===id&&Number(node.dataset.keyFrame)===from);timelineDrag={type:'key',id,from,to:from,pointerId:event.pointerId,key:current};current?.classList.add('active');}else{if(track)engine.select(track.dataset.track);selectedKey=null;engine.setFrame(frame);timelineDrag={type:'scrub',pointerId:event.pointerId};}});
$('#timeline-grid').addEventListener('pointermove',event=>{if(!timelineDrag||event.pointerId!==timelineDrag.pointerId)return;const frame=timelineFrame(event);engine.setFrame(frame);if(timelineDrag.type==='key'){timelineDrag.to=frame;if(timelineDrag.key)timelineDrag.key.style.left=`${frame/maxFrame()*100}%`;}});
function endTimelineDrag(event){if(!timelineDrag||event.pointerId!==timelineDrag.pointerId)return;const drag=timelineDrag;timelineDrag=null;if(drag.type==='key'){selectedKey={id:drag.id,frame:drag.to};if(drag.from!==drag.to)action('Retimed keyframe',()=>engine.moveKeyframe(drag.id,drag.from,drag.to));else renderTimeline();}renderInspector();}
$('#timeline-grid').addEventListener('pointerup',endTimelineDrag);$('#timeline-grid').addEventListener('pointercancel',event=>{if(timelineDrag){timelineDrag=null;renderTimeline();}});
$('#timeline-tracks').addEventListener('dblclick',event=>{const track=event.target.closest('[data-track]');if(!track||busyGuard())return;const frame=timelineFrame(event);engine.select(track.dataset.track);engine.setFrame(frame);action('Added keyframe',()=>engine.addKeyframe(track.dataset.track,{frame}));});
$('#track-labels').addEventListener('click',event=>{const track=event.target.closest('[data-track-label]');if(track)engine.select(track.dataset.trackLabel);});
$('#timeline-range').addEventListener('input',event=>engine.setFrame(Number(event.target.value)));
$('#timeline-scroll').addEventListener('scroll',event=>{$('#track-labels').style.transform=`translateY(${-event.target.scrollTop}px)`;});

function exportFormat(){return $('input[name=format]:checked')?.value||'png';}
function updateExportSummary(){if(!engine)return;const p=engine.project;$('#export-summary').innerHTML=`<span><strong>${p.width} × ${p.height}</strong> px</span><span><strong>${p.fps}</strong> fps</span><span><strong>${p.duration}</strong> seconds</span><span><strong>${Math.round(p.duration*p.fps)}</strong> frames</span>`;}
function configureExport(){const formats=engine.config?.formats||[];$$('input[name=format]').forEach(input=>{const supported=input.value==='png'||formats.includes(input.value);input.disabled=!supported;input.closest('.format-option').classList.toggle('disabled',!supported);input.closest('.format-option').title=supported?'':'Requires an available local FFmpeg encoder';});if($('input[name=format]:checked')?.disabled)$('input[name=format][value=png]').checked=true;updateExportFormat();$('#encoder-status').innerHTML=`<i class="status-dot"></i> ${engine.config?.ffmpeg?'Local FFmpeg available':'PNG export ready · Video needs local FFmpeg'}`;updateExportSummary();}
function updateExportFormat(){$$('.format-option').forEach(option=>option.classList.toggle('selected',$('input',option).checked));const isMP4=exportFormat()==='mp4';$('#export-alpha').disabled=isMP4||Boolean(exportController);if(isMP4)$('#export-alpha').checked=false;$('.alpha-row').classList.toggle('disabled',isMP4);}
$('#open-export').addEventListener('click',()=>{if(busyGuard())return;configureExport();$('#export-error').hidden=true;$('#export-progress').hidden=true;$('#start-export').disabled=false;$('#export-dialog').showModal();});
$$('input[name=format]').forEach(input=>input.addEventListener('change',updateExportFormat));
$('#start-export').addEventListener('click',async()=>{if(exportController||busyGuard())return;exportController=new AbortController();$('#export-error').hidden=true;$('#export-progress').hidden=false;$('#export-progress-bar').value=0;$('#export-progress-percent').textContent='0%';$('#export-progress-label').textContent='Rendering your motion…';$('#export-progress-detail').textContent='Keep this window open. Every frame is rendered on your device.';$('#start-export').disabled=true;$('#cancel-export').hidden=false;$('.modal-close',$('#export-dialog')).disabled=true;$$('input',$('#export-dialog')).forEach(input=>input.disabled=true);const format=exportFormat();
  try{await engine.export(format,{alpha:$('#export-alpha').checked,onProgress:progress=>{const ratio=typeof progress==='number'?progress:Number(progress.ratio??progress.progress??0);$('#export-progress-bar').value=ratio;$('#export-progress-percent').textContent=`${Math.round(ratio*100)}%`;$('#export-progress-label').textContent=ratio>=1?'Finishing your file…':'Rendering your motion…';if(progress.frame)$('#export-progress-detail').textContent=`Frame ${progress.frame} of ${progress.total}. All processing stays on this device.`;},signal:exportController.signal});$('#export-progress-label').textContent='Your export is ready.';$('#export-progress-detail').textContent='The file has been saved to your browser’s downloads.';$('#export-progress-percent').textContent='100%';$('#export-progress-bar').value=1;status('Export complete. Your version is ready.');toast('Export complete. Check your downloads.');}
  catch(error){if(error.name==='AbortError'){$('#export-progress-label').textContent='Export cancelled.';$('#export-progress-detail').textContent='Your editable project is ready when you are.';status('Export cancelled');}else{$('#export-error').textContent=error.message||String(error);$('#export-error').hidden=false;$('#export-progress-label').textContent='Export stopped';status('Export stopped. '+(error.message||''));}}
  finally{exportController=null;$('#start-export').disabled=false;$('#cancel-export').hidden=true;$('.modal-close',$('#export-dialog')).disabled=false;configureExport();scheduleRender();}
});
$('#cancel-export').addEventListener('click',()=>exportController?.abort());$('#export-dialog').addEventListener('cancel',event=>{if(exportController){event.preventDefault();toast('Cancel the current export before closing this dialog.');}});
$('#about-button').addEventListener('click',()=>$('#about-dialog').showModal());
$$('dialog').forEach(dialog=>dialog.addEventListener('click',event=>{if(event.target!==dialog||exportController)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}));

document.addEventListener('keydown',event=>{
  if(!engine)return;const editable=event.target.closest('input,textarea,select,[contenteditable=true]');const command=event.ctrlKey||event.metaKey;const key=event.key.toLowerCase();
  if(command&&key==='s'){event.preventDefault();if(!busyGuard()){if(editable)editable.blur();action('Saved editable .mfx project',()=>engine.save());}return;}
  if(command&&key==='o'){event.preventDefault();if(!busyGuard()){$('#open-input').value='';$('#open-input').click();}return;}
  if(command&&key==='z'&&!editable){event.preventDefault();if(!busyGuard())event.shiftKey?engine.redo():engine.undo();return;}
  if(command&&key==='y'&&!editable){event.preventDefault();if(!busyGuard())engine.redo();return;}
  if(editable||$('dialog[open]'))return;
  if(event.code==='Space'){event.preventDefault();engine.playing?engine.pause():engine.play();return;}
  if((event.key==='Delete'||event.key==='Backspace')&&engine.selectedId){event.preventDefault();if(busyGuard())return;if(selectedKey&&selectedKey.id===engine.selectedId){action('Removed keyframe',()=>engine.deleteKeyframe(selectedKey.id,selectedKey.frame));selectedKey=null;}else action('Deleted layer',()=>engine.removeLayer(engine.selectedId));return;}
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();engine.pause();engine.setFrame(engine.frame+(event.key==='ArrowRight'?1:-1)*(event.shiftKey?10:1));return;}
  if(event.key==='Escape'){engine.select(null);selectedKey=null;}
});
window.addEventListener('beforeunload',event=>{if(engine?.dirty||engine?.busy){event.preventDefault();event.returnValue='';}});
new ResizeObserver(fitStage).observe($('#stage-area'));

try {
  engine=await MFX.create($('#preview'));
  window.magicEffects=engine;
  activeTemplate=engine.templates[0]?.id||null;
  engine.addEventListener('change',scheduleRender);
  engine.addEventListener('frame',updateFrame);
  engine.addEventListener('selection',()=>{selectedKey=null;renderLayers();renderInspector();renderTimeline();updateSelectionOverlay();});
  engine.addEventListener('play',updatePlay);
  renderAll();$('#loading').hidden=true;
  status(engine.project.layers.length?'Ready. Change the words, make it yours.':'Ready to make something move');
} catch(error) {
  $('#loading h1').textContent='The stage needs a moment.';$('#loading p').textContent=error.message||String(error);$('#loading>span').textContent='Close this window and restart Magic Effects.';console.error(error);
}
