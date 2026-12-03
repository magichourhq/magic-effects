// Actual local UI exports. No browser or dependency downloads are performed.
const { chromium } = require(process.env.MFX_PLAYWRIGHT_PATH || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const base = process.env.MFX_URL || 'http://127.0.0.1:8145';
const output = path.join(root, 'evidence');
fs.mkdirSync(path.join(output, 'exports'), { recursive: true });
fs.mkdirSync(path.join(output, 'ui'), { recursive: true });
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.MFX_CHROMIUM, headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
  const errors = [], external = [], results = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route('**/*', route => {
    if (route.request().url().startsWith(base + '/')) return route.continue();
    external.push(route.request().url()); return route.abort();
  });
  try {
    await page.goto(base);
    await page.waitForFunction(() => window.magicEffects?.animation?.isLoaded);
    for (const id of ['kinetic-title', 'lower-third', 'logo-reveal']) {
      const serial=await page.evaluate(()=>magicEffects.renderSerial),response=page.waitForResponse(r=>new URL(r.url()).pathname==='/templates/'+id+'.mfx'&&r.ok());
      await page.click(`[data-template="${id}"]`);await(await response).finished();
      await page.waitForFunction(({id,serial})=>magicEffects.project.referenceId===id&&magicEffects.renderSerial>serial&&magicEffects.animation.isLoaded,{id,serial});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await page.evaluate(() => { magicEffects.setFrame(75); magicEffects.select(null); });
      assert.deepEqual(await page.evaluate(() => magicEffects.warnings), []);
      await page.screenshot({ path: path.join(output, 'ui', id + '-editor.png') });
      const source = await page.evaluate(() => JSON.stringify(magicEffects.project, null, 2));
      fs.writeFileSync(path.join(output, 'exports', id + '.mfx'), source + '\n');
      fs.writeFileSync(path.join(output, 'exports', id + '.lottie.json'), await page.evaluate(() => JSON.stringify(magicEffects.toLottie({ alpha: true }))));
      const formats = id === 'lower-third' ? ['mp4', 'mov'] : id === 'kinetic-title' ? ['mp4', 'png'] : ['mp4'];
      for (const format of formats) {
        await page.click('#open-export');
        await page.check(`input[name=format][value=${format}]`);
        if (format !== 'mp4') await page.check('#export-alpha');
        const start = performance.now();
        const downloading = page.waitForEvent('download', { timeout: 180000 });
        await page.click('#start-export');
        const download = await downloading;
        const filename = id + (format === 'png' ? '-alpha.zip' : format === 'mov' ? '-alpha.mov' : '.mp4');
        await download.saveAs(path.join(output, 'exports', filename));
        assert.equal(await download.failure(), null);
        await page.waitForFunction(() => !magicEffects.busy);
        assert.equal(await page.locator('#export-error').isVisible(), false);
        results.push({ template: id, format, alpha: format !== 'mp4', filename, milliseconds: Math.round(performance.now() - start) });
        await page.locator('#export-dialog .modal-close').click();
        console.log(JSON.stringify(results.at(-1)));
      }
    }
    assert.deepEqual(external, []); assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(output, 'ui-smoke.json'), JSON.stringify({ at: new Date().toISOString(), browser: await browser.version(),
      source: 'actual local browser UI, external requests blocked', results, errors, external }, null, 2) + '\n');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
