#!/usr/bin/env node
'use strict';

// Sustained automated authoring/export validation. This is not a human benchmark.
// Requires an already running native app, an installed browser, existing
// Playwright, Python/Pillow, and ffprobe/ffmpeg for the offered video formats.
// No dependencies, browser binaries, production media or network assets are fetched.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { chromium } = require(process.env.MFX_PLAYWRIGHT_PATH || 'playwright');

const root = path.resolve(__dirname, '..');
const seed = 0x4d465831;
const templates = ['kinetic-title', 'lower-third', 'logo-reveal'];
const dimensions = [[1920, 1080], [1080, 1080], [1080, 1920]];
const easings = ['linear', 'ease-in', 'ease-out', 'ease-in-out', 'hold'];
const aspects = [0.1, 0.25, 1, 4, 10];
const sourceFiles = ['public/engine.js', 'main.go', 'public/app.js', 'public/style.css',
  'public/templates/manifest.json', ...templates.map(id => `public/templates/${id}.mfx`)];
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const sourceHashes = () => Object.fromEntries(sourceFiles.map(file => [file, sha(fs.readFileSync(path.join(root, file)))]));

function argumentsForRun() {
  const values = {};
  for (let i = 2; i < process.argv.length; i += 2) {
    const key = process.argv[i];
    if (!['--url', '--until', '--receipt', '--max-cases', '--start-index'].includes(key) || !process.argv[i + 1]) {
      throw Error('Usage: node tests/endurance.cjs --url http://127.0.0.1:PORT --until ISO_TIMESTAMP --receipt evidence/endurance.json [--max-cases 3] [--start-index 0]');
    }
    values[key.slice(2)] = process.argv[i + 1];
  }
  if (!values.url || !values.until || !values.receipt) throw Error('Supply --url, --until and --receipt.');
  const url = new URL(values.url);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw Error('--url must be the native app URL at http://127.0.0.1:PORT.');
  }
  const until = Date.parse(values.until);
  if (!Number.isFinite(until) || until <= Date.now()) throw Error('--until must be a future ISO timestamp.');
  let summary = path.resolve(values.receipt);
  if (summary.endsWith('.jsonl')) summary = summary.slice(0, -1);
  else if (!summary.endsWith('.json')) summary += '.json';
  const maxCases = values['max-cases'] === undefined ? null : Number(values['max-cases']);
  const startIndex = values['start-index'] === undefined ? 0 : Number(values['start-index']);
  if (maxCases !== null && (!Number.isSafeInteger(maxCases) || maxCases < 1)) throw Error('--max-cases must be a positive integer. It selects a bounded pilot, not completion of the sustained deadline.');
  if (!Number.isSafeInteger(startIndex) || startIndex < 0) throw Error('--start-index must be a nonnegative integer.');
  return { base: url.origin, until, summary, rows: summary.replace(/\.json$/, '.jsonl'), maxCases, startIndex };
}

function randomForCase(index) {
  let state = (seed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}

function textForCase(length, index, slotIndex) {
  const accented = (index + slotIndex) % 2 === 1;
  const mark = `${(index + 1).toString(36).padStart(5, '0')}`;
  if ((index + slotIndex) % 4 === 2) {
    const word = accented ? 'ÉlanCrèmeMOTION' : 'MotionGraphicsCREATE';
    return (`M${mark}` + word.repeat(Math.ceil(length / word.length) + 1)).slice(0, length);
  }
  const words = accented ? 'Crème brûlée déjà vu café façade Élan naïve résumé ' : 'Motion makes every original idea move clearly across the frame ';
  return (`${mark} ` + words.repeat(Math.ceil(length / words.length) + 1)).slice(0, length);
}

function describeCase(index, formats) {
  const rng = randomForCase(index);
  const template = templates[index % templates.length];
  const [width, height] = dimensions[Math.floor(index / 3) % dimensions.length];
  const easing = easings[Math.floor(index / 45) % easings.length];
  const logoAspect = aspects[Math.floor(index / 9) % aspects.length];
  let format = formats.includes('mp4') ? 'mp4' : 'png';
  if ((index + 1) % 5 === 0) {
    const alternate = Math.floor((index + 1) / 5) % 2 === 1 ? 'mov' : 'png';
    format = formats.includes(alternate) ? alternate : 'png';
  }
  const ranges = template === 'kinetic-title' ? { Headline: [35, 140], Subheading: [10, 80] }
    : template === 'logo-reveal' ? { Headline: [20, 100], Subheading: [10, 80] }
      : { Name: [10, 55], Role: [10, 65] };
  const texts = Object.entries(ranges).map(([slot, [minimum, maximum]], slotIndex) => {
    const length = minimum + Math.floor(rng() * (maximum - minimum + 1));
    return { slot, text: textForCase(length, index, slotIndex), length };
  });
  return { index, seed, template, width, height, easing, logoAspect, format,
    alpha: format !== 'mp4', missingFont: (index + 1) % 11 === 0,
    negativeChars: (index + 1) % 7 === 0 ? [250, 500, 1000, 2000][Math.floor(index / 7) % 4] : 0,
    texts, name: `Automated endurance ${String(index + 1).padStart(6, '0')} ${template}` };
}

function aggregateDescriptor(testCase) {
  const { texts, ...rest } = testCase;
  return { ...rest, textSlots: texts.map(item => ({ slot: item.slot, characters: item.text.length, sha256: sha(item.text),
    diacritics: /[^\x00-\x7f]/.test(item.text), unbroken: !/\s/.test(item.text) })) };
}

function systemSample() {
  const disk = fs.statfsSync(root);
  const memory = process.memoryUsage();
  return { at: new Date().toISOString(), nodeRSSBytes: memory.rss, nodeHeapUsedBytes: memory.heapUsed,
    nodeExternalBytes: memory.external, nodeArrayBufferBytes: memory.arrayBuffers,
    hostAvailableRAMBytes: os.freemem(), hostTotalRAMBytes: os.totalmem(),
    diskFreeBytes: disk.bavail * disk.bsize };
}

function bounded(promise, milliseconds, message) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(Error(message)), milliseconds);
  })]).finally(() => clearTimeout(timer));
}

