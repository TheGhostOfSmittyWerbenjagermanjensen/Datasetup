// SPDX-License-Identifier: MIT
// Backups: the copy kept before a mask or text file is first changed, in a folder or beside the file.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/', read = (n) => fs.existsSync(D + n) ? fs.readFileSync(D + n, 'utf8') : null, has = (n) => fs.existsSync(D + n), ls = (d) => fs.existsSync(D + d) ? fs.readdirSync(D + d).sort() : [];
(async () => {
  fs.writeFileSync(D + '01_jagged.txt', 'first tags'); fs.writeFileSync(D + '01_jagged.caption', 'First caption.'); fs.writeFileSync(D + '02_same_shape.txt', 'two');
  fs.writeFileSync(D + '03_bigger.txt.bak', 'old three'); fs.writeFileSync(D + '02_same_shape.txt.bak', 'old two'); fs.writeFileSync(D + 'notes.md.bak', 'not ours');
  const mask1 = fs.readFileSync(D + '01_jagged-masklabel.png');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1700, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const settle = () => page.waitForTimeout(200), idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const set = (k, v) => page.evaluate(([k, v]) => Datasetup.setSetting(k, v), [k, v]).then(settle);
  const yes = async () => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); await page.click('#dlgBtns .primary'); await settle(); return t; };
  const saveMask = async () => { await page.evaluate(() => { const d = Datasetup.doc; Datasetup.applyPure(d, (m) => m.map(v => 255 - v), false); }); await page.keyboard.press('Control+s'); await page.waitForFunction(() => Datasetup.doc.stateId === Datasetup.doc.savedId); await idle(); await settle(); };
  const typeTags = async (t) => { await page.click('#tagText'); await page.keyboard.press('Control+a'); await page.keyboard.type(t); await page.keyboard.press('Control+s'); await idle(); await page.waitForTimeout(400); };
  let r;

  // ---------------- the folder, by default
  await saveMask();
  ok(has('backups/01_jagged-masklabel.png') && fs.readFileSync(D + 'backups/01_jagged-masklabel.png').equals(mask1) && !has('01_jagged-masklabel.png.bak'), 'before a mask is first overwritten, it is kept in the backups folder under its own name');
  const edited = fs.readFileSync(D + '01_jagged-masklabel.png'); await saveMask();
  ok(fs.readFileSync(D + 'backups/01_jagged-masklabel.png').equals(mask1) && !fs.readFileSync(D + '01_jagged-masklabel.png').equals(edited), 'a later save does not replace the copy: it stays the original');
  await page.evaluate(() => Datasetup.setWorkspace('tags')); await settle(); await typeTags('second tags');
  ok(read('01_jagged.txt') === 'second tags' && read('backups/01_jagged.txt') === 'first tags' && !has('01_jagged.txt.bak'), 'the same goes for a tag file', ls('backups'));
  await page.click('#capText'); await page.keyboard.press('Control+a'); await page.keyboard.type('Second caption.'); await page.keyboard.press('Control+s'); await idle(); await page.waitForTimeout(400);
  ok(read('backups/01_jagged.caption') === 'First caption.', 'and a caption file');
  ok(ls('.').filter(n => /^01_jagged/.test(n)).join() === '01_jagged-masklabel.png,01_jagged.caption,01_jagged.png,01_jagged.txt', 'beside the image there is nothing but the image, its mask and its two text files', ls('.').filter(n => /^01_jagged/.test(n)));
  await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const N = await page.evaluate(() => Datasetup.state.entries.length);
  await set('subfolders', true); await page.waitForTimeout(700); await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  r = await page.evaluate(() => Datasetup.state.entries.map(e => e.rel));
  ok(await page.evaluate(() => Datasetup.S.subfolders === true) && r.length === N && !r.some(x => /backups/.test(x)), 'with sub-folders included, the backups folder is not listed as images', r.length);
  await set('subfolders', false); await page.waitForTimeout(700); await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);

  // ---------------- deleting a mask
  await page.evaluate(() => Datasetup.setWorkspace('masks')); await settle();
  await page.click('#bDelete'); r = await yes(); await idle(); await settle();
  ok(/kept in the folder “backups” unless one is there already/.test(r) && !has('01_jagged-masklabel.png') && fs.readFileSync(D + 'backups/01_jagged-masklabel.png').equals(mask1), 'deleting a mask file says where the copy is; the copy already there is left as it is', r.slice(-90));

  // ---------------- old .bak files
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('bakDir')); await settle();
  ok(await page.evaluate(() => { const l = document.querySelector('[data-k=bakDir]').closest('label'); return l.offsetParent !== null && !!document.getElementById('bBakGather').title && !!l.querySelector('input').title; }), 'Settings has the folder’s name and a button for old .bak files');
  await page.click('#bBakGather'); await idle(); await settle(); r = await page.evaluate(() => document.getElementById('toast').textContent);
  ok(read('backups/03_bigger.txt') === 'old three' && !has('03_bigger.txt.bak') && /2 backups moved/.test(r), 'the button moves a name.bak file into the folder under its file’s own name', r);
  fs.writeFileSync(D + '01_jagged.txt.bak', 'a later copy'); await page.click('#bBakGather'); await idle(); await settle(); r = await page.evaluate(() => document.getElementById('toast').textContent);
  ok(read('01_jagged.txt.bak') === 'a later copy' && read('backups/01_jagged.txt') === 'first tags' && /1 stayed/.test(r), 'one whose place in the folder is taken stays where it is', r);
  ok(read('02_same_shape.txt.bak') === null && read('backups/02_same_shape.txt') === 'old two' && has('notes.md.bak'), 'and files that are not Datasetup’s kind are not touched');

  // ---------------- the folder's name
  await page.fill('[data-k=bakDir]', 'kept'); await page.evaluate(() => document.querySelector('[data-k=bakDir]').dispatchEvent(new Event('change'))); await settle(); await page.keyboard.press('Escape');
  await page.evaluate(() => Datasetup.setWorkspace('tags')); await page.locator('#list .row').nth(1).click(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel.startsWith('02_')); await settle(); await typeTags('two again');
  ok(read('kept/02_same_shape.txt') === 'two', 'the folder can be given another name', ls('kept'));
  await set('bakDir', 'originals'); await page.locator('#list .row').nth(3).click(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel.startsWith('04_')); await settle();
  fs.writeFileSync(D + '04_wide.txt', 'four'); await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await page.evaluate(() => Datasetup.setWorkspace('tags')); await page.locator('#list .row').nth(3).click(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel.startsWith('04_')); await settle(); await typeTags('four again');
  ok(read('originals-backups/04_wide.txt') === 'four' && !has('originals/04_wide.txt'), 'but never the folder of crop originals', [ls('originals'), ls('originals-backups')]);
  await set('bakDir', '../up'); ok(await page.evaluate(() => Datasetup.bakSub()) === 'backups', 'and a name that is not a plain folder name is not used');

  // ---------------- beside each file, as before
  const open3 = async (n, stem) => { await page.waitForTimeout(700); await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await page.evaluate(() => Datasetup.setWorkspace('tags')); await page.locator('#list .row').nth(n - 1).click(); await page.waitForFunction(s => Datasetup.doc && Datasetup.doc.entry.rel.startsWith(s), stem); await settle(); };
  await set('bakWhere', 'beside'); fs.writeFileSync(D + '03_bigger.txt', 'three'); await open3(3, '03_'); await typeTags('three again');
  ok(read('03_bigger.txt.bak') === 'three' && read('backups/03_bigger.txt') === 'old three', 'with “beside each file” chosen, the copy is name.bak next to the file', ls('.').filter(n => /^03/.test(n)));
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('bakDir')); await settle();
  ok(await page.evaluate(() => document.querySelector('[data-k=bakDir]').closest('label').offsetParent === null && document.getElementById('bBakGather').offsetParent === null), 'and the folder’s name and the button are put away');
  await page.keyboard.press('Escape'); await set('backup', false); await open3(4, '04_'); await typeTags('four once more');
  ok(read('04_wide.txt') === 'four once more' && !has('04_wide.txt.bak') && read('originals-backups/04_wide.txt') === 'four', 'with backups off, no copy is made anywhere');

  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  await browser.close(); process.exit(fails ? 1 : 0);
})();
