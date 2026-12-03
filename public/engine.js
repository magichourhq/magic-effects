/* Magic Effects authoring model. Motion and drawing are rendered by lottie-web. */
const clone = x => structuredClone(x);
const clamp = (x, a, b) => Math.min(b, Math.max(a, Number(x) || 0));
const color = x => /^#[0-9a-f]{6}$/i.test(x) ? x : '#f5f2e9';
const rgb = x => [1, 3, 5].map(i => parseInt(color(x).slice(i, i + 2), 16) / 255);
const uid = () => 'layer-' + crypto.randomUUID();
const eases = {
  linear: [.333333, .333333, .666667, .666667],
  'ease-in': [.42, 0, 1, 1], 'ease-out': [0, 0, .58, 1],
  'ease-in-out': [.42, 0, .58, 1], hold: [0, 0, 1, 1]
};
const defaultProject = () => ({schema: 'magic-effects/1', name: 'Untitled motion', width: 1920,
  height: 1080, fps: 30, duration: 5, background: '#18191c', layers: []});

function key(k, layer, maxFrame) {
  return {frame: Math.round(clamp(k.frame, 0, maxFrame)),
    x: clamp(k.x ?? layer.x, -2, 3), y: clamp(k.y ?? layer.y, -2, 3),
    scale: clamp(k.scale ?? 100, 0, 1000), rotation: clamp(k.rotation ?? 0, -3600, 3600),
    opacity: clamp(k.opacity ?? 100, 0, 100), easing: Object.hasOwn(eases, k.easing) ? k.easing : 'ease-out'};
}

export function validate(input) {
  if (!input || input.schema !== 'magic-effects/1') throw Error('Open a Magic Effects .mfx template (version 1).');
  const p = defaultProject();
  p.name = String(input.name || p.name).slice(0, 120);
  for (const k of ['description', 'author', 'license', 'referenceId']) if (input[k]) p[k] = String(input[k]).slice(0, 500);
  for (const k of ['width', 'height']) {
    const value = Number(input[k]);
    if (!Number.isInteger(value) || value < 64 || value > 1920 || value % 2) throw Error('Canvas dimensions must be even numbers from 64 to 1920 pixels.');
    p[k] = value;
  }
  if (p.width * p.height > 4000000) throw Error('The canvas must be at most 4 million pixels.');
  if (input.fps !== 30) throw Error('This version opens 30 fps templates.');
  const duration = Number(input.duration);
  if (!Number.isFinite(duration) || duration < 1 || duration > 30) throw Error('Use an animation duration from 1 to 30 seconds.');
  p.duration = Math.round(duration * 30) / 30;
  p.background = color(input.background || '#18191c');
  if (!Array.isArray(input.layers) || input.layers.length > 32) throw Error('Use at most 32 layers per template.');
  const ids = new Set(), slots = new Set();
  p.layers = input.layers.map((l, n) => {
    if (!l || !['text', 'shape', 'image'].includes(l.type)) throw Error('Unsupported layer type.');
    let id = String(l.id || uid()).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
    if (!id || ids.has(id)) id = uid(); ids.add(id);
    const slot = ['text', 'image'].includes(l.type) && l.slot ? String(l.slot).trim().slice(0, 80) || null : null;
    if (slot && slots.has(slot)) throw Error('Give each editable slot a unique name.');
    if (slot) slots.add(slot);
    const a = {id, name: String(l.name || `${l.type} ${n + 1}`).slice(0, 80), type: l.type,
      visible: l.visible !== false, locked: Boolean(l.locked), slot,
      x: clamp(l.x ?? .5, -2, 3), y: clamp(l.y ?? .5, -2, 3),
      w: clamp(l.w ?? .75, .005, 2), h: clamp(l.h ?? .2, .005, 2), color: color(l.color),
      scale: clamp(l.scale ?? 100, 0, 1000), rotation: clamp(l.rotation ?? 0, -3600, 3600),
      opacity: clamp(l.opacity ?? 100, 0, 100)};
    if (l.type === 'text') Object.assign(a, {text: String(l.text ?? 'Your title').slice(0, 2000),
      font: String(l.font || 'MFX Sans').slice(0, 100), fontWeight: l.fontWeight === 400 ? 400 : 700,
      fontSize: clamp(l.fontSize ?? 96, 12, 360), align: ['left', 'right'].includes(l.align) ? l.align : 'center',
      maxLines: Math.round(clamp(l.maxLines ?? 3, 1, 6))});
    if (l.type === 'shape') Object.assign(a, {shape: l.shape === 'ellipse' ? 'ellipse' : 'rect', radius: clamp(l.radius ?? 0, 0, 300)});
    if (l.type === 'image') {
      const asset = String(l.asset || '');
      if (asset && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(asset) || asset.length > 12000000))
        throw Error('Images must be embedded PNG, JPEG or WebP files smaller than 8 MB.');
      Object.assign(a, {asset, naturalWidth: clamp(l.naturalWidth ?? 256, 1, 8192), naturalHeight: clamp(l.naturalHeight ?? 256, 1, 8192)});
    }
    if (l.keyframes && (!Array.isArray(l.keyframes) || l.keyframes.length > 200)) throw Error('Use at most 200 keyframes per layer.');
    a.keyframes = [...new Map((l.keyframes || []).map(k => {const v = key(k, a, p.duration * 30 - 1); return [v.frame, v];})).values()].sort((a, b) => a.frame - b.frame);
    return a;
  });
  if (JSON.stringify(p).length > 24000000) throw Error('This template exceeds the 24 MB local document limit.');
  return p;
}