async function streamBytes(download) {
  const input = await download.createReadStream();
  if (!input) throw Error('The browser download has no readable stream.');
  const chunks = [];
  for await (const part of input) chunks.push(part);
  return Buffer.concat(chunks);
}

const verifyOutputPython = String.raw`
import io,json,math,subprocess,sys,zipfile
from PIL import Image,ImageChops,ImageStat
filename,kind=sys.argv[1:3]
spec=json.loads(sys.argv[3])
w,h=spec['width'],spec['height']
try:
    stream=None
    if kind=='png':
        with zipfile.ZipFile(filename) as archive:
            names=[name for name in archive.namelist() if name.endswith('.png')]
            assert len(names)==150, 'PNG sequence does not contain 150 frames'
            manifest=json.loads(archive.read('manifest.json'))
            assert manifest['frames']==manifest['expected_frames']==150
            assert manifest['width']==w and manifest['height']==h and manifest['fps']==30
            assert manifest['alpha'] is True
            assert all('frames/frame_%06d.png'%n in names for n in range(150))
            image=Image.open(io.BytesIO(archive.read('frames/frame_000075.png'))).convert('RGBA')
    else:
        stream=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_streams','-of','json',filename],timeout=30))['streams'][0]
        assert stream['width']==w and stream['height']==h
        assert int(stream['nb_frames'])==150 and stream['r_frame_rate']=='30/1'
        assert stream['codec_name']==('h264' if kind=='mp4' else 'prores')
        assert all(stream.get(k)=='bt709' for k in ['color_space','color_transfer','color_primaries'])
        pixels=subprocess.check_output(['ffmpeg','-v','error','-threads','2','-i',filename,'-vf',r'select=eq(n\,75)','-vsync','0','-frames:v','1','-threads','2','-f','rawvideo','-pix_fmt','rgba','pipe:1'],timeout=60)
        assert len(pixels)==w*h*4, 'Frame 75 did not decode at the requested dimensions'
        image=Image.frombytes('RGBA',(w,h),pixels)
    assert image.size==(w,h)
    alpha=image.getchannel('A')
    amin,amax=alpha.getextrema()
    if spec['alpha']:
        assert amin==0 and amax==255, 'Alpha export did not preserve transparent and opaque pixels'
        visible=alpha.point(lambda x: 255 if x>24 else 0).histogram()[255]
    else:
        target=Image.new('RGB',(w,h),tuple(bytes.fromhex(spec['background'].lstrip('#'))))
        channels=ImageChops.difference(image.convert('RGB'),target).split()
        difference=ImageChops.lighter(ImageChops.lighter(channels[0],channels[1]),channels[2])
        visible=difference.point(lambda x: 255 if x>22 else 0).histogram()[255]
    assert visible>=max(64,int(w*h*.0005)), 'Export is blank or has too little visible foreground'
    variance=ImageStat.Stat(image.convert('RGB')).stddev
    assert max(variance)>3, 'Export pixels have no meaningful variation'
    textchecks=[]
    for item in spec['textRegions']+spec.get('imageRegions',[]):
        x0=max(0,math.floor(item['x'])-2);y0=max(0,math.floor(item['y'])-2)
        x1=min(w,math.ceil(item['x']+item['width'])+2);y1=min(h,math.ceil(item['y']+item['height'])+2)
        assert x1>x0 and y1>y0, 'Text has an empty output region'
        region=image.crop((x0,y0,x1,y1))
        target=Image.new('RGB',region.size,tuple(bytes.fromhex(item['color'].lstrip('#'))))
        channels=ImageChops.difference(region.convert('RGB'),target).split()
        distance=ImageChops.lighter(ImageChops.lighter(channels[0],channels[1]),channels[2])
        close=distance.point(lambda x: 255 if x<=70 else 0)
        opaque=region.getchannel('A').point(lambda x: 255 if x>=48 else 0)
        matched=ImageChops.multiply(close,opaque).histogram()[255]
        assert matched>=max(3,int(region.width*region.height*.001)), 'Expected foreground-color pixels are missing from '+item['layer']
        textchecks.append({'layer':item['layer'],'regionPixels':region.width*region.height,'matchingVisiblePixels':matched})
    result={'frame':75,'width':w,'height':h,'frameCount':150,'alphaMin':amin,'alphaMax':amax,
            'visibleForegroundPixels':visible,'rgbStandardDeviation':[round(x,3) for x in variance],'textRegions':textchecks}
    if stream:result['stream']={key:stream.get(key) for key in ['codec_name','profile','pix_fmt','nb_frames','r_frame_rate','color_space','color_transfer','color_primaries']}
    print(json.dumps(result))
except Exception as error:
    print(json.dumps({'error':str(error)}));sys.exit(1)
`;

