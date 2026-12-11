// SPDX-License-Identifier: MIT
// Keeping unsaved work for recovery: copies put aside after a change, taken away on save, offered when the folder
// is opened again, through the server and in a folder the browser opened. The page is opened with ?recover=1,
// since under the test server recovery is otherwise off (so that no other suite is asked about it).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/', URL = 'http://127.0.0.1:8765/?recover=1', read = (n) => fs.existsSync(D + n) ? fs.readFileSync(D + n, 'utf8') : null;
const kept = () => { const out = []; const walk = (p) => { if (!fs.existsSync(p)) return; for (const n of fs.readdirSync(p)) { const f = path.join(p, n); if (fs.statSync(f).isDirectory()) walk(f); else if (n !== 'index.json') out.push(n.split('.').pop()); } }; walk('samdata/recovery'); return out.sort().join(); };
(async () => {
  fs.writeFileSync(D + '01_jagged.txt', 'mychar, red dress'); fs.writeFileSync(D + '03_bigger.caption', 'A caption as saved.');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 900 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  const open = async () => { await page.goto(URL); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); };
  const dlg = async (label) => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); if (label) { await page.locator('#dlgBtns button', { hasText: label }).first().click(); await page.waitForFunction(() => document.getElementById('dlg').hidden && document.getElementById('busy').style.display === 'none'); await page.waitForTimeout(250); } return t; };
  const noDlg = async () => { await page.waitForTimeout(700); return page.evaluate(() => document.getElementById('dlg').hidden); };
  const go = (n) => page.evaluate(async (n) => { await Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.rel.startsWith(n))); }, n).then(() => page.waitForFunction(n => Datasetup.doc && Datasetup.doc.bmp && Datasetup.doc.entry.rel.startsWith(n) && !document.getElementById('tagText').readOnly, n));
  const sweep = () => page.evaluate(() => Datasetup.recSweep());
  const sum = () => page.evaluate(() => { let s = 0; for (const v of Datasetup.doc.mask) s += v; return s; });
  const badges = () => page.evaluate(() => Datasetup.state.entries.map(e => e.rel.slice(0, 2) + ':' + [...e.row.querySelectorAll('.tag.dirty')].map(t => t.textContent.replace('• ', '')).join('+')).join(' '));
  let r;

  // ---------------- copies are put aside, and offered again
  await open(); ok(await noDlg() && kept() === '', 'with nothing kept, opening a folder asks nothing');
  await go('01'); await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type(', new tag');
  await go('03'); await page.click('#capText'); await page.keyboard.press('Control+a'); await page.keyboard.type('A caption being rewritten');
  await page.click('#bWsMasks'); await go('02'); await page.click('#bFillAll'); await page.waitForTimeout(300); const filled = await sum();
  await page.waitForTimeout(4200);
  ok(kept() === 'caption,mask,tags' && read('01_jagged.txt') === 'mychar, red dress', 'a few seconds after a change, the unsaved tags, caption and mask are put aside; the files themselves are untouched', kept());
  await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  r = await dlg();
  ok(/Unsaved work from an earlier time was found for 3 images/.test(r) && /01_jagged\.png \(tags\)/.test(r) && /02_same_shape\.png \(mask\)/.test(r) && /03_bigger\.jpg \(caption\)/.test(r) && /Nothing is written until you save/.test(r) && await page.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].map(b => b.textContent).join('|')) === 'Bring it back|Discard it|Not now', 'opening the folder again, as after a crash, names what was found and offers to bring it back, discard it, or leave it for now', r.slice(0, 80));

  // ---------------- not now, then bring it back
  await dlg('Not now'); await sweep();
  ok(await badges() === '01: 02: 03: 04:' && kept() === 'caption,mask,tags', '“Not now” changes nothing and keeps the copies');
  await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await dlg('Bring it back');
  ok(await badges() === '01:tags 02:mask 03:caption 04:', 'brought back, each image shows as unsaved for what was kept', await badges());
  await page.evaluate(() => Datasetup.setWorkspace('tags')); await go('01');
  ok(await page.inputValue('#tagText') === 'mychar, red dress, new tag' && read('01_jagged.txt') === 'mychar, red dress', 'the tags are back in their box as they were typed, and nothing has been written', await page.inputValue('#tagText'));
  await go('03'); ok(await page.inputValue('#capText') === 'A caption being rewritten', 'so is the caption');
  await page.click('#bWsMasks'); await go('02'); ok(await sum() === filled && filled > 0 && !fs.existsSync(D + '02_same_shape-masklabel.png'), 'and the mask, exactly as it was', [await sum(), filled]);
  await sweep(); ok(kept() === 'caption,mask,tags', 'while they stay unsaved, the copies stay');
  await page.keyboard.press('Control+Shift+s'); await page.waitForFunction(() => document.getElementById('bSaveAll').disabled); await sweep();
  ok(read('01_jagged.txt') === 'mychar, red dress, new tag' && read('03_bigger.caption') === 'A caption being rewritten' && fs.existsSync(D + '02_same_shape-masklabel.png') && kept() === '', 'Save all writes them, and the copies are taken away', kept());
  await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); ok(await noDlg(), 'after that, opening the folder asks nothing');

  // ---------------- discard; the setting
  await page.evaluate(() => Datasetup.setWorkspace('tags')); await go('04'); await page.click('#tagText'); await page.keyboard.type('throwaway'); await sweep();
  ok(kept() === 'tags', 'another unsaved change is put aside');
  await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await dlg('Discard it');
  ok(kept() === '' && await badges() === '01: 02: 03: 04:', '“Discard it” removes the copies and brings nothing back');
  await page.evaluate(() => { Datasetup.setWorkspace('tags'); Datasetup.setSetting('recover', false); }); await go('04'); await page.click('#tagText'); await page.keyboard.type('not kept'); await sweep(); await page.waitForTimeout(3500);
  ok(kept() === '', 'with the setting off, nothing is put aside');
  await page.evaluate(() => Datasetup.setSetting('recover', true)); await sweep(); ok(kept() === 'tags', 'switched on again, the unsaved change is put aside');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200); await sweep();
  ok(kept() === '', 'a change that is undone back to what is saved has no copy any more', await page.inputValue('#tagText'));
  ok(await page.evaluate(() => { const el = document.querySelector('[data-k="recover"]'); return !!(el.title || el.closest('.c').title); }), 'the setting has a description');

  // ---------------- a folder the browser opened itself: the copies are in the browser's own storage
  const openFs = () => page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(); let src; try { src = await root.getDirectoryHandle('recsrc'); } catch (e) {
      src = await root.getDirectoryHandle('recsrc', { create: true });
      const put = async (name, blob) => { const w = await (await src.getFileHandle(name, { create: true })).createWritable(); await w.write(blob); await w.close(); };
      const c = new OffscreenCanvas(60, 40); c.getContext('2d').fillRect(0, 0, 60, 40); await put('p1.png', await c.convertToBlob()); await put('p1.txt', new Blob(['a, b'])); }
    await Datasetup.setDirectory(src, true); return true; });
  await page.evaluate(async () => { try { await (await navigator.storage.getDirectory()).removeEntry('recsrc', { recursive: true }); } catch (e) {} });
  await openFs(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp && Datasetup.state.entries.length === 1 && !document.getElementById('tagText').readOnly);
  await page.evaluate(() => Datasetup.setWorkspace('masks')); await page.click('#bFillAll'); await page.waitForTimeout(300); await page.evaluate(() => Datasetup.setWorkspace('tags'));
  await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type(', c'); await sweep();
  r = await page.evaluate(async () => (await Datasetup.recStore.list()).map(x => x.rel + ':' + x.kind).join());
  ok(r.split(',').sort().join() === 'p1.png:mask,p1.png:tags' && kept() === '', 'there the copy is kept by the browser, not by the server', r);
  await page.waitForTimeout(700);                                       // settings reach the server a moment after they change
  await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await page.waitForTimeout(600);

  if (!(await page.evaluate(() => document.getElementById('dlg').hidden))) await dlg('Discard it');      // the server folder has nothing kept; this is only a guard
  openFs(); r = await dlg('Bring it back'); await page.waitForFunction(() => /c$/.test(document.getElementById('tagText').value), null, { timeout: 5000 }).catch(() => {});
  ok(/found for one image/.test(r) && await page.inputValue('#tagText') === 'a, b, c', 'and offered when that folder is opened again', await page.inputValue('#tagText'));
  ok(await sum() === 60 * 40 * 255, 'with its mask', await sum());

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