function bezierAt(t, p1, p2) {const s = 1 - t; return 3 * s * s * t * p1 + 3 * s * t * t * p2 + t * t * t;}
function eased(t, easing) {
  if (easing === 'hold') return t >= 1 ? 1 : 0;
  if (easing === 'linear') return t;
  const [x1, y1, x2, y2] = eases[easing] || eases['ease-out'];
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) {const mid = (lo + hi) / 2; if (bezierAt(mid, x1, x2) < t) lo = mid; else hi = mid;}
  return bezierAt((lo + hi) / 2, y1, y2);
}
function pose(layer, frame) {
  const ks = layer.keyframes;
  const base = {x: layer.x, y: layer.y, scale: layer.scale, rotation: layer.rotation, opacity: layer.opacity, easing: 'ease-out'};
  if (!ks.length) return {...base, frame};
  if (frame <= ks[0].frame) return {...ks[0], frame};
  for (let i = 0; i < ks.length - 1; i++) if (frame < ks[i + 1].frame) {
    const a = ks[i], b = ks[i + 1], t = eased((frame - a.frame) / (b.frame - a.frame), a.easing);
    const v = {...a, frame};
    for (const k of ['x', 'y', 'scale', 'rotation', 'opacity']) v[k] = a[k] + (b[k] - a[k]) * t;
    return v;
  }
  return {...ks.at(-1), frame};
}
function animated(layer, get) {
  if (!layer.keyframes.length) return {a: 0, k: get(layer)};
  if (layer.keyframes.length === 1) return {a: 0, k: get(layer.keyframes[0])};
  return {a: 1, k: layer.keyframes.map((k, i, all) => {
    const next = all[i + 1], v = get(k), s = Array.isArray(v) ? v : [v];
    if (!next) return {t: k.frame, s};
    const [x1, y1, x2, y2] = eases[k.easing] || eases['ease-out'];
    return {t: k.frame, s, e: Array.isArray(get(next)) ? get(next) : [get(next)],
      ...(k.easing === 'hold' ? {h: 1} : {o: {x: [x1], y: [y1]}, i: {x: [x2], y: [y2]}})};
  })};
}