async function prepareCase(page, testCase) {
  return page.evaluate(async spec => {
    const engine = window.magicEffects;
    const ensure = (condition, message) => { if (!condition) throw Error(message); };
    const settle = async () => { await engine.render(); await document.fonts.ready; };
    const canonical = () => JSON.stringify(engine.project);
    const normalized = value => value.normalize('NFC').replace(/\s/g, '');
    await engine.loadTemplate(spec.template);
    engine.changeProject({ name: spec.name, width: spec.width, height: spec.height, duration: 5 });
    for (const item of spec.texts) {
      const layer = engine.project.layers.find(layer => layer.slot === item.slot && layer.type === 'text');
      ensure(layer, `Missing editable ${item.slot} slot`);
      engine.changeLayer(layer.id, { text: item.text });
    }
    const logo = engine.project.layers.find(layer => layer.slot && layer.type === 'image');
    ensure(logo, 'Template has no editable image slot');
    const canvas = document.createElement('canvas');
    canvas.width = spec.logoAspect >= 1 ? Math.min(1280, Math.round(320 * spec.logoAspect)) : Math.round(320 * spec.logoAspect);
    canvas.height = spec.logoAspect >= 1 ? Math.round(canvas.width / spec.logoAspect) : 320;
    const drawing = canvas.getContext('2d');
    drawing.fillStyle = `hsl(${(spec.index * 47 + 23) % 360} 78% 57%)`;
    drawing.fillRect(canvas.width * .05, canvas.height * .05, canvas.width * .9, canvas.height * .9);
    drawing.fillStyle = '#ffffff';
    drawing.beginPath();
    drawing.moveTo(canvas.width * .15, canvas.height * .75);
    drawing.lineTo(canvas.width * .5, canvas.height * .15);
    drawing.lineTo(canvas.width * .85, canvas.height * .75);
    drawing.closePath(); drawing.fill();
    drawing.fillStyle = '#17212e';
    drawing.fillRect(canvas.width * .42, canvas.height * .5, canvas.width * .16, canvas.height * .4);
    const logoColor = '#' + [...drawing.getImageData(Math.floor(canvas.width * .1), Math.floor(canvas.height * .1), 1, 1).data].slice(0, 3).map(value => value.toString(16).padStart(2, '0')).join('');
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    await engine.replaceImage(logo.id, new File([blob], `original-generated-logo-${spec.index}.png`, { type: 'image/png' }));
    const imported = engine.project.layers.find(layer => layer.id === logo.id);
    ensure(Math.abs(imported.naturalWidth / imported.naturalHeight - spec.logoAspect) < .001, 'Logo aspect ratio changed during import');
    for (const layer of [...engine.project.layers]) {
      if (!layer.locked && layer.keyframes.length) engine.changeLayer(layer.id, {
        keyframes: layer.keyframes.map(frame => ({ ...frame, easing: spec.easing }))
      });
    }
    if (spec.missingFont) {
      const layer = engine.project.layers.find(layer => layer.type === 'text' && layer.slot);
      engine.changeLayer(layer.id, { font: `Missing Endurance Font ${spec.index}` });
    }
    engine.setPreviewAlpha(spec.alpha);
    await settle();
    const positiveText = new Map(engine.project.layers.filter(layer => layer.type === 'text').map(layer => [layer.id, layer.text]));
    let negative = null;
    if (spec.negativeChars) {
      const layer = engine.project.layers.find(layer => layer.slot === 'Subheading') || engine.project.layers.find(layer => layer.slot === 'Role');
      ensure(layer, 'The overflow check has no smaller editable text slot');
      engine.changeLayer(layer.id, { text: 'W'.repeat(spec.negativeChars) });
      await settle();
      ensure(engine.warnings.some(message => message.includes('Export is paused')), 'The oversized text did not produce a fit warning');
      let blocked = false;
      try { await engine.export(spec.format, { alpha: spec.alpha }); }
      catch (error) { blocked = /Export is paused/.test(error.message); }
      ensure(blocked, 'The oversized title was exported instead of being blocked');
      negative = { characters: spec.negativeChars, warning: true, exportRejected: true, recovered: false };
      engine.changeLayer(layer.id, { text: positiveText.get(layer.id) });
      await settle();
      ensure(!engine.warnings.some(message => message.includes('Export is paused')), 'The fit warning did not clear after recovery');
      negative.recovered = true;
    }
    const warnings = [...engine.warnings];
    ensure(!warnings.some(message => /Export is paused|choose an image/i.test(message)), 'Bounded replacement content does not fit: ' + warnings.join('; '));
    ensure(warnings.length === (spec.missingFont ? 1 : 0), 'Unexpected authoring warnings: ' + warnings.join('; '));
    if (spec.missingFont) ensure(warnings[0].includes('unavailable') && warnings[0].includes(`Missing Endurance Font ${spec.index}`), 'Missing font fallback was not reported');

    const beforeInvalid = canonical(), inputRejections = [];
    const invalidInputs = [
      { kind: 'fps', value: [24, 25, 60][spec.index % 3], expected: /30 fps/ },
      { kind: 'duration', value: [0, .5, 31, 100][spec.index % 4], expected: /duration/ },
      { kind: 'duplicate-slot', expected: /unique/ }
    ];
    for (const invalid of invalidInputs) {
      const bad = structuredClone(engine.project);
      if (invalid.kind === 'duplicate-slot') {
        const slots = bad.layers.filter(layer => layer.slot);
        ensure(slots.length >= 2, 'Unique-slot validation needs two editable slots');
        slots[1].slot = spec.index % 2 ? ` ${slots[0].slot} ` : slots[0].slot;
      } else bad[invalid.kind] = invalid.value;
      let rejected = false;
      try { await engine.open(new File([JSON.stringify(bad)], 'invalid-endurance.mfx', { type: 'application/json' })); }
      catch (error) { rejected = invalid.expected.test(error.message); }
      ensure(rejected, `Invalid ${invalid.kind} was not rejected by the document opener`);
      ensure(canonical() === beforeInvalid, `Rejecting ${invalid.kind} changed the current document`);
      inputRejections.push({ kind: invalid.kind, value: invalid.value ?? null, rejected: true, documentUnchanged: true });
    }

    const snapshots = [], textRegions = [];
    for (const frame of [0, 15, 45, 75, 126, 149]) {
      engine.setFrame(frame);
      const svg = engine.container.querySelector('svg');
      ensure(svg, `No SVG at frame ${frame}`);
      let matrixCount = 0;
      for (const element of [svg, ...svg.querySelectorAll('*')]) {
        for (const attribute of ['transform', 'x', 'y', 'width', 'height', 'd']) {
          const value = element.getAttribute(attribute);
          ensure(!value || !/NaN|Infinity|undefined/.test(value), `Nonfinite SVG ${attribute} at frame ${frame}`);
        }
        if (element.getCTM) {
          const matrix = element.getCTM();
          if (matrix) { ensure(['a', 'b', 'c', 'd', 'e', 'f'].every(key => Number.isFinite(matrix[key])), `Invalid SVG matrix at frame ${frame}`); matrixCount++; }
        }
      }
      for (const layer of engine.project.layers) {
        const pose = engine.getPose(layer.id, frame);
        ensure(['x', 'y', 'scale', 'rotation', 'opacity'].every(key => Number.isFinite(pose[key])), `Invalid transform for ${layer.id}`);
      }
      // Lottie keeps hidden font-measurement text in <defs> and may render each
      // visible character as its own <text>. Its labelled layer group provides
      // the complete text bounds without counting the measurement helpers.
      const nodes = [...svg.querySelectorAll('text')].filter(node => !node.closest('defs') && node.textContent.trim());
      const groups = [...svg.querySelectorAll('[aria-label]')].filter(node => !node.closest('defs')
        && node.querySelector('text') && node.getAttribute('aria-label').trim());
      const previewText = normalized(nodes.map(node => node.textContent).join(''));
      ensure(nodes.length > 0, `The SVG has no text at frame ${frame}`);
      if (frame === 45 || frame === 75) {
        const inverse = svg.getCTM().inverse();
        for (const layer of engine.project.layers.filter(layer => layer.visible && layer.type === 'text')) {
          ensure(previewText.includes(normalized(layer.text)), `Preview is missing replacement text for ${layer.id}`);
          const node = groups.find(node => normalized(node.getAttribute('aria-label')) === normalized(layer.text));
          ensure(node, `No labelled SVG text layer for ${layer.id}`);
          ensure(normalized(node.textContent) === normalized(layer.text), `Visible glyphs differ from replacement text for ${layer.id}`);
          const currentPose = engine.getPose(layer.id, frame);
          // A hold segment can intentionally keep a late-entering layer hidden
          // at frame 45. Check its model/text identity, then wait until visible
          // before requiring measurable geometry.
          if (currentPose.opacity <= .1 || currentPose.scale <= .1) continue;
          const box = node.getBBox(), matrix = inverse.multiply(node.getCTM());
          const points = [[box.x, box.y], [box.x + box.width, box.y], [box.x, box.y + box.height], [box.x + box.width, box.y + box.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(matrix));
          const xs = points.map(point => point.x), ys = points.map(point => point.y);
          const x = Math.min(...xs), y = Math.min(...ys), width = Math.max(...xs) - x, height = Math.max(...ys) - y;
          ensure(width > 0 && height > 0, `Text has an empty layout for ${layer.id}`);
          ensure(x >= -2 && y >= -2 && x + width <= spec.width + 2 && y + height <= spec.height + 2, `Text clips the resized canvas: ${layer.id} at frame ${frame}`);
          if (frame === 75) textRegions.push({ layer: layer.id, x, y, width, height, color: layer.color });
        }
      }
      snapshots.push({ frame, svgTextNodes: nodes.length, finiteMatrices: matrixCount });
    }
    engine.setFrame(75);
    const svg = document.querySelector('#preview svg');
    const images = [...svg.querySelectorAll('image')].filter(node => !node.closest('defs'));
    ensure(images.length === 1, 'The hold frame must contain the replaceable logo');
    const logoBox = images[0].getBBox(), logoMatrix = svg.getCTM().inverse().multiply(images[0].getCTM());
    const logoPoints = [[logoBox.x, logoBox.y], [logoBox.x + logoBox.width, logoBox.y], [logoBox.x, logoBox.y + logoBox.height], [logoBox.x + logoBox.width, logoBox.y + logoBox.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(logoMatrix));
    const logoXs = logoPoints.map(point => point.x), logoYs = logoPoints.map(point => point.y);
    const logoRegion = {layer: 'replaceable-logo', x: Math.min(...logoXs), y: Math.min(...logoYs), width: Math.max(...logoXs) - Math.min(...logoXs), height: Math.max(...logoYs) - Math.min(...logoYs), color: logoColor};
    ensure(logoRegion.width > 0 && logoRegion.height > 0, 'The replaceable logo has no visible geometry');
    ensure(logoRegion.x >= -2 && logoRegion.y >= -2 && logoRegion.x + logoRegion.width <= spec.width + 2 && logoRegion.y + logoRegion.height <= spec.height + 2, 'The replaceable logo clips the resized canvas');
    const before = canonical();
    engine.changeProject({ name: spec.name + ' undo probe' });
    const after = canonical();
    ensure(before !== after && engine.canUndo, 'The undo probe did not change the document');
    engine.undo(); ensure(canonical() === before, 'Undo did not restore document identity');
    engine.redo(); ensure(canonical() === after, 'Redo did not restore the edited document');
    engine.undo(); ensure(canonical() === before, 'Undo after redo did not restore the original');
    await settle();
    return { project: canonical(), snapshots, textRegions, imageRegions: [logoRegion], warnings, negative, inputRejections,
      background: engine.project.background, undoRedoIdentity: true };
  }, testCase);
}

async function run() {
  const options = argumentsForRun();
  const recycleEvery = Number(process.env.MFX_CONTEXT_CASES || 25);
  assert(Number.isSafeInteger(recycleEvery) && recycleEvery > 0, 'MFX_CONTEXT_CASES must be a positive integer');
  fs.mkdirSync(path.dirname(options.summary), { recursive: true });
  if (fs.existsSync(options.summary) || fs.existsSync(options.rows)) throw Error('Receipt already exists. Preserve it and choose a fresh --receipt for this run.');
  const cache = path.join(root, '.cache', 'endurance');
  fs.mkdirSync(cache, { recursive: true });
  const lockPath = path.join(cache, 'runner.lock');
  const hashes = sourceHashes();
  const lock = fs.openSync(lockPath, 'wx', 0o600);
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString(), receipt: options.summary }) + '\n');
  let rows;
  try { rows = fs.openSync(options.rows, 'ax', 0o600); }
  catch (error) { fs.closeSync(lock); fs.unlinkSync(lockPath); throw error; }
  const started = Date.now();
  const summary = { schemaVersion: 1, kind: 'automated-sustained-authoring-and-real-export-validation',
    status: 'starting', seed, startedAt: new Date(started).toISOString(), until: new Date(options.until).toISOString(),
    humanTimingsClaimed: false, runMode: options.maxCases ? 'bounded-pilot' : 'sustained-until-deadline',
    maxCases: options.maxCases, startIndex: options.startIndex, nextIndex: options.startIndex,
    contextRecycleEveryCases: recycleEvery, contextRestarts: 0,
    driverHousekeeping: 'Close and recreate the isolated browser context between independent cases after the configured count, releasing Playwright request/response objects. The native app server remains running. Explicit driver GC is used if Node was launched with --expose-gc. This does not establish a single-page twelve-hour session.',
    nodeVersion: process.version, sourceSHA256: hashes, runnerSHA256: sha(fs.readFileSync(__filename)),
    rowFile: path.basename(options.rows), completedCases: 0, exportedFrames: 0, negativeCases: 0, missingFontCases: 0,
    byTemplate: {}, byDimensions: {}, byFormat: {}, byEasing: {}, byLogoAspect: {}, remoteAttempts: [], errors: [],
    current: null, resourceSamples: { initial: systemSample() } };
  let browser, context, page, heartbeat, currentFile, currentCase, lastPrint = Date.now(), failed = false, lastDiskBytes = null;
  const downloads = new Set(), activeSessions = new Set(), pageErrors = [];
  let token = '', interrupted = '', responseTasks = new Set(), formats = [], recyclingContext = false;
  const stopOnSignal = signal => {
    interrupted = signal;
    if (page && !page.isClosed()) {
      page.evaluate(() => window.__mfxEnduranceAbort?.abort()).catch(() => {}).finally(() => page.close().catch(() => {}));
    }
  };
  const stopOnInterrupt = () => stopOnSignal('SIGINT');
  const stopOnTerminate = () => stopOnSignal('SIGTERM');
  process.once('SIGINT', stopOnInterrupt);
  process.once('SIGTERM', stopOnTerminate);
  const writeSummary = () => {
    summary.updatedAt = new Date().toISOString();
    summary.elapsedSeconds = Math.round((Date.now() - started) / 1000);
    summary.resourceSamples.latest = systemSample();
    const free = summary.resourceSamples.latest.diskFreeBytes;
    summary.resourceSamples.minimumDiskFreeBytes = Math.min(summary.resourceSamples.minimumDiskFreeBytes ?? free, free);
    for (const thresholdGiB of [200, 100]) {
      const threshold = thresholdGiB * 1024 ** 3;
      if ((lastDiskBytes === null && free < threshold) || (lastDiskBytes !== null && (lastDiskBytes < threshold) !== (free < threshold))) {
        const event = { at: summary.updatedAt, thresholdGiB, below: free < threshold, freeBytes: free,
          action: 'Record the reserve observation for the owning cleanup workflow; application tests continue.' };
        summary.diskReserveEvents ??= [];
        summary.diskReserveEvents.push(event);
        console.log(JSON.stringify({ kind: 'disk-reserve-observation', ...event }));
      }
    }
    lastDiskBytes = free;
    const temporary = options.summary + '.tmp';
    fs.writeFileSync(temporary, JSON.stringify(summary, null, 2) + '\n');
    fs.renameSync(temporary, options.summary);
  };
  const appendRow = row => { fs.writeSync(rows, JSON.stringify(row) + '\n'); fs.fsyncSync(rows); };
  const progress = force => {
    if (force || Date.now() - lastPrint >= 60000) {
      lastPrint = Date.now();
      console.log(JSON.stringify({ at: new Date().toISOString(), status: summary.status, completedCases: summary.completedCases,
        exportedFrames: summary.exportedFrames, current: summary.current, until: summary.until }));
    }
  };
  const verifySources = () => assert.deepEqual(sourceHashes(), hashes, 'Frozen application source changed during the sustained run');
  const errorCount = () => pageErrors.length + summary.remoteAttempts.length;
  try {
    const prerequisite = spawnSync('python3', ['-c', 'import sys,PIL;print(sys.version.split()[0]+" Pillow "+PIL.__version__)'], { encoding: 'utf8', timeout: 10000 });
    assert.equal(prerequisite.status, 0, 'Existing Python/Pillow is required for independent pixel validation');
    summary.pixelVerifier = prerequisite.stdout.trim();
    browser = await chromium.launch({ executablePath: process.env.MFX_CHROMIUM, headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run'] });
    summary.browserVersion = await browser.version();
    const startPage = async () => {
    context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, serviceWorkers: 'block' });
    await context.route('**/*', route => {
      const address = route.request().url();
      const allowed = address.startsWith('data:') || address.startsWith(`blob:${options.base}/`) || (() => { try { return new URL(address).origin === options.base; } catch { return false; } })();
      if (allowed) return route.continue();
      if (summary.remoteAttempts.length < 20) summary.remoteAttempts.push({ at: new Date().toISOString(), url: address.slice(0, 1000), type: route.request().resourceType() });
      return route.abort('blockedbyclient');
    });
    if (context.routeWebSocket) await context.routeWebSocket('**', socket => {
      if (summary.remoteAttempts.length < 20) summary.remoteAttempts.push({ at: new Date().toISOString(), url: socket.url().slice(0, 1000), type: 'websocket' });
      socket.close();
    });
    page = await context.newPage();
    page.on('download', download => downloads.add(download));
    page.on('pageerror', error => { if (pageErrors.length < 20) pageErrors.push(error.message.slice(0, 2000)); });
    page.on('console', message => { if (message.type() === 'error' && pageErrors.length < 20) pageErrors.push(message.text().slice(0, 2000)); });
    page.on('response', response => {
      const address = response.url();
      if (address === options.base + '/api/export/start' && response.status() === 200) {
        const task = response.json().then(body => { if (/^[a-f0-9]{32}$/.test(body.id)) activeSessions.add(body.id); }).finally(() => responseTasks.delete(task));
        responseTasks.add(task);
      } else if (response.request().method() === 'DELETE' && address.startsWith(options.base + '/api/export/')) {
        activeSessions.delete(address.split('/').at(-1));
      }
    });
    await page.goto(options.base, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.magicEffects?.animation?.isLoaded && !window.magicEffects.busy, undefined, { timeout: 30000 });
    token = await page.evaluate(() => window.magicEffects.config.token);
    formats = await page.evaluate(() => window.magicEffects.config.formats);
    assert(formats.includes('png'), 'The baseline PNG exporter is not available');
    summary.formats = formats;
    for (const file of sourceFiles.filter(file => file.startsWith('public/'))) {
      const response = await page.request.get(options.base + '/' + file.slice('public/'.length), { maxRedirects: 0 });
      assert(response.ok(), `Cannot read the served local asset ${file}`);
      assert.equal(sha(await response.body()), hashes[file], `The running launcher embeds stale ${file}`);
    }
    assert.equal(errorCount(), 0, 'Runtime error or remote request while loading the app');
    };
    await startPage();
    summary.status = 'running'; writeSummary(); progress(true);
    let heartbeatBusy = false;
    heartbeat = setInterval(async () => {
      if (heartbeatBusy || recyclingContext) return;
      heartbeatBusy = true;
      try {
        if (page && summary.current) {
          const state = await page.evaluate(() => ({ frame: window.__mfxEnduranceFrame || 0,
            rendererJSHeapBytes: performance.memory?.usedJSHeapSize || null }));
          summary.current.exportFrame = state.frame;
          summary.resourceSamples.rendererJSHeapBytes = state.rendererJSHeapBytes;
        }
        writeSummary(); progress(false);
      } catch (error) { summary.heartbeatError = error.message; }
      finally { heartbeatBusy = false; }
    }, 60000);
    heartbeat.unref();

    for (let ordinal = 0; ; ordinal++) {
      if (interrupted) throw Error('Sustained validation was interrupted by ' + interrupted);
      verifySources();
      // A bounded pilot spreads its first three cases across all three canvas
      // dimensions/templates. Sustained runs and resumes use consecutive indices.
      const index = options.startIndex + ordinal * (options.maxCases ? 4 : 1);
      currentCase = describeCase(index, formats);
      if (options.maxCases) {
        currentCase.pilotOrdinal = ordinal;
        currentCase.logoAspect = aspects[(ordinal * 2) % aspects.length];
        currentCase.format = ['mp4', 'mov', 'png'].filter(format => formats.includes(format))[ordinal % formats.length];
        currentCase.alpha = currentCase.format !== 'mp4';
        currentCase.missingFont = ordinal % 3 === 1;
        currentCase.negativeChars = ordinal % 3 === 2 ? 250 : 0;
      }
      const caseStart = Date.now(), errorsBefore = errorCount();
      summary.current = { ...aggregateDescriptor(currentCase), stage: 'authoring', exportFrame: 0 };
      await page.evaluate(() => { window.__mfxEnduranceFrame = 0; });
      const prepared = await bounded(prepareCase(page, currentCase), 120000, 'Authoring, seek or layout checks did not finish within two minutes');
      const projectHash = sha(prepared.project);
      const saving = page.waitForEvent('download', { timeout: 30000 });
      await page.evaluate(() => window.magicEffects.save());
      const saved = await saving;
      const bytes = await streamBytes(saved);
      await saved.delete(); downloads.delete(saved);
      assert.equal(sha(JSON.stringify(JSON.parse(bytes.toString('utf8')))), projectHash, 'The actual .mfx download changed document identity');
      const reopened = await page.evaluate(async source => {
        await window.magicEffects.open(new File([source], 'endurance-roundtrip.mfx', { type: 'application/json' }));
        window.magicEffects.setFrame(75);
        return JSON.stringify(window.magicEffects.project);
      }, bytes.toString('utf8'));
      assert.equal(sha(reopened), projectHash, 'Save/reopen changed document identity');
      summary.current.stage = 'exporting';
      const downloading = page.waitForEvent('download', { timeout: 10 * 60000 });
      const exporting = page.evaluate(async spec => {
        window.__mfxEnduranceAbort = new AbortController();
        const result = await window.magicEffects.export(spec.format, { alpha: spec.alpha, signal: window.__mfxEnduranceAbort.signal,
          onProgress: update => { window.__mfxEnduranceFrame = update.frame; } });
        return { size: result.blob.size, filename: result.filename };
      }, currentCase);
      const [download, exported] = await bounded(Promise.all([downloading, exporting]), 10 * 60000, 'The complete 150-frame export did not finish within ten minutes');
      assert.equal(await download.failure(), null, 'The browser reported an export download failure');
      currentFile = path.join(cache, 'current.' + (currentCase.format === 'png' ? 'zip' : currentCase.format));
      await download.saveAs(currentFile);
      await download.delete(); downloads.delete(download);
      assert.equal(fs.statSync(currentFile).size, exported.size, 'Downloaded bytes do not match the engine export blob');
      summary.current.stage = 'decoding-and-checking-pixels';
      const verified = spawnSync('python3', ['-c', verifyOutputPython, currentFile, currentCase.format, JSON.stringify({
        width: currentCase.width, height: currentCase.height, alpha: currentCase.alpha,
        background: prepared.background, textRegions: prepared.textRegions, imageRegions: prepared.imageRegions
      })], { encoding: 'utf8', timeout: 90000, maxBuffer: 2 * 1024 * 1024 });
      assert.equal(verified.status, 0, 'Independent output validation failed: ' + (verified.stdout || verified.stderr || verified.error?.message));
      const pixels = JSON.parse(verified.stdout);
      const outputDigest = sha(fs.readFileSync(currentFile));
      fs.unlinkSync(currentFile); currentFile = null;
      verifySources();
      assert.equal(errorCount(), errorsBefore, 'A runtime error or remote request occurred during this case');
      const row = { status: 'passed', startedAt: new Date(caseStart).toISOString(), endedAt: new Date().toISOString(),
        automatedMilliseconds: Date.now() - caseStart, case: aggregateDescriptor(currentCase),
        saveReopenSHA256: projectHash, undoRedoIdentity: prepared.undoRedoIdentity,
        seeks: prepared.snapshots, warnings: prepared.warnings, negativeOverflow: prepared.negative,
        strictInputRejections: prepared.inputRejections,
        exportedBytes: exported.size, exportSHA256: outputDigest, pixels, resources: systemSample() };
      appendRow(row);
      summary.completedCases++; summary.exportedFrames += 150;
      if (currentCase.negativeChars) summary.negativeCases++;
      if (currentCase.missingFont) summary.missingFontCases++;
      for (const [map, key] of [['byTemplate', currentCase.template], ['byDimensions', `${currentCase.width}x${currentCase.height}`],
        ['byFormat', currentCase.format], ['byEasing', currentCase.easing], ['byLogoAspect', String(currentCase.logoAspect)]]) {
        summary[map][key] = (summary[map][key] || 0) + 1;
      }
      summary.lastCompleted = { index, endedAt: row.endedAt, automatedMilliseconds: row.automatedMilliseconds, outputSHA256: outputDigest };
      summary.nextIndex = index + (options.maxCases ? 4 : 1);
      summary.current = null; writeSummary(); progress(false);
      if ((options.maxCases && summary.completedCases >= options.maxCases) || Date.now() >= options.until) break;
      if (summary.completedCases % recycleEvery === 0) {
        recyclingContext = true;
        await Promise.allSettled([...responseTasks]);
        assert.equal(downloads.size, 0, 'Completed downloads must be removed before releasing the driver context');
        assert.equal(activeSessions.size, 0, 'Completed export sessions must be removed before releasing the driver context');
        const previous = context; page = null; context = null;
        await previous.close();
        if (global.gc) global.gc();
        await startPage();
        summary.contextRestarts++;
        recyclingContext = false; writeSummary();
        console.log(JSON.stringify({kind: 'driver-context-recycled', at: new Date().toISOString(), contextRestarts: summary.contextRestarts, completedCases: summary.completedCases, resources: systemSample()}));
      }
    }
    summary.deadlineReached = Date.now() >= options.until;
    summary.status = summary.deadlineReached ? 'completed' : 'pilot-completed'; summary.endedAt = new Date().toISOString();
  } catch (error) {
    failed = true; summary.status = interrupted ? 'interrupted' : 'failed'; summary.endedAt = new Date().toISOString();
    summary.errors.push({ message: error.message, stack: String(error.stack || '').slice(0, 8000) });
    if (currentCase) summary.nextIndex = currentCase.index;
    summary.runtimeErrors = pageErrors;
    if (!interrupted && page && !page.isClosed()) {
      try { await page.evaluate(() => window.__mfxEnduranceAbort?.abort()); } catch {}
      const screenshot = options.summary.replace(/\.json$/, '.failure.png');
      const project = options.summary.replace(/\.json$/, '.failure.mfx');
      try { await page.screenshot({ path: screenshot }); summary.failureScreenshot = path.basename(screenshot); } catch (captureError) { summary.screenshotError = captureError.message; }
      try { fs.writeFileSync(project, await page.evaluate(() => JSON.stringify(window.magicEffects.project, null, 2)) + '\n'); summary.failureProject = path.basename(project); } catch (captureError) { summary.projectCaptureError = captureError.message; }
    }
    appendRow({ status: summary.status, at: summary.endedAt, case: currentCase ? aggregateDescriptor(currentCase) : null,
      error: error.message, runtimeErrors: pageErrors, remoteAttempts: summary.remoteAttempts });
    console.error(JSON.stringify({ status: summary.status, error: error.message, receipt: options.summary }));
    process.exitCode = interrupted ? 130 : 1;
  } finally {
    if (heartbeat) clearInterval(heartbeat);
    await Promise.allSettled([...responseTasks]);
    for (const id of activeSessions) {
      try { await fetch(`${options.base}/api/export/${id}`, { method: 'DELETE', headers: { Origin: options.base, 'X-MFX-Token': token }, signal: AbortSignal.timeout(10000) }); }
      catch (error) { summary.cleanupError = error.message; }
    }
    for (const download of downloads) { try { await download.delete(); } catch {} }
    if (currentFile && fs.existsSync(currentFile)) fs.unlinkSync(currentFile);
    if (browser) { try { await browser.close(); } catch (error) { summary.browserCloseError = error.message; } }
    summary.browserClosed = !summary.browserCloseError;
    summary.temporaryExportRemoved = !currentFile || !fs.existsSync(currentFile);
    writeSummary();
    fs.closeSync(rows); fs.closeSync(lock); fs.unlinkSync(lockPath);
    process.removeListener('SIGINT', stopOnInterrupt); process.removeListener('SIGTERM', stopOnTerminate);
    if (!failed) progress(true);
  }
}

run().catch(error => { console.error(JSON.stringify({ status: 'startup-failed', error: error.message })); process.exitCode = 1; });
