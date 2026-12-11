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
  const typeEnding = async (v) => { await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('maskSuffix')); await page.fill('[data-k="maskSuffix"]', v); await page.locator('[data-k="maskSuffix"]').blur(); };
  const toast = () => page.evaluate(() => document.getElementById('toast').textContent);
  let r;

  const first = await st(), before = ls();
  ok(await page.evaluate(() => Datasetup.S.maskSuffix) === '-masklabel' && first.n === 10 && first.masks.split(',').length === 9, 'masks end in “-masklabel” unless changed; nine of the ten images have one', first.masks);

  // ---------------- a new ending, with the folder's masks renamed to it
  await typeEnding('_mask'); r = await dlg();
  ok(/10 masks in this folder are kept the earlier way/.test(r) && /a_gray8-masklabel\.png → a_gray8_mask\.png/.test(r) && /listed as images/.test(r) && /1 of them is in sub-folders, which are not listed now but are moved as well/.test(r), 'changing the ending with a folder open offers to rename its masks, with an example, and says what leaving them means', r.slice(0, 70));
  await page.locator('#dlgBtns button', { hasText: 'Move 10 masks' }).click(); await idle(); await page.keyboard.press('Escape');
  r = await st();
  ok(r.n === 10 && r.names === first.names && r.masks === first.masks.replace(/-masklabel/g, '_mask') && has('a_gray8_mask.png') && has('h_webp_mask.webp') && !ls().some(n => n.includes('-masklabel')), 'renamed, every image has its mask under the new ending, whatever kind of file the mask is', r.masks);
  ok(has('sub/k_sub_mask.png') && !has('sub/k_sub-masklabel.png'), 'the mask in a sub-folder is renamed with them, though sub-folders are not listed: the question said so');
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
  await typeEnding('-masklabel'); await dlg('Move 10 masks'); r = await dlg();
  ok(/could not be moved/.test(r) && /taken back/.test(r) && /kept as before/.test(r), 'if a rename fails half way, those already made are taken back and you are told', r.slice(0, 80));
  await page.locator('#dlgBtns button').first().click(); await idle(); await page.keyboard.press('Escape');
  ok(ls().join() === mid.join() && await page.evaluate(() => Datasetup.S.maskSuffix) === '_mask' && (await st()).masks.split(',').length === 9, 'the folder and the ending are as they were');
  fs.rmdirSync(D + 'j_halfsize-masklabel.png');
  await typeEnding('-m'); await dlg('Leave them'); await idle(); await page.keyboard.press('Escape');
  r = await st();
  ok(r.n === 19 && r.masks === '' && r.names.includes('a_gray8_mask.png') && ls().join() === mid.join(), '“Leave them” renames nothing: the old masks are then images like any other', [r.n, r.masks]);
  await typeEnding('_mask'); await idle(); await page.keyboard.press('Escape');
  r = await st(); ok(r.n === 10 && r.masks.split(',').length === 9, 'going back to the old ending pairs them again, with nothing to rename', [r.n, r.masks]);
  await typeEnding('-masklabel'); await dlg('Move 10 masks'); await idle(); await page.keyboard.press('Escape');
  ok(ls().join() === before.join() && (await st()).masks === first.masks, 'renaming back to “-masklabel” gives the folder it started as');

  // ---------------- masks in a folder of their own, under the image's name
  const pick = async (v) => { await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('maskWhere')); await page.selectOption('[data-k="maskWhere"]', v); };
  const lsIn = (d) => fs.existsSync(D + d) ? fs.readdirSync(D + d).filter(n => fs.statSync(D + d + '/' + n).isFile()).sort().join() : '';
  await pick('folder'); r = await dlg();
  ok(/a_gray8-masklabel\.png → masks\/a_gray8\.png/.test(r), 'choosing a folder for the masks offers to move them there, under the images’ own names', r.slice(60, 160));
  await page.locator('#dlgBtns button', { hasText: 'Move 10 masks' }).click(); await idle();
  r = await page.evaluate(() => [...document.querySelectorAll('[data-k="maskSuffix"], [data-k="maskDir"]')].map(el => el.closest('label').style.display).join('|')); await page.keyboard.press('Escape');
  ok(r === 'none|', 'Settings then asks for the folder’s name in place of the ending', r);
  r = await st();
  ok(r.n === 10 && r.names === first.names && r.masks === 'a_gray8.png,b_gray16.png,c_rgb.png,d_rgba.png,e_la.png,f_1bit.png,g_palette.png,h_webp.webp,j_halfsize.png' && lsIn('masks') === r.masks && !ls().some(n => n.includes('masklabel')), 'the masks are in “masks”, each named as its image, and still paired', lsIn('masks'));
  r = await page.evaluate(async () => { await Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.rel === 'c_rgb.png')); const d = Datasetup.doc; let s = 0; for (const v of d.mask) s += v; return s; });
  ok(r > 0, 'a mask in the folder is read as its image’s mask', r);
  await page.evaluate(async () => { await Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.rel === 'i_nomask.jpg')); }); await idle();
  await page.click('#bFillAll'); await page.keyboard.press('Control+s'); await page.waitForFunction(() => Datasetup.doc.entry.hasMask); await page.waitForTimeout(300);
  ok(has('masks/i_nomask.png') && !has('i_nomask-masklabel.png') && !has('i_nomask.png'), 'a new mask is written into the folder, as a PNG under the image’s name');
  await page.click('#bDelete'); await dlg('Delete'); await page.waitForFunction(() => !Datasetup.doc.entry.hasMask); await page.waitForTimeout(300);
  ok(!has('masks/i_nomask.png') && has('backups/masks/i_nomask.png') && !has('backups/i_nomask.png'), 'deleting a mask takes it out of the folder; its backup goes to the same folder inside the backups, apart from any backup of the image', lsIn('backups/masks'));
  await page.evaluate(async () => { await Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.rel === 'c_rgb.png')); }); await idle();
  await page.click('#bCrop'); await page.fill('#cropW', String(Math.floor(size[0] / 2))); await page.locator('#cropW').blur(); await page.click('#bCropGo'); await dlg('Crop'); await idle(); await page.waitForFunction(() => Datasetup.doc.entry.rel === 'c_rgb-crop.png');
  ok(has('masks/c_rgb-crop.png') && has('originals/masks/c_rgb.png') && has('originals/c_rgb.png') && !has('masks/c_rgb.png') && await page.evaluate(() => Datasetup.doc.entry.hasMask && Datasetup.doc.w) === Math.floor(size[0] / 2), 'cropping writes the crop’s mask into the folder and moves the original’s to the same folder inside the originals', lsIn('originals/masks'));
  await page.click('#bCrop'); await page.click('#bCropRestore'); await dlg('Restore original'); await idle(); await page.waitForFunction(() => Datasetup.doc.entry.rel === 'c_rgb.png');
  ok(has('masks/c_rgb.png') && !has('masks/c_rgb-crop.png') && has('originals/masks/c_rgb-crop.png') && await page.evaluate(() => Datasetup.doc.entry.hasMask), 'Restore brings the original’s mask back and puts the crop’s away');
  fs.copyFileSync(D + 'c_rgb.png', D + 'c_rgb_twin.png'); fs.copyFileSync(D + 'masks/c_rgb.png', D + 'masks/c_rgb_twin.png');
  await page.click('#bWsTags'); await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.state.entries.length === 11);
  await page.evaluate(() => { if (!Datasetup.filt.has('dupes')) document.querySelector('#fChips [data-f="dupes"]').click(); }); await page.waitForFunction(() => Datasetup.dup.sets.length === 1 && !Datasetup.dup.busy);
  await page.click('#list .dgrp'); await page.waitForFunction(() => document.querySelectorAll('#selGrid .tile').length === 2);
  const goes = await page.evaluate(() => Datasetup.dup.sets[0].members.find(e => e !== Datasetup.dup.sets[0].best).stem);
  await page.click('#bDupAway'); await dlg('Put it away'); await idle(); await page.waitForFunction(() => Datasetup.state.entries.length === 10);
  ok(has('duplicates/' + goes + '.png') && has('duplicates/masks/' + goes + '.png') && !has('masks/' + goes + '.png'), 'putting a duplicate away takes its mask along, into the same folder inside the duplicates', lsIn('duplicates/masks'));
  if (goes === 'c_rgb') { fs.renameSync(D + 'c_rgb_twin.png', D + 'c_rgb.png'); fs.renameSync(D + 'masks/c_rgb_twin.png', D + 'masks/c_rgb.png'); }
  for (const d of ['duplicates/masks', 'duplicates', 'originals/masks', 'originals', 'backups/masks', 'backups']) fs.rmSync(D + d, { recursive: true, force: true });
  await page.evaluate(() => Datasetup.setFilters([])); await page.click('#bWsMasks'); await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.state.entries.length === 10 && Datasetup.doc && Datasetup.doc.bmp);
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('maskDir')); await page.fill('[data-k="maskDir"]', 'originals'); await page.locator('[data-k="maskDir"]').blur(); await page.waitForTimeout(200);
  ok(await page.evaluate(() => Datasetup.S.maskDir) === 'masks' && /already holds something else/.test(await toast()), 'the folder of masks cannot be one that holds originals, backups or duplicates', await toast());
  await page.fill('[data-k="maskDir"]', 'conditioning'); await page.locator('[data-k="maskDir"]').blur(); await dlg('Move 10 masks'); await idle(); await page.keyboard.press('Escape');
  ok(lsIn('conditioning').split(',').length === 9 && lsIn('masks') === '' && (await st()).masks.split(',').length === 9, 'renaming the folder moves the masks to the new one');
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('subfolders')); await page.click('[data-k="subfolders"]'); await page.keyboard.press('Escape'); await page.waitForFunction(() => Datasetup.state.entries.length === 11 && document.getElementById('busy').style.display === 'none');
  r = await st(); ok(!r.names.includes('conditioning/') && r.names.includes('sub/k_sub.png') && r.masks.split(',').length === 10 && has('sub/conditioning/k_sub.png'), 'switching on “Include sub-folders” lists them at once; each folder of images has its own folder of masks, which is not listed as images', r.names.slice(-60));
  await page.click('#bFillAll'); await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('subfolders')); await page.click('[data-k="subfolders"]'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => Datasetup.S.subfolders && document.querySelector('[data-k="subfolders"]').checked && Datasetup.state.entries.length === 11) && /unsaved changes first/.test(await toast()), 'with unsaved changes the switch stays as it was', await toast());
  await page.keyboard.press('Escape'); await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('subfolders')); await page.click('[data-k="subfolders"]'); await page.keyboard.press('Escape'); await page.waitForFunction(() => Datasetup.state.entries.length === 10 && document.getElementById('busy').style.display === 'none');

  // ---------------- a folder whose name begins with a dot, which ai-toolkit does not read as images
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('maskDir')); await page.fill('[data-k="maskDir"]', '.masks'); await page.locator('[data-k="maskDir"]').blur(); await dlg('Move 10 masks'); await idle(); await page.keyboard.press('Escape');
  ok(lsIn('.masks').split(',').length === 9 && lsIn('conditioning') === '' && (await st()).masks.split(',').length === 9 && await page.evaluate(() => Datasetup.S.maskDir) === '.masks', 'the folder of masks may be named with a dot in front');

  // ---------------- a folder beside the open one, through the server
  const OUT = 'data_masks/', hasOut = (n) => fs.existsSync(OUT + n), lsOut = (d = '') => fs.existsSync(OUT + d) ? fs.readdirSync(OUT + d).filter(n => fs.statSync(OUT + d + '/' + n).isFile()).sort().join() : '';
  fs.rmSync(OUT, { recursive: true, force: true });
  await pick('outside'); r = await dlg();
  ok(/\.masks\/a_gray8\.png → data_masks\/a_gray8\.png/.test(r), 'choosing a folder beside the image folder offers to move the masks there; it is named as the open folder with “_masks” added', r.slice(60, 170));
  await page.locator('#dlgBtns button', { hasText: 'Move 10 masks' }).click(); await idle();
  r = await page.evaluate(() => ['maskSuffix', 'maskDir', 'maskOut'].map(k => document.querySelector(`[data-k="${k}"]`).closest('label').style.display).join('|')); await page.keyboard.press('Escape');
  ok(r === 'none|none|' && lsOut().split(',').length === 9 && lsIn('.masks') === '' && (await st()).masks === 'a_gray8.png,b_gray16.png,c_rgb.png,d_rgba.png,e_la.png,f_1bit.png,g_palette.png,h_webp.webp,j_halfsize.png', 'the masks are in that folder under the images’ names, still paired, and Settings asks for what the name adds', lsOut());
  r = await page.evaluate(async () => { await Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.rel === 'd_rgba.png')); const d = Datasetup.doc; let s = 0; for (const v of d.mask) s += v; return s; });
  ok(r > 0, 'a mask there is read as its image’s mask', r);
  await page.evaluate(async () => { await Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.rel === 'i_nomask.jpg')); }); await idle();
  await page.click('#bFillAll'); await page.keyboard.press('Control+s'); await page.waitForFunction(() => Datasetup.doc.entry.hasMask); await page.waitForTimeout(300);
  ok(hasOut('i_nomask.png') && !has('i_nomask.png') && !has('.masks/i_nomask.png'), 'a new mask is written there and nothing is added to the image folder');
  await page.click('#bDelete'); await dlg('Delete'); await page.waitForFunction(() => !Datasetup.doc.entry.hasMask); await page.waitForTimeout(300);
  ok(!hasOut('i_nomask.png') && hasOut('backups/i_nomask.png') && !has('backups/i_nomask.png'), 'a deleted mask’s backup stays on that side too, in a folder of backups there', lsOut('backups'));
  await page.evaluate(async () => { await Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.rel === 'c_rgb.png')); }); await idle();
  await page.click('#bCrop'); await page.fill('#cropW', String(Math.floor(size[0] / 2))); await page.locator('#cropW').blur(); await page.click('#bCropGo'); await dlg('Crop'); await idle(); await page.waitForFunction(() => Datasetup.doc.entry.rel === 'c_rgb-crop.png');
  ok(hasOut('c_rgb-crop.png') && hasOut('originals/c_rgb.png') && has('originals/c_rgb.png') && !hasOut('c_rgb.png') && await page.evaluate(() => Datasetup.doc.entry.hasMask), 'cropping keeps the two sides in step: the original’s mask goes to “originals” on the masks’ side', lsOut('originals'));
  await page.click('#bCrop'); await page.click('#bCropRestore'); await dlg('Restore original'); await idle(); await page.waitForFunction(() => Datasetup.doc.entry.rel === 'c_rgb.png');
  ok(hasOut('c_rgb.png') && !hasOut('c_rgb-crop.png') && hasOut('originals/c_rgb-crop.png') && await page.evaluate(() => Datasetup.doc.entry.hasMask), 'and Restore brings it back');
  await page.evaluate(() => Datasetup.setSetting('subfolders', true)); await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.state.entries.some(e => e.rel === 'sub/k_sub.png'));
  await page.evaluate(async () => { await Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.rel === 'sub/k_sub.png')); }); await idle();
  await page.click('#bFillAll'); await page.keyboard.press('Control+s'); await page.waitForFunction(() => Datasetup.doc.entry.hasMask); await page.waitForTimeout(300);
  ok(hasOut('sub/k_sub.png'), 'an image in a sub-folder has its mask in the same sub-folder on the masks’ side', lsOut('sub'));
  r = await page.evaluate(async () => { const get = async (rel) => (await fetch('/api/file?rel=' + encodeURIComponent(rel), { headers: { 'X-MS-Token': window.MS_SERVER.token } })).status; return [await get('@_masks/../../etc/hostname'), await get('@../../etc/hostname'), await get('@_masks/a_gray8.png')]; });
  ok(r[0] !== 200 && r[1] !== 200 && r[2] === 200, 'the server gives nothing from outside the two folders', r);
  fs.rmSync(OUT + 'sub', { recursive: true, force: true });
  await page.evaluate(() => Datasetup.setSetting('subfolders', false)); await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.state.entries.length === 10 && Datasetup.doc && Datasetup.doc.bmp);
  for (const d of ['originals', 'backups']) fs.rmSync(D + d, { recursive: true, force: true });
  await pick('beside'); r = await dlg();
  ok(/data_masks\/a_gray8\.png → a_gray8-masklabel\.png/.test(r) && !/listed as images/.test(r), 'going back to masks beside the images offers the move the other way', r.slice(60, 170));
  await page.locator('#dlgBtns button', { hasText: /Move \d+ masks/ }).click(); await idle(); await page.keyboard.press('Escape');
  ok(ls().join() === before.join() && (await st()).masks === first.masks && lsOut() === '', 'and gives the folder it started as');
  fs.rmSync(OUT, { recursive: true, force: true }); for (const d of ['.masks', 'masks', 'conditioning']) fs.rmSync(D + d, { recursive: true, force: true });
  r = await page.evaluate(() => { document.getElementById('bSettings').click(); return [...document.querySelectorAll('[data-k="maskSuffix"], [data-k="maskWhere"], [data-k="maskDir"], [data-k="maskOut"]')].every(el => !!(el.title || el.closest('.c').title)); });
  ok(r, 'the settings have descriptions');

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
