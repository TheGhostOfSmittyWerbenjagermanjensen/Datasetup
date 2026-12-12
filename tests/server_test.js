// SPDX-License-Identifier: MIT
const { chromium } = require('playwright');
const fs = require('fs');
const URL = 'http://127.0.0.1:8765/?ws=masks';
const expected = JSON.parse(fs.readFileSync('expected.json'));
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto(URL);
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const names = await page.evaluate(() => Datasetup.state.entries.map(e => e.rel + (e.hasMask ? '*' : '')));
  ok(names.length === 10 && names[0] === 'a_gray8.jpg*' && names.includes('i_nomask.jpg') && !names.some(n => n.includes('sub/')),
     'server mode lists the folder on load (10 images, sub-folder not included by default)', names);
  ok(await page.evaluate(() => Datasetup.canvasExact()), 'canvas self-check says this browser returns exact pixels (expected in Chromium)');

  // every mask format decodes to what Pillow gets
  for (let i = 0; i < names.length; i++) {
    const rel = names[i].replace('*', '');
    await page.evaluate(i => Datasetup.gotoIndex(i), i);
    await page.waitForFunction(r => Datasetup.doc && Datasetup.doc.entry.rel === r && Datasetup.doc.bmp, rel);
    if (!expected[rel]) continue;
    const r = await page.evaluate(exp => { const m = Datasetup.doc.mask; let diff = 0, max = 0; for (let i = 0; i < m.length; i++) { const d = Math.abs(m[i] - exp[i]); if (d) { diff++; if (d > max) max = d; } } return { diff, max, n: m.length }; }, expected[rel]);
    const tol = rel.startsWith('j_') ? 2 : 0;       // the half-size mask is stretched: allow rounding differences from Pillow's resize
    ok(r.max <= tol, `mask of ${rel} matches Pillow's reading` + (tol ? ' (stretched, within 2 levels)' : ' exactly'), r);
  }

  // edit + save through the server, then check the file on disk
  await page.evaluate(() => Datasetup.gotoIndex(0));
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel === 'a_gray8.jpg' && Datasetup.doc.bmp);
  await page.evaluate(() => { for (const [k, v] of Object.entries({ size: 30, soft: 40, strength: 100, grey: 255, blend: 'normal' })) Datasetup.setSetting(k, v); Datasetup.setTool('brush'); });
  const pt = async (x, y) => page.evaluate(([x, y]) => { const r = document.getElementById('view').getBoundingClientRect(), v = Datasetup.view; return [r.left + v.ox + x * v.scale, r.top + v.oy + y * v.scale]; }, [x, y]);
  let [sx, sy] = await pt(20, 20); await page.mouse.move(sx, sy); await page.mouse.down(); [sx, sy] = await pt(60, 200); await page.mouse.move(sx, sy, { steps: 8 }); await page.mouse.up();
  await page.keyboard.press('Control+s');
  await page.waitForFunction(() => document.getElementById('busy').style.display === 'none' && Datasetup.doc.stateId === Datasetup.doc.savedId);
  fs.writeFileSync('edited_a.json', JSON.stringify(await page.evaluate(() => Array.from(Datasetup.doc.mask))));
  // a new mask for the image that had none, and the webp-masked image (must write a .png, keep the .webp)
  for (const rel of ['i_nomask.jpg', 'h_webp.png']) {
    await page.evaluate(r => Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.rel === r)), rel);
    await page.waitForFunction(r => Datasetup.doc && Datasetup.doc.entry.rel === r && Datasetup.doc.bmp, rel);
    [sx, sy] = await pt(100, 100); await page.mouse.move(sx, sy); await page.mouse.down(); [sx, sy] = await pt(200, 120); await page.mouse.move(sx, sy, { steps: 5 }); await page.mouse.up();
  }
  await page.click('#bSaveAll');
  await page.waitForFunction(() => document.getElementById('busy').style.display === 'none' && [...Datasetup.docs.values()].every(d => d.stateId === d.savedId));
  ok(true, 'saved three masks through the server');

  // sub-folders on
  await page.evaluate(() => Datasetup.setSetting('subfolders', true));      // switching it lists the folder again
  await page.waitForFunction(() => Datasetup.state.entries.length === 11 && document.getElementById('busy').style.display === 'none' && Datasetup.doc && Datasetup.doc.bmp); await page.waitForTimeout(300);
  ok(await page.evaluate(() => Datasetup.state.entries.some(e => e.rel === 'sub/k_sub.png' && e.hasMask)), 'with sub-folders on, the sub-folder image and its mask are listed');
  await page.evaluate(() => Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.rel === 'sub/k_sub.png')));
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel === 'sub/k_sub.png' && Datasetup.doc.bmp);
  ok(await page.evaluate(() => Datasetup.doc.mask[120 * 320 + 160]) === 255, 'sub-folder mask loads');
  await page.evaluate(() => Datasetup.setSetting('subfolders', false)); await page.waitForFunction(() => Datasetup.state.entries.length === 10 && Datasetup.doc && Datasetup.doc.bmp);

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


  // ---------------- an empty mask is never saved as a file
  {
    const i = 0, w = (ms) => page.waitForTimeout(ms), press = async (id) => { await page.evaluate(id => document.getElementById(id).click(), id); await w(250); };
    const state = () => page.evaluate(i => { const e = Datasetup.state.entries[i], d = Datasetup.doc; return { has: e.hasMask, dirty: d.stateId !== d.savedId }; }, i);
    await page.evaluate(i => Datasetup.gotoIndex(i), i); await w(300);
    await press('bFillAll'); await page.keyboard.press('Control+s'); await w(500);
    const has1 = (await state()).has;
    await press('bClear'); await page.keyboard.press('Control+s'); await w(500);
    let st = await state();
    ok(has1 && !st.has && !st.dirty, 'clearing a saved mask and saving removes its file', [has1, st]);
    { const rel = await page.evaluate(i => Datasetup.state.entries[i].rel, i); const f = require('path').join(__dirname, 'data', rel.replace(/\.[^.]+$/, '') + '-masklabel.png'); ok(!fs.existsSync(f) && fs.existsSync(require('path').join(require('path').dirname(f), 'backups', require('path').basename(f))) && !fs.existsSync(f + '.bak'), 'on disk that file is gone, with a copy kept in the backups folder', rel); }
    await press('bFillAll'); await press('bClear');
    const dirty0 = (await state()).dirty;
    await page.keyboard.press('Control+s'); await w(500);
    st = await state();
    ok(dirty0 && !st.has && !st.dirty, 'saving an empty mask on an image without one writes no file and leaves nothing unsaved', [dirty0, st]);
  }

  // ---------------- Delete file: the mask file goes, the image has no mask; undo + save brings it back
  {
    const info = await page.evaluate(async () => { const i = Datasetup.state.entries.findIndex(e => e.hasMask); await Datasetup.gotoIndex(i); return { i, name: Datasetup.state.entries[i].maskName }; });
    await page.waitForTimeout(300);
    const off0 = await page.evaluate(() => document.getElementById('bDelete').disabled);
    await page.click('#bDelete'); await page.click('#dlgBtns button[data-value="no"]'); await page.waitForTimeout(200);
    const kept = await page.evaluate(i => Datasetup.state.entries[i].hasMask, info.i);
    await page.click('#bDelete'); await page.click('#dlgBtns button[data-value="yes"]'); await page.waitForTimeout(500);
    const after = await page.evaluate(i => { const e = Datasetup.state.entries[i], d = Datasetup.doc; return { has: e.hasMask, sum: d.mask.reduce((a, v) => a + v, 0), dirty: d.stateId !== d.savedId, off: document.getElementById('bDelete').disabled }; }, info.i);
    ok(!off0 && kept, 'Delete file asks first, and Cancel keeps the mask', [off0, kept]);
    ok(!after.has && after.sum === 0 && !after.dirty && after.off, 'Delete file: the image has no mask, nothing is unsaved, the button goes grey', after);
    { const f = require('path').join(__dirname, 'data', info.name); ok(!fs.existsSync(f) && fs.existsSync(require('path').join(require('path').dirname(f), 'backups', require('path').basename(f))), 'on disk the mask file is gone and a copy was kept in the backups folder', info.name);
      const st = await page.evaluate(async () => (await fetch('/api/unmask?rel=' + encodeURIComponent('../x.png'), { method: 'POST' })).status); ok(st === 403, 'deleting without the page token is refused', st); }
    await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
    const un = await page.evaluate(() => { const d = Datasetup.doc; return { sum: d.mask.reduce((a, v) => a + v, 0), dirty: d.stateId !== d.savedId }; });
    await page.keyboard.press('Control+s'); await page.waitForTimeout(600);
    const back = await page.evaluate(i => Datasetup.state.entries[i].hasMask, info.i);
    ok(un.sum > 0 && un.dirty && back, 'Undo brings the mask back as unsaved, and Save writes the file again', [un, back]);
  }
  // a page on another origin cannot read the token or use the folder API
  const other = await browser.newPage();
  await other.goto('file://' + require('path').resolve(__dirname, '..', 'datasetup.html') + '?ws=masks');
  const cross = await other.evaluate(async () => {
    const out = {};
    try { await (await fetch('http://127.0.0.1:8765/')).text(); out.page = 'readable'; } catch (e) { out.page = 'blocked'; }
    try { await (await fetch('http://127.0.0.1:8765/api/list', { headers: { 'X-MS-Token': 'x' } })).text(); out.api = 'readable'; } catch (e) { out.api = 'blocked'; }
    try { out.health = (await (await fetch('http://127.0.0.1:8765/health')).json()).ok; } catch (e) { out.health = 'blocked'; }
    return out;
  });
  ok(cross.page === 'blocked' && cross.api === 'blocked' && cross.health === true, 'another page cannot read the served page (its token) or the folder API; SAM health is still reachable', cross);
  // ---------------- downloads say how far they are
  {
    const py = String.raw`
import sys, io, json, pathlib; sys.path.insert(0, '..'); sys.argv = ['x']; sys.dont_write_bytecode = True
import datasetup_server as d
out = {'amount': [d._amount(5e6, 8e7), d._amount(1.2e9, 3.4e9), d._amount(3e6)]}
job = {'percent': None, 'detail': '', 'proc': None, 'cancel': False}; seen = {}
out['lines'] = [d._step_line('Downloading https://x/y/torch-2.9.whl (2.1 GB)', seen, job), d._step_line('Progress 1050000000 of 2100000000', seen, job), job['percent'], job['detail']]
out['after'] = [d._step_line('Installing collected packages: torch', seen, job), job['percent']]
d._run_step([sys.executable, '-c', 'print("Downloading a.whl (1 MB)"); print("Progress 5 of 10"); print("done")'], job)
out['step'] = [job['percent'], job['detail']]
out['old'] = d._pip_raw(['no-such-python', '-m', 'pip', 'install', '--progress-bar', 'off', 'x'])[4:6]
out['self'] = d._pip_raw([sys.executable, '-m', 'pip', 'install', '--progress-bar', 'off', '--upgrade', 'pip'])[4:6]
b = io.BytesIO(); d._fetch_into(pathlib.Path('expected.json').resolve().as_uri(), b, 1 << 24, 'big')
out['fetch'] = [len(b.getvalue()) == d._fetch['got'] == d._fetch['total'] > 0, d._fetch['on']]
try: d._fetch_into(pathlib.Path('expected.json').resolve().as_uri(), io.BytesIO(), 10, 'too big'); out['limit'] = 'none'
except ValueError as e: out['limit'] = str(e)
print('JSON' + json.dumps(out))`;
    const r = JSON.parse(require('child_process').execFileSync('python3', ['-c', py], { encoding: 'utf8' }).split('JSON').pop());
    ok(r.amount.join('|') === '5.0 of 80.0 MB|1.20 of 3.40 GB|3.0 MB', 'amounts are written in MB, or in GB from a gigabyte up', r.amount);
    ok(r.lines[0] === false && r.lines[1] === true && r.lines[2] === 50 && r.lines[3] === 'torch-2.9.whl: 1.05 of 2.10 GB', 'the installer’s reports of bytes become a percentage and “x of y” beside the file’s name', r.lines);
    ok(r.after[0] === false && r.after[1] === null && r.step[0] === null && r.step[1] === 'done', 'and the bar goes when the file has arrived', [r.after, r.step]);
    ok(r.old.join() === '--progress-bar,off' && r.self.join() === '--progress-bar,off', 'an installer too old to report, and the step that updates the installer, are left as they were', [r.old, r.self]);
    ok(r.fetch[0] === true && r.fetch[1] === false && r.limit === 'too big', 'a small file’s download keeps count of what has arrived against the whole, and stops past its limit', [r.fetch, r.limit]);
    const f = await page.evaluate(async () => (await fetch('/api/fetching', { headers: { 'X-MS-Token': window.MS_SERVER.token } })).json());
    ok(f.on === false && 'got' in f && 'total' in f, 'the page can ask how far a small download is', f);
    const t = await page.evaluate(() => { const b = document.getElementById('busy'), out = []; Datasetup.busyBytes({ on: true, got: 3200000, total: 12400000 }); out.push(b.textContent); Datasetup.busyBytes({ on: true, got: 3200000, total: 0 }); out.push(b.textContent); b.textContent = 'x'; Datasetup.busyBytes({ on: false, got: 1, total: 2 }); out.push(b.textContent); return out; });
    ok(t.join('|') === 'Downloading… 3.2 of 12.4 MB|Downloading… 3.2 MB|x', 'and shows it in the note at the top', t);
  }

  // ---------------- showing a file in the file manager (the server is told a file to write to instead of starting one)
  {
    const said = () => (fs.existsSync('reveal.log') ? fs.readFileSync('reveal.log', 'utf8').trim().split('\n').filter(Boolean) : []).map(x => x.replace(/\\/g, '/').split('/').slice(-2).join('/'));
    const menu = () => page.evaluate(() => { const m = document.getElementById('ctx'); return m.hidden ? null : { head: m.querySelector('.note').textContent, items: [...m.querySelectorAll('button')].map(b => b.textContent) }; });
    await page.evaluate(() => Datasetup.setWorkspace('tags')); await page.waitForTimeout(300);
    const rowOf = (name) => page.locator('#list .row', { hasText: name }).first();
    const es = await page.evaluate(() => Datasetup.state.entries.map(e => ({ name: e.name, stem: e.stem, tags: !!e.has.tags, cap: !!e.has.caption, mask: e.hasMask ? e.maskName : '' })));
    const withTags = es.find(e => e.tags && !e.mask && !e.cap), withMask = es.find(e => e.mask && !e.tags && !e.cap);
    ok(withTags && withTags.name === 'a_gray8.jpg' && withMask, 'the folder has an image with a tags file only and one with a mask only', [withTags, withMask]);
    await rowOf(withTags.name).click({ button: 'right' });
    let m = await menu();
    ok(m && /^Show in /.test(m.head) && m.items.join('|') === `Image: ${withTags.name}|Tags file: ${withTags.stem}.txt`, 'a right-click on an image in the list offers its files that are there: here the image and its tags file', m);
    await page.click('#ctx button:nth-of-type(2)'); await page.waitForTimeout(300);
    ok((await menu()) === null && said().join() === `data/${withTags.stem}.txt`, 'choosing one asks the server to show that file', said());
    await rowOf(withMask.name).click({ button: 'right' }); m = await menu();
    ok(m && m.items.join('|') === `Image: ${withMask.name}|Mask: ${withMask.mask}`, 'an image with a mask offers the mask, and no text file it does not have', m);
    await page.click('#ctx button:nth-of-type(1)'); await page.waitForTimeout(300);
    await rowOf(withMask.name).click({ button: 'right' }); await page.click('#ctx button:nth-of-type(2)'); await page.waitForTimeout(300);
    ok(said().slice(1).join() === `data/${withMask.name},data/${withMask.mask}`, 'the image and the mask are shown the same way', said());
    await page.keyboard.press('Escape');
    await rowOf('a_gray8.jpg').click(); await page.waitForFunction(() => /a_gray8\.txt/.test(document.getElementById('tagInfo').textContent));
    await page.click('#tagInfo', { button: 'right' }); m = await menu();
    ok(m && m.items.join('|') === 'Tags file: a_gray8.txt', 'the file name above the Tags box offers the tags file', m); await page.keyboard.press('Escape');
    await page.click('#capInfo', { button: 'right' }); m = await menu();
    ok(m && m.items.length === 0 && /not there yet/.test(m.head), 'a caption file that does not exist yet is not offered, and the menu says why', m); await page.keyboard.press('Escape');
    await page.click('#sName', { button: 'right' }); m = await menu();
    ok(m && m.items.join('|') === 'Image: a_gray8.jpg|Tags file: a_gray8.txt' && (await page.evaluate(() => !!document.getElementById('sName').title && !!document.getElementById('tagInfo').title)), 'the name in the status bar offers all of them, and these places say so when pointed at', m); await page.keyboard.press('Escape');
    const r = await page.evaluate(async () => { const go = async (q) => { const x = await fetch('/api/reveal?' + q, { method: 'POST', headers: { 'X-MS-Token': window.MS_SERVER.token } }); return x.status; }; return [await go('rel=' + encodeURIComponent('../expected.json')), await go('rel=nothing.jpg'), await go('rel=a_gray8.jpg&ext=.py'), await go('rel=a_gray8.jpg&ext=.caption')]; });
    ok(r.join() === '400,400,400,400' && said().length === 3, 'the server shows only files of the open folder that exist, and no file of a kind it does not handle', r);
    ok(typeof (await page.evaluate(() => window.MS_SERVER.os)) === 'string', 'the page is told the system, to name its file manager');
    await page.evaluate(() => Datasetup.setWorkspace('masks')); await page.waitForTimeout(300);
  }

  await page.screenshot({ path: 'shot_server.png' });
  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