const measureCanvas = document.createElement('canvas');
const measure = measureCanvas.getContext('2d');
function textLayout(l, p) {
  const unit = Math.min(p.width, p.height) / 1080;
  const maxW = l.w * p.width, maxH = l.h * p.height;
  let fontSize = l.fontSize * unit, lines = [], overflow = false;
  const split = size => {
    measure.font = `${l.fontWeight} ${size}px 'MFX Sans'`;
    // Lottie positions individual glyphs. Match those advances instead of
    // measuring browser ligatures or kerning that the animation does not use.
    const advances = new Map();
    const width = text => Array.from(text).reduce((sum, char) => {
      if (!advances.has(char)) advances.set(char, measure.measureText(char).width);
      return sum + advances.get(char);
    }, 0);
    const out = [];
    for (const para of l.text.split(/\r?\n/)) {
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        if (width(word) > maxW) {
          if (line) {out.push(line); line = '';}
          for (const char of word) {
            if (line && width(line + char) > maxW) {out.push(line); line = char;} else line += char;
          }
        } else if (line && width(line + ' ' + word) > maxW) {out.push(line); line = word;}
        else line += (line ? ' ' : '') + word;
      }
      out.push(line);
    }
    return {lines: out, maxWidth: Math.max(0, ...out.map(width))};
  };
  const minSize = Math.max(8, Math.min(fontSize, 14 * unit));
  while (true) {
    const measured = split(fontSize); lines = measured.lines;
    const fits = lines.length <= l.maxLines && lines.length * fontSize * 1.15 <= maxH && measured.maxWidth <= maxW + .01;
    if (fits) break;
    if (fontSize <= minSize) {overflow = true; break;}
    fontSize = Math.max(minSize, fontSize - Math.max(1, fontSize * .035));
  }
  return {text: lines.join('\r'), lines, fontSize, lineHeight: fontSize * 1.15, overflow,
    offsetY: fontSize * .36 - (lines.length - 1) * fontSize * 1.15 / 2};
}

export function compile(p, {alpha = false} = {}) {
  const doc = {v: '5.13.0', fr: 30, ip: 0, op: Math.round(p.duration * 30), w: p.width, h: p.height,
    nm: p.name, ddd: 0, assets: [], fonts: {list: [
      {fName: 'MFXSans-Bold', fFamily: 'MFX Sans', fStyle: 'Bold', ascent: 76},
      {fName: 'MFXSans-Regular', fFamily: 'MFX Sans', fStyle: 'Regular', ascent: 76}]}, layers: []};
  const warnings = [];
  p.layers.forEach((l, index) => {
    if (!l.visible) return;
    const layout = l.type === 'text' ? textLayout(l, p) : null;
    if (layout?.overflow) warnings.push(`${l.name}: text needs a larger box or fewer words. Export is paused until it fits.`);
    if (l.type === 'text' && l.font !== 'MFX Sans') warnings.push(`${l.name}: “${l.font}” is unavailable. Using the bundled MFX Sans font in preview and export.`);
    const layer = {ddd: 0, ind: index + 1, nm: l.name, sr: 1, st: 0, ip: 0, op: doc.op, bm: 0,
      ks: {a: {a: 0, k: [0, 0, 0]}, p: animated(l, k => [k.x * p.width, k.y * p.height + (layout?.offsetY || 0), 0]),
        s: animated(l, k => [k.scale ?? 100, k.scale ?? 100, 100]),
        r: animated(l, k => k.rotation ?? 0), o: animated(l, k => k.opacity ?? 100)}};
    if (l.type === 'text') {
      layer.ty = 5;
      layer.t = {d: {k: [{t: 0, s: {t: layout.text, f: l.fontWeight === 400 ? 'MFXSans-Regular' : 'MFXSans-Bold',
        s: layout.fontSize, j: {left: 0, right: 1, center: 2}[l.align], tr: 0, lh: layout.lineHeight,
        ls: 0, fc: rgb(l.color)}}]}, m: {g: 1, a: {a: 0, k: [0, 0]}}, a: []};
    } else if (l.type === 'shape') {
      layer.ty = 4;
      layer.shapes = [{ty: l.shape === 'ellipse' ? 'el' : 'rc', d: 1,
        p: {a: 0, k: [0, 0]}, s: {a: 0, k: [l.w * p.width, l.h * p.height]},
        ...(l.shape === 'ellipse' ? {} : {r: {a: 0, k: l.radius * Math.min(p.width, p.height) / 1080}})},
        {ty: 'fl', c: {a: 0, k: rgb(l.color)}, o: {a: 0, k: 100}, r: 1}];
    } else {
      if (!l.asset) {warnings.push(`${l.name}: choose an image for this slot.`); return;}
      layer.ty = 2; layer.refId = l.id;
      doc.assets.push({id: l.id, w: l.naturalWidth, h: l.naturalHeight, u: '', p: l.asset, e: 1});
      layer.ks.a = {a: 0, k: [l.naturalWidth / 2, l.naturalHeight / 2, 0]};
      const fit = Math.min(l.w * p.width / l.naturalWidth, l.h * p.height / l.naturalHeight);
      layer.ks.s = animated(l, k => [(k.scale ?? 100) * fit, (k.scale ?? 100) * fit, 100]);
    }
    doc.layers.push(layer);
  });
  if (!alpha) doc.layers.push({ddd: 0, ind: p.layers.length + 1, ty: 1, nm: 'Background', sr: 1,
    ks: {o: {a: 0, k: 100}, r: {a: 0, k: 0}, p: {a: 0, k: [0, 0, 0]}, a: {a: 0, k: [0, 0, 0]}, s: {a: 0, k: [100, 100, 100]}},
    sw: p.width, sh: p.height, sc: p.background, ip: 0, op: doc.op, st: 0, bm: 0});
  return {document: doc, warnings};
}

