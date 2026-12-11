// SPDX-License-Identifier: MIT
// Rename and number: the menu item and dialog, what goes with an image, undoing, numbers that overlap the present
// names, what is refused, the chosen images only, sub-folders, and the same in a folder the browser opened.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data/', tree = () => { const o = []; const walk = (p, pre) => { for (const n of fs.readdirSync(p).sort()) { const f = path.join(p, n); if (fs.statSync(f).isDirectory()) walk(f, pre + n + '/'); else o.push(pre + n); } }; walk(D, ''); return o; };
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const dlg = async (label) => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); if (label) { await page.locator('#dlgBtns button', { hasText: label }).first().click(); await page.waitForFunction(() => document.getElementById('dlg').hidden); } return t; };
  const idle = async () => { await page.waitForFunction(() => document.getElementById('busy').style.display === 'none'); await page.waitForTimeout(250); };
  const toast = () => page.evaluate(() => document.getElementById('toast').textContent);
  const open = async () => { await page.click('#bSaveMore'); await page.click('#bRename'); await page.waitForFunction(() => !document.getElementById('popRename').hidden); };
  const rels = () => page.evaluate(() => Datasetup.state.entries.map(e => e.rel).join());
  const go = async () => { await page.click('#bRenGo'); await idle(); };
  const before = tree(); let r, t;

  // ---------------- the menu and the dialog
  await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type(', more'); await page.keyboard.press('Control+s'); await idle();     // so that a_gray8.txt has a backup
  ok(tree().includes('backups/a_gray8.txt'), 'a backup exists to follow its image');
  await page.click('#bSaveMore');
  r = await page.evaluate(() => [document.getElementById('bRename').textContent.trim(), document.getElementById('bRenUndo').hidden, !!document.getElementById('bRename').title]);
  ok(r[0] === 'Rename and number…' && r[1] && r[2], 'the menu on Save all has “Rename and number…”, and no undo while nothing was renamed', r);
  await page.click('#bRename'); await page.fill('#renName', 'set');
  r = await page.evaluate(() => [document.getElementById('renList').textContent, document.getElementById('bRenGo').textContent, document.getElementById('renWho').value, document.getElementById('renDigits').value]);
  ok(/a_gray8\.jpg → set_001\.jpg/.test(r[0]) && /j_halfsize\.png → set_010\.png/.test(r[0]) && /… 5 more/.test(r[0]) && r[1] === 'Rename 10 images' && r[2] === 'listed' && r[3] === '3', 'the dialog shows the first and the last new names and how many images it will rename', r[0].slice(0, 60));
  await page.fill('#renName', 'a/b'); r = await page.evaluate(() => [document.getElementById('renList').textContent, document.getElementById('bRenGo').disabled]);
  ok(/cannot hold/.test(r[0]) && r[1], 'a name that cannot be a file name is refused');
  await page.fill('#renDigits', '3'); await page.fill('#renName', 'set'); await go(); t = tree();

  // ---------------- what goes with an image
  ok(t.includes('set_001.jpg') && t.includes('set_001-masklabel.png') && t.includes('set_001.txt') && t.includes('set_008-masklabel.webp') && t.includes('set_009.jpg') && !t.some(n => /gray8|halfsize|~ren/.test(n)), 'every image is renamed, with its mask and its text file', t.filter(n => /^set_00[19]/.test(n)));
  ok(t.includes('backups/set_001.txt') && !t.includes('backups/a_gray8.txt'), 'its backup follows it');
  ok(t.length === before.length + 1 && t.includes('sub/k_sub.png'), 'nothing else is touched: as many files as before, the sub-folder as it was', t.length);
  ok(await rels() === 'set_001.jpg,set_002.png,set_003.png,set_004.png,set_005.png,set_006.png,set_007.png,set_008.png,set_009.jpg,set_010.png' && /Renamed 10 images/.test(await toast()), 'the list shows the new names, each image keeping its kind of file', (await toast()).slice(0, 40));
  r = await page.evaluate(() => [Datasetup.doc.entry.rel, Datasetup.state.entries[0].hasMask, document.getElementById('tagText').value]);
  ok(r[0] === 'set_001.jpg' && r[1] && /more$/.test(r[2]), 'the image that was open is open under its new name, with its mask and tags', r);

  // ---------------- undo
  await page.click('#bSaveMore'); ok(!(await page.evaluate(() => document.getElementById('bRenUndo').hidden)), 'now the menu offers “Undo the last renaming”');
  await page.click('#bRenUndo'); r = await dlg('Put the old names back'); await idle(); t = tree();
  ok(/the 10 images/.test(r) && t.includes('a_gray8.jpg') && t.includes('a_gray8-masklabel.png') && t.includes('backups/a_gray8.txt') && t.includes('h_webp-masklabel.webp') && !t.some(n => /^set_|~ren/.test(n)) && t.length === before.length + 1, 'which puts every old name back', r.slice(0, 50));
  await page.click('#bSaveMore'); ok(await page.evaluate(() => document.getElementById('bRenUndo').hidden), 'and is then gone from the menu'); await page.click('#bSaveMore');

  // ---------------- new names that are in use by the images themselves
  await open(); await page.fill('#renName', 'set'); await go();
  await open(); await page.fill('#renName', 'set'); await page.fill('#renStart', '2');
  r = await page.evaluate(() => document.getElementById('renList').textContent); await go(); t = tree();
  ok(/set_001\.jpg → set_002\.jpg/.test(r) && t.includes('set_002.jpg') && t.includes('set_011.png') && t.includes('set_002.txt') && t.includes('set_011-masklabel.png') && !t.includes('set_001.jpg') && !t.some(n => /~ren/.test(n)) && t.length === before.length + 1, 'numbering again from 2 works though each new name is another image’s old one', t.filter(n => /^set_0(02|11)/.test(n)));
  r = await page.evaluate(async () => { const b = await createImageBitmap(await (await fetch('/api/file?rel=set_011-masklabel.png', { headers: { 'X-MS-Token': MS.token } })).blob()); return [b.width, b.height]; });
  ok(r[0] === 160 && r[1] === 120, 'and each mask is still its own image’s (the half-size one is the last)', r);

  // ---------------- what is refused
  fs.writeFileSync(D + 'zz_003.txt', 'in the way'); const mid = tree();
  await open(); await page.fill('#renName', 'zz'); await page.fill('#renStart', '1'); await page.click('#bRenGo'); r = await dlg('OK');
  ok(/Nothing was renamed: zz_003\.txt is already there/.test(r) && tree().join() === mid.join(), 'a name taken by a file that is not being renamed stops it before anything moves', r.slice(0, 60));
  fs.rmSync(D + 'zz_003.txt');
  await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type(', unsaved');
  await open(); await page.fill('#renName', 'pic'); await page.click('#bRenGo'); r = await dlg('Cancel');
  ok(/unsaved changes/.test(r) && tree().includes('set_002.jpg'), 'unsaved changes have to be saved first', r.slice(0, 40));
  if (!(await page.evaluate(() => document.getElementById('popRename').hidden))) await page.click('#bRenCancel');
  await page.click('#tagText'); await page.keyboard.press('Control+s'); await idle();

  // ---------------- the chosen images only
  await page.evaluate(() => { const es = Datasetup.state.entries; es[2].row.click(); es[4].row.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })); });
  await page.waitForTimeout(300); await open();
  r = await page.evaluate(() => [document.getElementById('renWho').value, document.getElementById('renWho').selectedOptions[0].textContent]);
  await page.fill('#renName', 'pair'); await go(); t = await rels();
  ok(r[0] === 'picked' && /2 chosen/.test(r[1]) && t.split(',').filter(n => /^pair_00[12]\.png$/.test(n)).length === 2 && t.split(',').filter(n => /^set_/.test(n)).length === 8, 'with several images chosen, only those are renamed', t);

  // ---------------- sub-folders
  await page.evaluate(() => Datasetup.setSetting('subfolders', true)); await page.waitForFunction(() => Datasetup.state.entries.some(e => e.rel === 'sub/k_sub.png') && document.getElementById('busy').style.display === 'none');
  await open(); await page.fill('#renName', 'n');
  r = await page.evaluate(() => [document.getElementById('renList').textContent, document.getElementById('renNote').textContent]);
  ok(/sub\/k_sub\.png → sub\/n_001\.png/.test(r[0]) && /numbered by itself/.test(r[1]), 'each sub-folder is numbered by itself', r[0].slice(-40));
  await page.evaluate(() => Datasetup.setSetting('renOne', true));
  r = await page.evaluate(() => [document.getElementById('renList').textContent, document.getElementById('renNote').textContent]);
  ok(/sub\/k_sub\.png → sub\/n_011\.png/.test(r[0]) && /run on through/.test(r[1]), 'or, by the setting, in one run across all', r[0].slice(-40));
  await go(); t = tree();
  ok(t.includes('sub/n_011.png') && t.includes('sub/n_011-masklabel.png') && t.includes('n_001.png') && t.includes('n_003.jpg') && !t.includes('sub/k_sub.png'), 'and an image in a sub-folder stays in it, with its mask');
  await page.evaluate(() => { Datasetup.setSetting('renOne', false); Datasetup.setSetting('subfolders', false); }); await page.waitForFunction(() => Datasetup.state.entries.length === 10 && document.getElementById('busy').style.display === 'none');

  // ---------------- a folder the browser opened itself, with masks in a folder
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(); try { await root.removeEntry('rensrc', { recursive: true }); } catch (e) {}
    const src = await root.getDirectoryHandle('rensrc', { create: true }), masks = await src.getDirectoryHandle('masks', { create: true });
    const put = async (d, name, blob) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(blob); await w.close(); };
    const c = new OffscreenCanvas(40, 30), g = c.getContext('2d'); g.fillStyle = '#259'; g.fillRect(0, 0, 40, 30); const img = await c.convertToBlob();
    await put(src, 'p1.png', img); await put(masks, 'p1.png', img); await put(src, 'p1.txt', new Blob(['a, b'])); await put(src, 'p2.png', img); await put(src, 'p2.caption', new Blob(['A caption.']));
    window.__src = src; await Datasetup.setDirectory(src, true); });
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp && Datasetup.state.entries.length === 2 && Datasetup.state.entries[0].stem === 'p1'); await page.evaluate(() => Datasetup.setSetting('maskWhere', 'folder'));
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp && Datasetup.state.entries.length === 2 && Datasetup.state.entries[0].stem === 'p1' && Datasetup.state.entries[0].hasMask);
  const fsTree = () => page.evaluate(async () => { const o = []; const walk = async (d, pre) => { for await (const [n, h] of d.entries()) { if (h.kind === 'directory') await walk(h, pre + n + '/'); else o.push(pre + n); } }; await walk(window.__src, ''); return o.sort().join(); });
  await open(); await page.fill('#renName', ''); r = await page.evaluate(() => document.getElementById('renList').textContent); await go(); t = await fsTree();
  ok(/p1\.png → 001\.png/.test(r) && t === '001.png,001.txt,002.caption,002.png,masks/001.png', 'there too, and without a name the images are called by their numbers; a mask in the folder of masks follows', t);
  ok(await page.evaluate(() => Datasetup.state.entries[0].hasMask && Datasetup.state.entries[0].rel === '001.png'), 'and is still found as that image’s mask');
  await page.click('#bSaveMore'); await page.click('#bRenUndo'); await dlg('Put the old names back'); await idle(); t = await fsTree();
  ok(t === 'masks/p1.png,p1.png,p1.txt,p2.caption,p2.png', 'and undone there as well', t);
  await page.evaluate(() => Datasetup.setSetting('maskWhere', 'beside'));

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
