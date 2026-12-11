// SPDX-License-Identifier: MIT
// The dataset overview: its counts, image sizes against a training size in pixels or megapixels, shapes, tags,
// tokens, and the four filters it switches on. Sizes are checked against Pillow's reading of the same files.
const { chromium } = require('playwright');
const fs = require('fs');
const { execFileSync } = require('child_process');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/';
(async () => {
  execFileSync('python3', ['-I', '-c', `from PIL import Image\nim=Image.open('${D}03_bigger.jpg'); im.resize((1280,720)).save('${D}05_wide.webp'); im.resize((300,200)).save('${D}06_tiny.gif'); im.resize((640,960)).save('${D}07_tall.bmp'); im.save('${D}08_prog.jpg', progressive=True)`]);
  const truth = JSON.parse(execFileSync('python3', ['-I', '-c', `import json,os\nfrom PIL import Image\nprint(json.dumps({n: list(Image.open('${D}'+n).size) for n in sorted(os.listdir('${D}')) if not n.endswith(('.txt','.caption')) and 'masklabel' not in n}))`], { encoding: 'utf8' }));
  fs.writeFileSync(D + '01_jagged.txt', 'mychar, solo, red dress, long hair, smile'); fs.writeFileSync(D + '02_same_shape.txt', 'mychar, solo, hat, smile, outdoors');
  fs.writeFileSync(D + '03_bigger.txt', 'solo'); fs.writeFileSync(D + '04_wide.txt', ''); fs.writeFileSync(D + '05_wide.caption', 'Short.'); fs.writeFileSync(D + '01_jagged.caption', 'A figure stands in a field of tall grass.');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const set = (k, v) => page.evaluate(([k, v]) => Datasetup.setSetting(k, v), [k, v]).then(() => page.waitForTimeout(250));
  const ready = () => page.waitForFunction(() => { const t = document.getElementById('ovBody').textContent; return /Smallest/.test(t) && /different tag/.test(t) && /Up to 75/.test(t); });
  const tiles = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.ovtile')].map(t => [t.querySelector('span').textContent, t.querySelector('b').textContent + (t.tagName === 'BUTTON' ? '*' : '')])));
  const rows = (title) => page.evaluate((title) => { const s = [...document.querySelectorAll('.ovsec')].find(x => x.querySelector('h3').textContent.startsWith(title)); return s ? [...s.querySelectorAll('.ovrows .l')].map((l, i) => l.textContent + '=' + s.querySelectorAll('.ovrows .n')[i].textContent).join(' | ') : null; }, title);
  const listed = () => page.evaluate(() => Datasetup.state.entries.filter(e => !e.hide).map(e => e.rel.slice(0, 2)).join());
  const chips = () => page.evaluate(() => ({ on: [...document.querySelectorAll('#fChips .fc.on')].map(b => b.dataset.f).join(), shown: [...document.querySelectorAll('#fChips .fc')].filter(b => !b.hidden).map(b => b.dataset.f).join(), sum: document.getElementById('fSumRow').hidden ? null : document.getElementById('fSum').textContent }));
  let r;

  // ---------------- the arithmetic
  r = await page.evaluate(() => [[1200, 900, 1024], [1024, 1024, 1024], [832, 1216, 1024], [600, 600, 512], [4000, 1000, 1024], [900, 1200, 768]].map(([w, h, s]) => Datasetup.ovBucket(w, h, s * s).join('x')).join(' '));
  ok(r === '1152x896 1024x1024 832x1216 512x512 2048x512 640x896', 'a shape keeps the image’s proportions as nearly as steps of 64 allow, with no more area than the training size', r);
  r = await page.evaluate(async (names) => { const out = {}; for (const n of names) { const u = new Uint8Array(await (await fetch('/api/file?rel=' + encodeURIComponent(n), { headers: { 'X-MS-Token': window.MS_SERVER.token } })).arrayBuffer()); out[n] = Datasetup.ovHeaderSize(u.slice(0, 262144)); } return out; }, Object.keys(truth));
  ok(JSON.stringify(r) === JSON.stringify(truth), 'a file’s first bytes give its size for PNG, JPEG (progressive too), WebP, GIF and BMP, as Pillow reads them', r);

  // ---------------- the panel
  ok(await page.evaluate(() => !!document.getElementById('bOverview').title && document.getElementById('popOverview').hidden), 'a chart button sits above the image list');
  await set('ovSide', 512); await page.click('#bOverview'); await ready();
  r = await tiles();
  ok(r.images === '8' && r['no tags file'] === '4*' && r['no caption file'] === '6*' && r['no mask'] === '7*' && r['nearly empty text'] === '3*' && r.unsaved === '0', 'it counts what each image has; counts that list something are links', r);
  const area = 512 * 512, sizes = Object.values(truth), big = sizes.filter(s => s[0] * s[1] >= area).length, tiny = sizes.filter(s => s[0] * s[1] < area / 2).length;
  r = await rows('Image size');
  ok(r === `Large enough=${big} | A little small=${sizes.length - big - tiny} | Much too small=${tiny}` && tiny === 1, 'image sizes are judged against the training size', r);
  ok(/Smallest: 300 × 200\. Largest: 1280 × 720\./.test(await page.evaluate(() => document.getElementById('ovBody').textContent)), 'the smallest and the largest are named');
  r = await rows('Shapes');
  ok(/512 × 512 square=\d/.test(r) && r.split(' | ').reduce((a, x) => a + +x.split('=')[1], 0) === 8, 'every image falls into a shape', r);
  r = await page.evaluate(() => [...document.querySelectorAll('.ovtag')].map(t => t.textContent.trim()).join(' | '));
  ok(/^solo 3 \| mychar 2 \| smile 2 \|/.test(r) && /7 different tags/.test(await page.evaluate(() => document.getElementById('ovBody').textContent)) && /4 used only once/.test(await page.evaluate(() => document.getElementById('ovBody').textContent)), 'the tags are listed by how many images use them, with how many there are and how many are used once', r);
  ok(/^Up to 75=8/.test(await rows('Length in tokens')), 'the lengths in tokens are counted', await rows('Length in tokens'));
  r = await page.evaluate(() => { const p = document.getElementById('popOverview'), out = []; p.querySelectorAll('button, select, input').forEach(el => { if (!(el.title || (el.closest('.c') || {}).title) && !el.classList.contains('ovlink') && !el.classList.contains('ovtile')) out.push(el.id || el.dataset.k); }); return { wide: p.scrollWidth > p.clientWidth, tall: p.getBoundingClientRect().bottom > innerHeight, out }; });
  ok(!r.wide && !r.tall && r.out.length === 0, 'the panel fits a 1366 × 768 window, and its controls have descriptions', r);

  // ---------------- megapixels
  await page.selectOption('[data-k="ovUnit"]', 'mp'); await page.fill('[data-k="ovMP"]', '0.25'); await page.waitForTimeout(300);
  ok(await rows('Image size') === `Large enough=${big} | A little small=${sizes.length - big - tiny} | Much too small=${tiny}` && await page.evaluate(() => /Shapes at 0\.25 MP/.test(document.getElementById('ovBody').textContent) && document.getElementById('ovSideRow').style.display === 'none'), 'the training size can be given in megapixels: 0.25 MP judges as 512 pixels does', await rows('Image size'));
  await page.fill('[data-k="ovMP"]', '1'); await page.waitForTimeout(300);
  ok(/Large enough=0/.test(await rows('Image size')) && /1 MP/.test(await page.evaluate(() => document.getElementById('ovBody').textContent)), '1 MP is the area of 1024 × 1024', await rows('Image size'));
  await page.selectOption('[data-k="ovUnit"]', 'px'); await page.waitForTimeout(300);

  // ---------------- its links switch filters on
  await page.locator('.ovtile', { hasText: 'nearly empty text' }).click(); await page.waitForFunction(() => Datasetup.state.entries.filter(e => !e.hide).length === 3);
  r = await chips();
  ok(await listed() === '03,04,05' && r.on === 'thin' && r.sum === 'Under 3 tags or 5 caption words' && await page.evaluate(() => document.getElementById('popOverview').hidden), '“nearly empty text” lists the image with one tag, the one whose tags file is empty and the one with a one-word caption', [await listed(), r]);
  await page.click('#bOverview'); await ready(); await page.fill('[data-k="ovThinTags"]', '1'); await page.fill('[data-k="ovThinWords"]', '1'); await page.waitForTimeout(300);
  ok((await tiles())['nearly empty text'] === '1*' && await listed() === '04' && (await chips()).sum === 'Under 1 tags or 1 caption words', 'the two numbers can be changed: at 1 and 1 only the emptied file counts, and the list follows', [await tiles(), await listed()]);
  await page.fill('[data-k="ovThinTags"]', '6'); await page.waitForTimeout(300);
  ok((await tiles())['nearly empty text'] === '4*' && await listed() === '01,02,03,04', 'at 6 tags the files with five tags count too', await listed());
  await page.fill('[data-k="ovThinTags"]', '3'); await page.fill('[data-k="ovThinWords"]', '5'); await page.waitForTimeout(300); await page.click('#bOvClose');
  await page.click('#fcThin'); r = await chips();
  ok(await listed() === '01,02,03,04,05,06,07,08' && !r.shown.includes('thin') && r.sum === null, 'a click on its switch turns it off, and the switch goes away again', r);
  await page.click('#bOverview'); await ready(); await page.locator('.ovlink', { hasText: 'Much too small' }).click(); await page.waitForFunction(() => Datasetup.state.entries.filter(e => !e.hide).length === 1);
  r = await chips(); ok(await listed() === '06' && r.on === 'small' && /Much too small for 512 px/.test(r.sum), '“much too small” lists the image with fewer than half the pixels', [await listed(), r.sum]);
  await page.click('#bOverview'); await ready(); await page.locator('.ovlink', { hasText: 'used only once' }).click(); await page.waitForTimeout(400);
  r = await chips(); ok(r.on === 'rare' && await listed() === '01,02' && r.sum === 'A tag used once', '“used only once” lists the images that have a tag no other has; a link sets its own filter in place of the last', [r, await listed()]);
  await page.click('#fcClear'); await page.click('#bOverview'); await ready();
  const oddLink = page.locator('.ovlink', { hasText: 'in a shape with only one or two' });
  if (await oddLink.count()) { await oddLink.click(); await page.waitForTimeout(400); r = await chips(); ok(r.on === 'odd' && (await listed()).length > 0 && r.sum === 'Unusual shape', 'images in a shape that only one or two have can be listed', [await listed(), r.sum]); await page.click('#fcClear'); await page.click('#bOverview'); await ready(); }
  await page.locator('.ovtile', { hasText: 'no mask' }).click(); await page.waitForTimeout(400);
  r = await chips(); ok(r.on === 'nomask' && await page.evaluate(() => Datasetup.ws) === 'masks' && await listed() === '02,03,04,05,06,07,08', '“no mask” goes to the Masks workspace, where that filter is', r);
  await page.click('#fcClear'); await page.click('#bWsTags');

  // ---------------- a folder the browser opened itself
  r = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(); try { await root.removeEntry('ovsrc', { recursive: true }); } catch (e) {}
    const src = await root.getDirectoryHandle('ovsrc', { create: true });
    const put = async (name, blob) => { const w = await (await src.getFileHandle(name, { create: true })).createWritable(); await w.write(blob); await w.close(); };
    for (const [n, w, h, type] of [['a.png', 640, 480, 'image/png'], ['b.jpg', 300, 500, 'image/jpeg'], ['c.webp', 1024, 1024, 'image/webp']]) { const c = new OffscreenCanvas(w, h); c.getContext('2d').fillRect(0, 0, w, h); await put(n, await c.convertToBlob({ type })); }
    await Datasetup.setDirectory(src, true); return true; });
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp && Datasetup.state.entries.length === 3);
  await page.click('#bOverview'); await page.waitForFunction(() => /Smallest/.test(document.getElementById('ovBody').textContent));
  r = await page.evaluate(() => [...Datasetup.ov.sizes.entries()].map(([k, v]) => k + ':' + v.w + 'x' + v.h).sort().join());
  ok(r === 'a.png:640x480,b.jpg:300x500,c.webp:1024x1024' && /Tokens are counted through Datasetup’s server|Length in tokens/.test(await page.evaluate(() => document.getElementById('ovBody').textContent)), 'there the page reads the sizes itself', r);

  await browser.close(); for (const n of ['05_wide.webp', '06_tiny.gif', '07_tall.bmp', '08_prog.jpg', '05_wide.caption']) fs.rmSync(D + n, { force: true });
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