function download(blob, name) {
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name;
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function slug(s) {return s.replace(/[^a-z0-9_-]/gi, '-').replace(/-+/g, '-').slice(0, 80) || 'magic-effects';}
function animationReady(anim) {
  return new Promise((resolve, reject) => {
    if (anim.isLoaded) return resolve();
    const timer = setTimeout(() => reject(Error('The local animation renderer did not become ready.')), 15000);
    anim.addEventListener('DOMLoaded', () => {clearTimeout(timer); resolve();});
    anim.addEventListener('destroy', () => {clearTimeout(timer); resolve();});
    anim.addEventListener('data_failed', () => {clearTimeout(timer); reject(Error('Could not render the animation.'));});
  });
}

class Engine extends EventTarget {
  constructor(container) {
    super(); this.container = container; this.project = defaultProject(); this.frame = 45;
    this.selectedId = null; this.playing = false; this.warnings = []; this.templates = [];
    this.history = []; this.future = []; this.dirty = false; this.renderSerial = 0;
    this.previewAlpha = false; this.busy = false;
  }
  emit(type) {this.dispatchEvent(new Event(type));}
  get canUndo() {return this.history.length > 0;}
  get canRedo() {return this.future.length > 0;}
  record(label) {
    if (this.busy) throw Error('Wait for the current export or cancel it before editing.');
    const now = performance.now();
    if (label !== this.lastLabel || now - this.lastRecord > 450) {
      this.history.push(JSON.stringify(this.project));
      while (this.history.length > 40 || this.history.reduce((n, s) => n + s.length, 0) > 64000000) this.history.shift();
    }
    this.lastLabel = label; this.lastRecord = now; this.future = []; this.dirty = true;
  }
  async render() {
    const serial = ++this.renderSerial, {document: doc, warnings} = compile(this.project, {alpha: this.previewAlpha});
    this.warnings = warnings;
    this.animation?.destroy();
    this.animation = window.lottie.loadAnimation({container: this.container, renderer: 'svg', loop: false,
      autoplay: false, animationData: doc, rendererSettings: {preserveAspectRatio: 'xMidYMid meet', title: this.project.name}});
    this.animation.addEventListener('error', event => {
      if (serial !== this.renderSerial) return;
      this.warnings = [...warnings, event.message || event.error?.message || 'The preview renderer could not draw this frame.'];
      this.emit('change');
    });
    this.animation.setSubframe(false);
    await animationReady(this.animation);
    if (serial === this.renderSerial) this.animation.goToAndStop(this.frame, true);
  }
  changed() {
    this.frame = Math.min(this.frame, this.project.duration * 30 - 1);
    if (this.selectedId && !this.project.layers.some(l => l.id === this.selectedId)) this.selectedId = this.project.layers[0]?.id || null;
    this.render().catch(e => {this.warnings = [e.message]; this.emit('change');}); this.emit('change');
  }
  async load(p) {
    if (this.busy) throw Error('Finish or cancel the export first.');
    const next = validate(p);
    for (const layer of next.layers) if (layer.type === 'image' && layer.asset) {
      const image = new Image(); image.src = layer.asset;
      try {await image.decode();} catch {throw Error(`${layer.name}: the embedded image could not be opened. Choose a valid PNG, JPEG or WebP file.`);}
      if (!image.naturalWidth || image.naturalWidth > 8192 || image.naturalHeight > 8192) throw Error(`${layer.name}: the embedded image is too large.`);
      layer.naturalWidth = image.naturalWidth; layer.naturalHeight = image.naturalHeight;
    }
    this.pause(); this.project = next; this.frame = Math.min(45, this.project.duration * 30 - 1);
    this.selectedId = this.project.layers.find(l => !l.locked)?.id || null;
    this.history = []; this.future = []; this.lastLabel = null; this.dirty = false;
    await this.render(); this.emit('change'); this.emit('selection'); this.emit('frame');
  }
  async loadTemplate(id) {
    const t = this.templates.find(x => x.id === id); if (!t) throw Error('Template not found.');
    const r = await fetch('/templates/' + encodeURIComponent(t.file)); if (!r.ok) throw Error('Could not open the local template.');
    await this.load(await r.json());
  }
  select(id) {this.selectedId = this.project.layers.some(l => l.id === id) ? id : null; this.emit('selection');}
  setFrame(frame) {this.frame = Math.round(clamp(frame, 0, this.project.duration * 30 - 1)); this.animation?.goToAndStop(this.frame, true); this.emit('frame');}
  play() {
    if (this.busy || this.playing) return; this.playing = true; this.emit('play');
    const start = performance.now() - this.frame / 30 * 1000;
    const tick = now => {if (!this.playing) return; this.setFrame(Math.floor((now - start) / 1000 * 30) % Math.round(this.project.duration * 30)); this.raf = requestAnimationFrame(tick);};
    this.raf = requestAnimationFrame(tick);
  }
  pause() {this.playing = false; cancelAnimationFrame(this.raf); this.emit('play');}
  getPose(id, frame = this.frame) {const l = this.project.layers.find(l => l.id === id); return l ? pose(l, frame) : null;}
  changeLayer(id, patch) {
    const l = this.project.layers.find(l => l.id === id); if (!l) return;
    if (l.locked && Object.keys(patch).some(k => k !== 'locked' && k !== 'visible')) return;
    this.record('layer:' + id + ':' + Object.keys(patch).sort().join(','));
    const next = clone(this.project), target = next.layers.find(l => l.id === id);
    for (const prop of ['x', 'y']) if (prop in patch) {
      const delta = Number(patch[prop]) - target[prop];
      target.keyframes.forEach(k => k[prop] += delta);
    }
    for (const prop of ['scale', 'rotation', 'opacity']) if (prop in patch) {
      const delta = Number(patch[prop]) - target[prop]; target.keyframes.forEach(k => k[prop] += delta);
    }
    Object.assign(target, patch, {id: l.id, type: l.type}); this.project = validate(next); this.changed();
  }
  changeProject(patch) {
    const candidate = {...this.project, ...patch, layers: patch.layers || clone(this.project.layers)};
    const duration = validate({...candidate, layers: []}).duration;
    const retime = duration !== this.project.duration;
    const ratio = (Math.round(duration * 30) - 1) / (Math.round(this.project.duration * 30) - 1);
    if (retime && !patch.layers) {
      candidate.layers.forEach(layer => layer.keyframes.forEach(key => {key.frame = Math.round(key.frame * ratio);}));
    }
    const next = validate(candidate);
    this.record('project:' + Object.keys(patch).sort().join(','));
    if (retime) {this.pause(); this.frame = Math.round(this.frame * ratio);}
    this.project = next;
    this.frame = Math.min(this.frame, this.project.duration * 30 - 1); this.changed(); this.emit('frame');
  }
  addLayer(type) {
    if (this.project.layers.length >= 32) throw Error('A template can have up to 32 layers.');
    this.record('add:' + uid());
    const l = {id: uid(), name: type === 'text' ? 'Your title' : type === 'image' ? 'Logo' : 'Rectangle', type,
      x: .5, y: .5, w: type === 'text' ? .8 : .2, h: .2, color: type === 'text' ? '#f5f2e9' : '#f9df3c',
      text: 'Your title', font: 'MFX Sans', fontSize: 96, fontWeight: 700, align: 'center', maxLines: 3,
      shape: 'rect', asset: '', naturalWidth: 256, naturalHeight: 256, visible: true, locked: false, keyframes: []};
    this.project = validate({...this.project, layers: [l, ...this.project.layers]});
    this.selectedId = l.id; this.changed(); this.emit('selection'); return l.id;
  }
  removeLayer(id) {const l = this.project.layers.find(l => l.id === id); if (!l || l.locked) return;
    this.record('delete:' + id); this.project.layers = this.project.layers.filter(l => l.id !== id);
    this.selectedId = this.project.layers[0]?.id || null; this.changed(); this.emit('selection');}
  duplicateLayer(id) {const l = this.project.layers.find(l => l.id === id); if (!l) return;
    if (this.project.layers.length >= 32) throw Error('A template can have up to 32 layers.');
    this.record('duplicate:' + id); const n = clone(l); n.id = uid(); n.name += ' copy'; n.slot = null; n.locked = false;
    this.project.layers.splice(this.project.layers.indexOf(l), 0, n); this.selectedId = n.id; this.changed(); this.emit('selection'); return n.id;}
  moveLayer(id, delta) {const i = this.project.layers.findIndex(l => l.id === id); if (i < 0 || this.project.layers[i].locked) return;
    const j = Math.round(clamp(i + delta, 0, this.project.layers.length - 1)); if (i === j) return;
    this.record('reorder:' + id); const [l] = this.project.layers.splice(i, 1); this.project.layers.splice(j, 0, l); this.changed();}
  addKeyframe(id, patch = {}) {const l = this.project.layers.find(l => l.id === id); if (!l || l.locked) return;
    const k = key({...pose(l, patch.frame ?? this.frame), ...patch, frame: patch.frame ?? this.frame}, l, this.project.duration * 30 - 1);
    if (l.keyframes.length >= 200 && !l.keyframes.some(existing => existing.frame === k.frame)) throw Error('Use at most 200 keyframes per layer.');
    this.record('key:' + id + ':' + k.frame);
    l.keyframes = l.keyframes.filter(a => a.frame !== k.frame); l.keyframes.push(k); l.keyframes.sort((a, b) => a.frame - b.frame); this.changed();}
  deleteKeyframe(id, frame = this.frame) {const l = this.project.layers.find(l => l.id === id); if (!l || l.locked) return;
    if (!l.keyframes.some(k => k.frame === frame)) return; this.record('delete-key:' + uid());
    l.keyframes = l.keyframes.filter(k => k.frame !== frame); this.changed();}
  moveKeyframe(id, from, to) {const l = this.project.layers.find(l => l.id === id); if (!l || l.locked) return;
    const k = l.keyframes.find(k => k.frame === from); if (!k) return;
    this.record('move-key:' + id); const f = Math.round(clamp(to, 0, this.project.duration * 30 - 1));
    l.keyframes = l.keyframes.filter(k => k.frame !== from && k.frame !== f); l.keyframes.push({...k, frame: f}); l.keyframes.sort((a, b) => a.frame - b.frame); this.changed();}
  undo() {if (this.busy || !this.canUndo) return; this.pause(); this.future.push(JSON.stringify(this.project)); this.project = JSON.parse(this.history.pop()); this.lastLabel = null; this.dirty = true; this.changed();}
  redo() {if (this.busy || !this.canRedo) return; this.pause(); this.history.push(JSON.stringify(this.project)); this.project = JSON.parse(this.future.pop()); this.lastLabel = null; this.dirty = true; this.changed();}
  save() {download(new Blob([JSON.stringify(this.project, null, 2)], {type: 'application/json'}), slug(this.project.name) + '.mfx'); this.dirty = false; this.emit('change');}
  async open(file) {if (file.size > 24000000) throw Error('Use a .mfx file smaller than 24 MB.'); await this.load(JSON.parse(await file.text()));}
  toLottie(options = {}) {return compile(this.project, options).document;}
  setSlot(slot, value) {const l = this.project.layers.find(l => l.slot === slot); if (!l) throw Error('Slot not found.');
    this.changeLayer(l.id, l.type === 'image' ? {asset: value} : {text: String(value)});}
  async replaceImage(id, file) {
    if (file.size > 8000000 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw Error('Choose a PNG, JPEG or WebP image under 8 MB.');
    const bitmap = await createImageBitmap(file);
    try {
      if (bitmap.width > 8192 || bitmap.height > 8192) throw Error('Choose an image no larger than 8192 pixels on either side.');
      const fit = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas'); canvas.width = Math.round(bitmap.width * fit); canvas.height = Math.round(bitmap.height * fit);
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      this.changeLayer(id, {asset: canvas.toDataURL('image/png'), naturalWidth: canvas.width, naturalHeight: canvas.height});
    } finally {bitmap.close();}
  }
  setPreviewAlpha(value) {this.previewAlpha = Boolean(value); this.changed();}
  async export(format, {alpha = false, onProgress = () => {}, signal} = {}) {
    if (this.busy) throw Error('An export is already running.');
    const {document: doc, warnings} = compile(this.project, {alpha: format === 'mp4' ? false : alpha});
    if (warnings.some(w => w.includes('Export is paused') || w.includes('choose an image'))) throw Error(warnings.join('\n'));
    if (format === 'lottie') {download(new Blob([JSON.stringify(doc)], {type: 'application/json'}), slug(this.project.name) + '.json'); return;}
    this.pause(); this.busy = true; this.emit('change');
    let session, animation, host, renderError;
    const abort = () => {if (signal?.aborted) throw new DOMException('Export cancelled.', 'AbortError');};
    const request = async (url, body, method = 'POST', binary = false) => {
      // Always receive the new session ID so cancelling startup can remove its owned encoder.
      const response = await fetch(url, {method, signal: url === '/api/export/start' ? undefined : signal, headers: {'X-MFX-Token': this.config.token,
        ...(binary ? {'Content-Type': 'image/png'} : {'Content-Type': 'application/json'})}, body: body == null ? undefined : binary ? body : JSON.stringify(body)});
      if (!response.ok) {let msg = await response.text(); try {msg = JSON.parse(msg).error || msg;} catch {} throw Error(msg || `Export failed (${response.status}).`);}
      return response.json();
    };
    try {
      abort(); await document.fonts.ready;
      const canvas = document.createElement('canvas'); canvas.width = doc.w; canvas.height = doc.h;
      const context = canvas.getContext('2d');
      host = document.createElement('div');
      host.style.cssText = `position:fixed;left:-100000px;top:0;width:${doc.w}px;height:${doc.h}px;pointer-events:none`;
      document.body.append(host);
      animation = window.lottie.loadAnimation({container: host, renderer: 'svg', loop: false, autoplay: false, animationData: doc,
        rendererSettings: {preserveAspectRatio: 'xMidYMid meet', progressiveLoad: false}});
      animation.addEventListener('error', event => {renderError = Error(event.message || event.error?.message || 'The animation renderer failed.');});
      animation.setSubframe(false); await animationReady(animation);
      if (renderError) throw renderError;
      if (!this.fontCSS) {
        const faces = await Promise.all(['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf'].map(async (name, i) => {
          const response = await fetch('/fonts/' + name); if (!response.ok) throw Error('The bundled font is missing.');
          const blob = await response.blob();
          const data = await new Promise((resolve, reject) => {const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(blob);});
          return `@font-face{font-family:'MFX Sans';font-style:normal;font-weight:${i ? 700 : 400};src:url('${data}') format('truetype')}`;
        }));
        this.fontCSS = faces.join('');
      }
      session = await request('/api/export/start', {width: doc.w, height: doc.h, fps: 30, frames: doc.op, format,
        name: slug(this.project.name), alpha: format === 'mp4' ? false : alpha});
      for (let frame = 0; frame < doc.op; frame++) {
        abort(); animation.goToAndStop(frame, true);
        if (renderError) throw renderError;
        // Lottie's canvas text path needs fixed glyph outlines. Rasterize its SVG
        // instead, embedding fonts so editable replacement text stays identical.
        const svg = host.querySelector('svg').cloneNode(true);
        svg.setAttribute('width', String(doc.w)); svg.setAttribute('height', String(doc.h));
        svg.style.width = doc.w + 'px'; svg.style.height = doc.h + 'px'; svg.setAttribute('stroke', 'none');
        const style = document.createElementNS('http://www.w3.org/2000/svg', 'style'); style.textContent = this.fontCSS; svg.prepend(style);
        const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], {type: 'image/svg+xml;charset=utf-8'}));
        try {
          const image = new Image(); image.src = url; await image.decode(); abort();
          context.clearRect(0, 0, doc.w, doc.h); context.drawImage(image, 0, 0);
        } finally {URL.revokeObjectURL(url);}
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (!blob) throw Error('Could not capture a frame.');
        await request(`/api/export/${session.id}/frame`, blob, 'POST', true);
        onProgress({frame: frame + 1, total: doc.op, ratio: (frame + 1) / doc.op});
      }
      const result = await request(`/api/export/${session.id}/finish`, {});
      abort(); const response = await fetch(result.url, {signal}); if (!response.ok) throw Error('Could not download the export.');
      const blob = await response.blob();
      await fetch(`/api/export/${session.id}`, {method: 'DELETE', headers: {'X-MFX-Token': this.config.token}}).catch(() => {});
      download(blob, result.filename); return {...result, blob};
    } catch (e) {
      if (session) await fetch(`/api/export/${session.id}`, {method: 'DELETE', headers: {'X-MFX-Token': this.config.token}}).catch(() => {});
      throw e;
    } finally {animation?.destroy(); host?.remove(); this.busy = false; this.emit('change');}
  }
}

export const MFX = {validate, compile, defaultProject, async create(container) {
  await Promise.all([document.fonts.load('700 96px "MFX Sans"'), document.fonts.load('400 32px "MFX Sans"')]);
  const engine = new Engine(container);
  try {const r = await fetch('/api/config'); engine.config = await r.json();} catch {engine.config = {formats: []};}
  try {const r = await fetch('/templates/manifest.json'); const data = await r.json(); engine.templates = Array.isArray(data) ? data : data.templates || [];} catch {}
  window.magicEffects = engine;
  if (engine.templates.length) await engine.loadTemplate(engine.templates[0].id); else await engine.load(defaultProject());
  return engine;
}};
