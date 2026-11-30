const { chromium } = require('playwright');
const fs = require('fs');
const URL = 'http://127.0.0.1:8765/';
const expected = JSON.parse(fs.readFileSync('expected.json'));
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto(URL);
  await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp);
  const names = await page.evaluate(() => MaskStudio.state.entries.map(e => e.rel + (e.hasMask ? '*' : '')));
  ok(names.length === 10 && names[0] === 'a_gray8.jpg*' && names.includes('i_nomask.jpg') && !names.some(n => n.includes('sub/')),
     'server mode lists the folder on load (10 images, sub-folder not included by default)', names);
  ok(await page.evaluate(() => MaskStudio.canvasExact()), 'canvas self-check says this browser returns exact pixels (expected in Chromium)');

  // every mask format decodes to what Pillow gets
  for (let i = 0; i < names.length; i++) {
    const rel = names[i].replace('*', '');
    await page.evaluate(i => MaskStudio.gotoIndex(i), i);
    await page.waitForFunction(r => MaskStudio.doc && MaskStudio.doc.entry.rel === r && MaskStudio.doc.bmp, rel);
    if (!expected[rel]) continue;
    const r = await page.evaluate(exp => { const m = MaskStudio.doc.mask; let diff = 0, max = 0; for (let i = 0; i < m.length; i++) { const d = Math.abs(m[i] - exp[i]); if (d) { diff++; if (d > max) max = d; } } return { diff, max, n: m.length }; }, expected[rel]);
    const tol = rel.startsWith('j_') ? 2 : 0;       // the half-size mask is stretched: allow rounding differences from Pillow's resize
    ok(r.max <= tol, `mask of ${rel} matches Pillow's reading` + (tol ? ' (stretched, within 2 levels)' : ' exactly'), r);
  }

  // edit + save through the server, then check the file on disk
  await page.evaluate(() => MaskStudio.gotoIndex(0));
  await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.entry.rel === 'a_gray8.jpg' && MaskStudio.doc.bmp);
  await page.evaluate(() => { for (const [k, v] of Object.entries({ size: 30, soft: 40, strength: 100, grey: 255, blend: 'normal' })) MaskStudio.setSetting(k, v); MaskStudio.setTool('brush'); });
  const pt = async (x, y) => page.evaluate(([x, y]) => { const r = document.getElementById('view').getBoundingClientRect(), v = MaskStudio.view; return [r.left + v.ox + x * v.scale, r.top + v.oy + y * v.scale]; }, [x, y]);
  let [sx, sy] = await pt(20, 20); await page.mouse.move(sx, sy); await page.mouse.down(); [sx, sy] = await pt(60, 200); await page.mouse.move(sx, sy, { steps: 8 }); await page.mouse.up();
  await page.keyboard.press('Control+s');
  await page.waitForFunction(() => document.getElementById('busy').style.display === 'none' && MaskStudio.doc.stateId === MaskStudio.doc.savedId);
  fs.writeFileSync('edited_a.json', JSON.stringify(await page.evaluate(() => Array.from(MaskStudio.doc.mask))));
  // a new mask for the image that had none, and the webp-masked image (must write a .png, keep the .webp)
  for (const rel of ['i_nomask.jpg', 'h_webp.png']) {
    await page.evaluate(r => MaskStudio.gotoIndex(MaskStudio.state.entries.findIndex(e => e.rel === r)), rel);
    await page.waitForFunction(r => MaskStudio.doc && MaskStudio.doc.entry.rel === r && MaskStudio.doc.bmp, rel);
    [sx, sy] = await pt(100, 100); await page.mouse.move(sx, sy); await page.mouse.down(); [sx, sy] = await pt(200, 120); await page.mouse.move(sx, sy, { steps: 5 }); await page.mouse.up();
  }
  await page.click('#bSaveAll');
  await page.waitForFunction(() => document.getElementById('busy').style.display === 'none' && [...MaskStudio.docs.values()].every(d => d.stateId === d.savedId));
  ok(true, 'saved three masks through the server');

  // sub-folders on
  await page.evaluate(async () => { MaskStudio.setSetting('subfolders', true); await MaskStudio.openServerFolder(''); });
  await page.waitForFunction(() => MaskStudio.state.entries.length === 11);
  ok(await page.evaluate(() => MaskStudio.state.entries.some(e => e.rel === 'sub/k_sub.png' && e.hasMask)), 'with sub-folders on, the sub-folder image and its mask are listed');
  await page.evaluate(() => MaskStudio.gotoIndex(MaskStudio.state.entries.findIndex(e => e.rel === 'sub/k_sub.png')));
  await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.entry.rel === 'sub/k_sub.png' && MaskStudio.doc.bmp);
  ok(await page.evaluate(() => MaskStudio.doc.mask[120 * 320 + 160]) === 255, 'sub-folder mask loads');
  await page.evaluate(() => MaskStudio.setSetting('subfolders', false));

  // the folder API refuses anything it should
  const sec = await page.evaluate(async () => {
    const t = { 'X-MS-Token': window.MS_SERVER.token }, out = {};
    out.noToken = (await fetch('/api/list')).status;
    out.badToken = (await fetch('/api/list', { headers: { 'X-MS-Token': 'nope' } })).status;
    out.traversal = (await fetch('/api/file?rel=' + encodeURIComponent('../secret.txt'), { headers: t })).status;
    out.traversal2 = (await fetch('/api/file?rel=' + encodeURIComponent('sub/../../secret.txt'), { headers: t })).status;
    out.textFile = (await fetch('/api/file?rel=a_gray8.txt', { headers: t })).status;
    out.writeOutside = (await fetch('/api/mask?rel=' + encodeURIComponent('../x.png'), { method: 'POST', headers: t, body: new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])]) })).status;
    out.writeNotPng = (await fetch('/api/mask?rel=a_gray8.jpg', { method: 'POST', headers: t, body: new Blob(['hello']) })).status;
    out.writeNoSuchImage = (await fetch('/api/mask?rel=zzz.jpg', { method: 'POST', headers: t, body: new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])]) })).status;
    out.badFolder = (await fetch('/api/open?path=' + encodeURIComponent('/no/such/folder'), { method: 'POST', headers: t })).status;
    return out;
  });
  ok(sec.noToken === 403 && sec.badToken === 403, 'folder calls without the page token are refused', [sec.noToken, sec.badToken]);
  ok(sec.traversal === 400 && sec.traversal2 === 400 && sec.textFile === 404, 'files outside the folder, and non-pictures, are not served', [sec.traversal, sec.traversal2, sec.textFile]);
  ok(sec.writeOutside === 400 && sec.writeNotPng === 400 && sec.writeNoSuchImage === 400 && sec.badFolder === 400, 'writes outside the folder, non-PNG bodies and unknown images are refused', sec);

  // a page on another origin cannot read the token or use the folder API
  const other = await browser.newPage();
  await other.goto('file://' + require('path').resolve(__dirname, '..', 'mask-studio.html') + '');
  const cross = await other.evaluate(async () => {
    const out = {};
    try { await (await fetch('http://127.0.0.1:8765/')).text(); out.page = 'readable'; } catch (e) { out.page = 'blocked'; }
    try { await (await fetch('http://127.0.0.1:8765/api/list', { headers: { 'X-MS-Token': 'x' } })).text(); out.api = 'readable'; } catch (e) { out.api = 'blocked'; }
    try { out.health = (await (await fetch('http://127.0.0.1:8765/health')).json()).ok; } catch (e) { out.health = 'blocked'; }
    return out;
  });
  ok(cross.page === 'blocked' && cross.api === 'blocked' && cross.health === true, 'another page cannot read the served page (its token) or the folder API; SAM health is still reachable', cross);
  await page.screenshot({ path: 'shot_server.png' });
  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
