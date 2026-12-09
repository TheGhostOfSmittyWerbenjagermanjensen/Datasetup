// SPDX-License-Identifier: MIT
// The ending of mask file names: changing it in Settings, renaming a folder's masks to it, leaving them, what is
// refused, and that reading, saving, deleting and cropping all follow it. Through the server.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data/', has = (n) => fs.existsSync(D + n), ls = () => fs.readdirSync(D).filter(n => fs.statSync(D + n).isFile()).sort();
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const st = () => page.evaluate(() => ({ n: Datasetup.state.entries.length, masks: Datasetup.state.entries.filter(e => e.hasMask).map(e => e.maskName).join(), names: Datasetup.state.entries.map(e => e.rel).join() }));
  const dlg = async (label) => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); if (label) { await page.locator('#dlgBtns button', { hasText: label }).first().click(); await page.waitForFunction(() => document.getElementById('dlg').hidden); } return t; };
  const idle = async () => { await page.waitForFunction(() => document.getElementById('busy').style.display === 'none' && Datasetup.doc && Datasetup.doc.bmp); await page.waitForTimeout(150); };
  const typeEnding = async (v) => { await page.click('#bSettings'); await page.fill('[data-k="maskSuffix"]', v); await page.locator('[data-k="maskSuffix"]').blur(); };
  const toast = () => page.evaluate(() => document.getElementById('toast').textContent);
  let r;

  const first = await st(), before = ls();
  ok(await page.evaluate(() => Datasetup.S.maskSuffix) === '-masklabel' && first.n === 10 && first.masks.split(',').length === 9, 'masks end in “-masklabel” unless changed; nine of the ten images have one', first.masks);

  // ---------------- a new ending, with the folder's masks renamed to it
  await typeEnding('_mask'); r = await dlg();
  ok(/9 masks in this folder have the ending “-masklabel”/.test(r) && /a_gray8-masklabel\.png → a_gray8_mask\.png/.test(r) && /listed as images/.test(r), 'changing the ending with a folder open offers to rename its masks, with an example, and says what leaving them means', r.slice(0, 70));
  await page.locator('#dlgBtns button', { hasText: 'Rename 9 masks' }).click(); await idle(); await page.keyboard.press('Escape');
  r = await st();
  ok(r.n === 10 && r.names === first.names && r.masks === first.masks.replace(/-masklabel/g, '_mask') && has('a_gray8_mask.png') && has('h_webp_mask.webp') && !ls().some(n => n.includes('-masklabel')), 'renamed, every image has its mask under the new ending, whatever kind of file the mask is', r.masks);
  ok(has('sub/k_sub-masklabel.png'), 'a folder that is not listed is left alone');
  r = await page.evaluate(async () => { const i = Datasetup.state.entries.findIndex(e => e.rel === 'c_rgb.png'); await Datasetup.gotoIndex(i); const d = Datasetup.doc; let s = 0; for (const v of d.mask) s += v; return s; });
  ok(r > 0, 'a renamed mask is read as that image’s mask', r);
  await page.evaluate(async () => { await Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.rel === 'i_nomask.jpg')); }); await idle();
  await page.click('#bFillAll'); await page.keyboard.press('Control+s'); await page.waitForFunction(() => Datasetup.doc.entry.hasMask); await page.waitForTimeout(300);
  ok(has('i_nomask_mask.png') && !has('i_nomask-masklabel.png'), 'a new mask is saved under the new ending');
  await page.click('#bDelete'); await dlg('Delete'); await page.waitForFunction(() => !Datasetup.doc.entry.hasMask); await page.waitForTimeout(300);
  ok(!has('i_nomask_mask.png'), 'and deleting a mask file finds it under that ending', ls().filter(n => n.startsWith('i_')));
  await page.waitForTimeout(700); await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  r = await st(); ok(r.n === 10 && r.masks.split(',').length === 9 && await page.evaluate(() => Datasetup.S.maskSuffix) === '_mask', 'the ending is remembered, and the folder opens with the same pairs', r.masks);

  // ---------------- cropping follows it
  await page.evaluate(async () => { await Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.rel === 'c_rgb.png')); }); await idle();
  const size = await page.evaluate(() => [Datasetup.doc.iw, Datasetup.doc.ih]);
  await page.click('#bCrop'); await page.fill('#cropW', String(Math.floor(size[0] / 2))); await page.locator('#cropW').blur(); await page.click('#bCropGo'); await dlg('Crop'); await idle(); await page.waitForFunction(() => Datasetup.doc.entry.rel === 'c_rgb-crop.png');
  ok(has('c_rgb-crop_mask.png') && has('originals/c_rgb_mask.png') && !has('c_rgb_mask.png') && await page.evaluate(() => Datasetup.doc.entry.hasMask), 'a crop’s mask gets the ending too, and the original’s mask goes to the originals with it');
  await page.click('#bCrop'); await page.click('#bCropRestore'); await dlg('Restore original'); await idle(); await page.waitForFunction(() => Datasetup.doc.entry.rel === 'c_rgb.png');
  ok(has('c_rgb_mask.png') && !has('c_rgb-crop_mask.png'), 'and comes back with it on Restore');

  // ---------------- what is refused
  await typeEnding('a/b'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => Datasetup.S.maskSuffix) === '_mask' && /cannot be part of a file name/.test(await toast()) && await page.inputValue('[data-k="maskSuffix"]') === '_mask', 'an ending that cannot be part of a file name is refused', await toast());
  await page.keyboard.press('Escape');
  await page.click('#bFillAll'); await typeEnding('-m'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => Datasetup.S.maskSuffix) === '_mask' && /unsaved changes first/.test(await toast()), 'with unsaved changes the ending cannot be changed', await toast());
  await page.keyboard.press('Escape'); await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  await typeEnding('-m'); await dlg('Cancel'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => Datasetup.S.maskSuffix) === '_mask' && await page.inputValue('[data-k="maskSuffix"]') === '_mask' && (await st()).masks.includes('_mask'), 'Cancel leaves the ending and the files as they were');
  await page.keyboard.press('Escape');

  // ---------------- leaving the masks as they are; a rename that cannot be finished
  fs.mkdirSync(D + 'j_halfsize-masklabel.png');             // in the way of the last rename back to "-masklabel"
  const mid = ls();
  await typeEnding('-masklabel'); await dlg('Rename 9 masks'); r = await dlg();
  ok(/could not be renamed/.test(r) && /taken back/.test(r) && /“_mask” again/.test(r), 'if a rename fails half way, those already made are taken back and you are told', r.slice(0, 80));
  await page.locator('#dlgBtns button').first().click(); await idle(); await page.keyboard.press('Escape');
  ok(ls().join() === mid.join() && await page.evaluate(() => Datasetup.S.maskSuffix) === '_mask' && (await st()).masks.split(',').length === 9, 'the folder and the ending are as they were');
  fs.rmdirSync(D + 'j_halfsize-masklabel.png');
  await typeEnding('-m'); await dlg('Leave them'); await idle(); await page.keyboard.press('Escape');
  r = await st();
  ok(r.n === 19 && r.masks === '' && r.names.includes('a_gray8_mask.png') && ls().join() === mid.join(), '“Leave them” renames nothing: the old masks are then images like any other', [r.n, r.masks]);
  await typeEnding('_mask'); await idle(); await page.keyboard.press('Escape');
  r = await st(); ok(r.n === 10 && r.masks.split(',').length === 9, 'going back to the old ending pairs them again, with nothing to rename', [r.n, r.masks]);
  await typeEnding('-masklabel'); await dlg('Rename 9 masks'); await idle(); await page.keyboard.press('Escape');
  ok(ls().join() === before.join() && (await st()).masks === first.masks, 'renaming back to “-masklabel” gives the folder it started as');
  r = await page.evaluate(() => { document.getElementById('bSettings').click(); const el = document.querySelector('[data-k="maskSuffix"]'); return !!(el.title || el.closest('.c').title); });
  ok(r, 'the setting has a description');

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
