// SPDX-License-Identifier: MIT
// Cropping: exact numbers, shapes, several images with one rectangle, originals kept in a folder, restoring.
const { chromium } = require('playwright');
const fs = require('fs');
const { execFileSync } = require('child_process');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/', has = (n) => fs.existsSync(D + n), read = (n) => has(n) ? fs.readFileSync(D + n, 'utf8') : null;
// Pillow's word on a file: its size, and whether it equals a region of another file exactly.
const py = (code) => execFileSync('python3', ['-I', '-c', 'from PIL import Image\nimport numpy as np\n' + code], { encoding: 'utf8' }).trim();
const size = (n) => py(`print(Image.open(${JSON.stringify(D + n)}).size)`);
const same = (crop, orig, x, y, w, h, mode) => py(`a=np.asarray(Image.open(${JSON.stringify(D + crop)}).convert('${mode}'));b=np.asarray(Image.open(${JSON.stringify(D + orig)}).convert('${mode}'))[${y}:${y + h},${x}:${x + w}];print(a.shape==b.shape and int(np.abs(a.astype(int)-b.astype(int)).max()))`);
(async () => {
  fs.writeFileSync(D + '01_jagged.txt', 'mychar, red dress'); fs.writeFileSync(D + '01_jagged.caption', 'A caption.');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const names = () => page.evaluate(() => Datasetup.state.entries.map(e => e.rel).join());
  const cr = () => page.evaluate(() => Datasetup.crop && [Datasetup.crop.x, Datasetup.crop.y, Datasetup.crop.w, Datasetup.crop.h].join());
  const scr = (x, y) => page.evaluate(([x, y]) => { const r = document.getElementById('view').getBoundingClientRect(), v = Datasetup.view, d = Datasetup.doc, k = d.w / d.iw * v.scale; return [r.left + v.ox + x * k, r.top + v.oy + y * k]; }, [x, y]);
  const dlg = async (press = true) => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); if (press) { await page.click('#dlgBtns .primary'); await page.waitForFunction(() => document.getElementById('dlg').hidden); } return t; };
  const shown = (n) => page.waitForFunction(n => Datasetup.doc && Datasetup.doc.entry.rel === n && Datasetup.doc.bmp, n);
  const field = async (id, v) => { await page.fill('#' + id, String(v)); await page.locator('#' + id).blur(); };
  let r;

  // ---------------- the image area: no blank frame while a panel is dragged, and a divider's double-click
  r = await page.evaluate(() => new Promise(done => { const cv = document.getElementById('view'); new ResizeObserver((_, ob) => { if (!window.__first) { window.__first = 1; return; } ob.disconnect(); const g = cv.getContext('2d'), d = g.getImageData(cv.width / 2, cv.height / 2, 1, 1).data; done([d[0], d[1], d[2]]); }).observe(document.getElementById('stage')); setTimeout(() => Datasetup.setSetting('filesW', 320), 50); }));
  ok(r[0] + r[1] + r[2] > 120, 'when the image area changes size the image is redrawn at once, with no blank frame in between', r);
  await page.dblclick('#fgripW'); ok(await page.evaluate(() => Datasetup.S.filesW) === 230, 'double-clicking a divider puts the column back to its usual width');

  // ---------------- the rectangle: numbers, shapes, dragging, nudging
  const top = () => page.evaluate(() => { const v = Datasetup.view, d = Datasetup.doc; return [Math.round(v.oy), Math.round(v.oy + d.h * v.scale), document.getElementById('cropBar').hidden ? 0 : document.getElementById('cropBar').offsetHeight, document.getElementById('stage').clientHeight]; });
  const t0 = await top();
  await page.click('#bCrop'); const t1 = await top();
  ok(t0[2] === 0 && t1[2] >= 38 && t1[0] >= t1[2] && t1[1] <= t1[3] && t0[0] < t1[2] + 30, 'a fitted image is fitted again under the crop bar when it opens, so the bar does not cover it', [t0, t1]);
  await page.keyboard.press('Escape'); r = await top(); ok(r[0] === t0[0] && r[1] === t0[1], 'and back when it closes', r);
  await page.click('#bCrop');
  ok(await cr() === '0,0,600,600' && await page.evaluate(() => !document.getElementById('cropBar').hidden && document.getElementById('cropW').value === '600'), 'Crop opens a bar of exact numbers, starting at the whole image', await cr());
  await field('cropX', 100); await field('cropY', 50); await field('cropW', 200); await field('cropH', 300);
  ok(await cr() === '100,50,200,300', 'typing X, Y, W and H sets the rectangle to the pixel', await cr());
  await field('cropW', 9999); ok(await cr() === '100,50,500,300', 'a size too large is brought back inside the image', await cr());
  await page.selectOption('#cropAspect', '1:1'); ok(await cr() === '100,50,500,500', 'choosing a shape applies it', await cr());
  await field('cropH', 200); ok(await cr() === '100,50,200,200', 'and it is kept when a number is typed', await cr());
  await page.selectOption('#cropAspect', 'custom'); await page.fill('#cropRW', '3'); await page.fill('#cropRH', '2'); await field('cropW', 300);
  ok(await cr() === '100,50,300,200', 'any other shape can be given as two numbers', await cr());
  await page.selectOption('#cropAspect', 'free');
  let a = await scr(400, 250), b = await scr(450, 330); await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move(b[0], b[1], { steps: 5 }); await page.mouse.up();
  r = (await cr()).split(',').map(Number); ok(r[0] === 100 && r[1] === 50 && Math.abs(r[2] - 350) <= 1 && Math.abs(r[3] - 280) <= 1, 'dragging a corner resizes it', r);
  a = await scr(200, 150); b = await scr(230, 190); await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move(b[0], b[1], { steps: 5 }); await page.mouse.up();
  const moved = (await cr()).split(',').map(Number); ok(Math.abs(moved[0] - 130) <= 1 && Math.abs(moved[1] - 90) <= 1 && moved[2] === r[2] && moved[3] === r[3], 'dragging inside moves it', moved);
  await field('cropX', 100); await field('cropY', 50); await field('cropW', 200); await field('cropH', 300);
  await page.locator('#stage').click({ position: { x: 5, y: 300 } }); await field('cropX', 100); await field('cropY', 50); await field('cropW', 200); await field('cropH', 300); await page.locator('#bCropCancel').focus();
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Shift+ArrowDown'); ok(await cr() === '101,60,200,300', 'the arrow keys nudge it by 1 pixel, or by 10 with Shift', await cr());
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Shift+ArrowUp');

  // ---------------- cropping one image
  await page.click('#bCropGo'); r = await dlg(false);
  ok(/01_jagged\.png: 600 × 600 → 200 × 300/.test(r) && /originals/.test(r), 'before anything is done, the sizes and the folder for the original are shown', r.slice(0, 80));
  await page.click('#dlgBtns .primary'); await shown('01_jagged-crop.png'); await idle();
  ok(size('01_jagged-crop.png') === '(200, 300)' && same('01_jagged-crop.png', 'originals/01_jagged.png', 100, 50, 200, 300, 'RGB') === '0', 'the crop is name-crop.png, with exactly the pixels of that rectangle');
  ok(size('01_jagged-crop-masklabel.png') === '(200, 300)' && same('01_jagged-crop-masklabel.png', 'originals/01_jagged-masklabel.png', 100, 50, 200, 300, 'L') === '0', 'its mask is cropped with it, exactly');
  ok(read('01_jagged-crop.txt') === 'mychar, red dress' && read('01_jagged-crop.caption') === 'A caption.', 'its tags and caption come with it');
  ok(!has('01_jagged.png') && !has('01_jagged-masklabel.png') && !has('01_jagged.txt') && has('originals/01_jagged.png') && has('originals/01_jagged-masklabel.png') && read('originals/01_jagged.txt') === 'mychar, red dress' && has('originals/01_jagged.caption'), 'the original and all its files are moved, unchanged, into “originals”');
  ok((await names()) === '01_jagged-crop.png,02_same_shape.png,03_bigger.jpg,04_wide.jpg' && await page.evaluate(() => Datasetup.crop === null && Datasetup.doc.iw === 200 && Datasetup.doc.entry.hasMask), 'the list now shows the crop, which is on screen with its mask', await names());
  await page.evaluate(() => Datasetup.setSetting('subfolders', true)); await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  ok(!(await names()).includes('originals'), 'the originals are not listed, even with sub-folders included', await names());
  await page.evaluate(() => Datasetup.setSetting('subfolders', false)); await page.evaluate(() => Datasetup.openServerFolder('', true)); await shown('01_jagged-crop.png');

  // ---------------- file size
  py(`g=np.fromfunction(lambda y,x,c:(x*0.2+y*0.1+c*40)%256,(700,900,3)).astype(np.uint8);Image.fromarray(g).save('${D}grad_a.png');Image.fromarray(g).save('${D}grad_b.png')`);
  await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  for (const [n, level] of [['grad_a', 1], ['grad_b', 9]]) { await page.evaluate(l => Datasetup.setSetting('pngLevel', l), level); await page.evaluate(n => Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.stem === n)), n); await shown(n + '.png'); await page.click('#bCrop'); await field('cropW', 890); await page.click('#bCropGo'); await dlg(); await shown(n + '-crop.png'); await idle(); }
  const sz = (n) => fs.statSync(D + n).size, orig = sz('originals/grad_a.png');
  ok(same('grad_a-crop.png', 'originals/grad_a.png', 0, 0, 890, 700, 'RGB') === '0' && same('grad_b-crop.png', 'originals/grad_b.png', 0, 0, 890, 700, 'RGB') === '0', 'the picture is identical at every compression level');
  ok(sz('grad_b-crop.png') < sz('grad_a-crop.png') && sz('grad_b-crop.png') < orig * 1.1, 'level 9 gives a smaller file than level 1, and a crop is no larger than the image it was cut from', [orig, sz('grad_a-crop.png'), sz('grad_b-crop.png')]);
  await page.evaluate(() => Datasetup.setSetting('pngLevel', 6)); await page.evaluate(() => Datasetup.gotoIndex(0)); await shown('01_jagged-crop.png');

  // ---------------- cropping again, and restoring
  await page.click('#bCrop'); await field('cropW', 100); await field('cropH', 100); await page.locator('#bCropCancel').focus(); await page.keyboard.press('Enter'); await dlg(); await idle(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.iw === 100 && Datasetup.doc.bmp);
  ok(size('01_jagged-crop.png') === '(100, 100)' && size('originals/01_jagged-crop.png') === '(200, 300)' && !has('01_jagged-crop-crop.png'), 'cropping a crop keeps its name, and the earlier crop joins the originals');
  fs.writeFileSync(D + '01_jagged-crop.txt', 'mychar, edited since'); fs.writeFileSync(D + '01_jagged-crop.caption.bak', 'older');
  await page.click('#bCrop'); ok(await page.evaluate(() => !document.getElementById('bCropRestore').hidden), 'a crop offers “Restore original”');
  await page.click('#bCropRestore'); await dlg(); await shown('01_jagged.png'); await idle();
  ok(size('01_jagged.png') === '(600, 600)' && has('01_jagged-masklabel.png') && !has('01_jagged-crop.png') && has('originals/01_jagged-crop (2).png'), 'it brings the first original back with its mask, and puts the crop away without deleting it');
  ok(read('01_jagged.txt') === 'mychar, edited since' && read('01_jagged.caption') === 'A caption.', 'the tags and caption stay as they were at that moment', read('01_jagged.txt'));
  r = fs.readdirSync(D).filter(n => n.includes('-crop')); ok(r.join() === 'grad_a-crop.png,grad_b-crop.png' && has('originals/01_jagged-crop.caption.bak'), 'nothing of the crop is left beside the restored image: its .bak files go to the originals too', r);

  // ---------------- several images, different sizes, a JPEG
  await page.click('#bWsTags'); await page.locator('#list .row').nth(1).click(); await shown('02_same_shape.png');
  await page.keyboard.down('Control'); await page.locator('#list .row').nth(2).click(); await page.keyboard.up('Control'); await shown('03_bigger.jpg');
  await page.locator('#list .row').nth(1).click({ modifiers: ['Control'] }).catch(() => {}); await page.keyboard.down('Control'); await page.locator('#list .row').nth(1).click(); await page.keyboard.up('Control'); await shown('02_same_shape.png');
  ok(await page.evaluate(() => Datasetup.picked.size) === 2, 'two images of different sizes are selected');
  await page.click('#bCrop'); await field('cropX', 150); await field('cropY', 0); await field('cropW', 300); await field('cropH', 300);
  ok(/300 × 300 · 2 images/.test(await page.evaluate(() => document.getElementById('cropInfo').textContent)), 'the bar says how many images the rectangle will crop');
  await page.click('#bCropGo'); r = await dlg(false);
  ok(/02_same_shape\.png: 600 × 600 → 300 × 300/.test(r) && /03_bigger\.jpg: 900 × 900 → 450 × 450/.test(r), 'an image of another size is cropped at the same relative place, and its size is shown first', r.slice(20, 120));
  await page.click('#dlgBtns .primary'); await shown('02_same_shape-crop.png'); await idle();
  ok(size('02_same_shape-crop.png') === '(300, 300)' && same('02_same_shape-crop.png', 'originals/02_same_shape.png', 150, 0, 300, 300, 'RGB') === '0' && size('03_bigger-crop.png') === '(450, 450)' && +same('03_bigger-crop.png', 'originals/03_bigger.jpg', 225, 0, 450, 450, 'RGB') <= 2 && has('originals/03_bigger.jpg'), 'both are cropped; the JPEG becomes a PNG of the same picture');

  // ---------------- everything is checked first; a browser that adds privacy noise
  const btns = () => page.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].map(b => b.textContent).join('|'));
  const press = async (label) => { await page.locator('#dlgBtns button', { hasText: label }).first().click(); await page.waitForTimeout(150); };
  const listing = () => fs.readdirSync(D).sort().join() + ' | ' + fs.readdirSync(D + 'originals').sort().join();
  await page.evaluate(() => Datasetup.pretendNoise(true)); await page.keyboard.press('Escape');
  const jpg = await page.evaluate(() => Datasetup.state.entries.findIndex(e => e.rel === '04_wide.jpg'));
  await page.locator('#list .row').nth(jpg).click(); await shown('04_wide.jpg'); await page.click('#bCrop'); await field('cropW', 400); let was = listing(); await page.click('#bCropGo');
  r = await dlg(false);
  ok(/One image cannot be cropped/.test(r) && /04_wide\.jpg: it is not a PNG, and this browser adds privacy noise/.test(r) && /Nothing has been changed/.test(r) && await btns() === 'Crop it anyway|Cancel', 'what stands in the way is listed before anything is touched, with what “anyway” would mean', await btns());
  await press('Cancel'); await idle(); ok(listing() === was && await page.evaluate(() => Datasetup.crop !== null), 'Cancel leaves every file as it was and the rectangle in place, to be adjusted');
  await page.keyboard.press('Escape'); await page.locator('#list .row').nth(0).click(); await shown('01_jagged.png');
  await page.keyboard.down('Control'); await page.locator('#list .row').nth(jpg).click(); await page.keyboard.up('Control'); await shown('04_wide.jpg');
  await page.click('#bCrop'); await field('cropX', 0); await field('cropY', 0); await field('cropW', 400); await field('cropH', 200); await page.click('#bCropGo'); r = await dlg(false);
  ok(await btns() === 'Crop the other 1|Crop all 2 anyway|Cancel', 'with other images selected, they can be cropped without the one in the way', await btns());
  await press('Crop the other 1'); r = await dlg(false); ok(/01_jagged\.png: 600 × 600 → 300 × 300/.test(r) && !/04_wide/.test(r), 'the sizes shown are then of those images only', r.slice(0, 70));
  await press('Crop'); await page.waitForFunction(() => Datasetup.state.entries.some(e => e.rel === '01_jagged-crop.png') && Datasetup.doc && Datasetup.doc.bmp); await idle();
  ok(has('01_jagged-crop.png') && has('04_wide.jpg') && !has('04_wide-crop.png') && same('01_jagged-crop.png', 'originals/01_jagged.png', 0, 0, 300, 300, 'RGB') === '0', 'a PNG is cropped exactly even there, because its rows are cut without redrawing; the JPEG is left alone');
  await page.locator('#list .row').nth(await page.evaluate(() => Datasetup.state.entries.findIndex(e => e.rel === '04_wide.jpg'))).click(); await shown('04_wide.jpg'); await page.click('#bCrop'); await field('cropW', 400); await page.click('#bCropGo'); await dlg(false); await press('Crop it anyway'); await dlg(); await shown('04_wide-crop.png'); await idle();
  ok(size('04_wide-crop.png') === '(400, 400)' && has('originals/04_wide.jpg'), '“anyway” crops it all the same');
  await page.evaluate(() => Datasetup.pretendNoise(false));

  // ---------------- an earlier crop in the way; a failure half way
  fs.copyFileSync(D + 'originals/04_wide.jpg', D + '04_wide.jpg'); await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  await page.locator('#list .row').nth(await page.evaluate(() => Datasetup.state.entries.findIndex(e => e.rel === '04_wide.jpg'))).click(); await shown('04_wide.jpg'); await page.click('#bCrop'); await field('cropW', 300); await page.click('#bCropGo'); r = await dlg(false);
  ok(/04_wide-crop\.png is already there from an earlier crop/.test(r) && /moved into the originals folder as well/.test(r), 'an earlier crop of the same name is reported, not overwritten', r.slice(0, 120));
  await press('Crop it anyway'); await dlg(); await shown('04_wide-crop.png'); await idle();
  ok(size('04_wide-crop.png') === '(300, 400)' && size('originals/04_wide-crop.png') === '(400, 400)', '“anyway” there puts the earlier crop with the originals and makes the new one');
  fs.copyFileSync(D + 'originals/04_wide.jpg', D + 'aa_one.jpg'); fs.copyFileSync(D + 'originals/04_wide.jpg', D + 'ab_two.jpg'); fs.writeFileSync(D + 'aa_one.txt', 'kept'); fs.mkdirSync(D + 'ab_two-crop.png');      // a folder where the second crop must be written: that write will fail
  await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const ia = await page.evaluate(() => Datasetup.state.entries.findIndex(e => e.rel === 'aa_one.jpg'));
  await page.click('#bWsTags'); await page.locator('#list .row').nth(ia).click(); await shown('aa_one.jpg'); await page.keyboard.down('Shift'); await page.locator('#list .row').nth(ia + 1).click(); await page.keyboard.up('Shift'); await shown('ab_two.jpg');
  was = listing(); await page.click('#bCrop'); await field('cropW', 200); await page.click('#bCropGo'); await dlg(); r = await dlg(false);
  ok(/could not be finished/.test(r) && /taken back/.test(r) && /no image was cropped/.test(r), 'if writing fails half way, the steps already taken are taken back and you are told', r.slice(0, 90));
  await press('OK'); await idle();
  ok(listing() === was && read('aa_one.txt') === 'kept' && has('aa_one.jpg') && !has('aa_one-crop.png'), 'the folder is exactly as it was: the first image, already cropped by then, is back too');
  fs.rmdirSync(D + 'ab_two-crop.png'); fs.unlinkSync(D + 'aa_one.jpg'); fs.unlinkSync(D + 'ab_two.jpg'); fs.unlinkSync(D + 'aa_one.txt');
  await page.click('#bWsMasks'); await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  await page.evaluate(() => Datasetup.pretendNoise(false));
  r = await page.evaluate(() => { const missing = []; document.querySelectorAll('button, [data-k], #fText, #fKind').forEach(el => { if (el.closest('#keyList, #dlg') || !el.offsetParent) return; const t = el.title || (el.closest('.c') || {}).title; if (!t) missing.push(el.id || el.dataset.k || el.textContent); }); return missing; });
  await page.click('#bCrop'); const r2 = await page.evaluate(() => [...document.querySelectorAll('#cropBar button')].filter(b => b.offsetParent && !b.title).map(b => b.id));
  ok(r.length === 0 && r2.length === 0, 'every control shown has a description', [r, r2]);

  // ---------------- restoring several at once, all or nothing; what was chosen for an image alone follows its name
  await page.evaluate(() => Datasetup.cropClose());
  fs.copyFileSync(D + 'originals/04_wide.jpg', D + 'ra_one.jpg'); fs.copyFileSync(D + 'originals/04_wide.jpg', D + 'rb_two.jpg'); fs.writeFileSync(D + 'ra_one.txt', 'one'); fs.writeFileSync(D + 'rb_two.caption', 'Two.');
  await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const pickTwo = async (first) => { const i = await page.evaluate(n => Datasetup.state.entries.findIndex(e => e.rel === n), first); await page.click('#bWsTags'); await page.locator('#list .row').nth(i).click(); await shown(first); await page.keyboard.down('Shift'); await page.locator('#list .row').nth(i + 1).click(); await page.keyboard.up('Shift'); await page.waitForTimeout(200); };
  const hereKeys = () => page.evaluate(() => [Object.keys(Datasetup.S.redunHere), Object.keys(Datasetup.S.atSkipHere)].map(l => l.map(k => k.split('|').pop()).join()).join(' / '));
  await page.evaluate(() => { const k = Datasetup.hereKey(Datasetup.state.entries.find(e => e.rel === 'ra_one.jpg')); Datasetup.setSetting('redunHere', { [k]: ['hat|red hat'] }); Datasetup.setSetting('atSkipHere', { [k]: ['smile'] }); });
  await pickTwo('ra_one.jpg'); await page.click('#bCrop'); await field('cropW', 200); await page.click('#bCropGo'); await dlg(); await idle(); await page.waitForFunction(() => Datasetup.state.entries.some(e => e.rel === 'rb_two-crop.png'));
  ok(await hereKeys() === 'ra_one-crop.png / ra_one-crop.png', 'a pair accepted for one image, and a tag never to suggest for it, go with the image when it is cropped', await hereKeys());
  await pickTwo('ra_one-crop.png'); await page.click('#bCrop');
  ok(await page.evaluate(() => document.getElementById('bCropRestore').textContent) === 'Restore 2 originals', 'with several crops selected, the button offers to restore them all');
  fs.mkdirSync(D + 'rb_two.jpg'); was = listing();        // a folder where the second original must return to: that move will fail
  await page.click('#bCropRestore'); r = await dlg(); r = await dlg(false);
  ok(/could not be brought back/.test(r) && /taken back/.test(r), 'if one original cannot be brought back, the steps already taken are taken back and you are told', r.slice(0, 90));
  await press('OK'); await idle();
  ok(listing() === was && has('ra_one-crop.png') && !has('ra_one.jpg') && read('ra_one-crop.txt') === 'one' && await hereKeys() === 'ra_one-crop.png / ra_one-crop.png', 'the folder is exactly as it was, the first crop included');
  fs.rmdirSync(D + 'rb_two.jpg'); await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  await pickTwo('ra_one-crop.png'); await page.click('#bCrop'); await page.click('#bCropRestore'); r = await dlg(); await idle(); await page.waitForFunction(() => Datasetup.state.entries.some(e => e.rel === 'rb_two.jpg'));
  ok(/originals of these 2 crops/.test(r) && has('ra_one.jpg') && has('rb_two.jpg') && read('ra_one.txt') === 'one' && read('rb_two.caption') === 'Two.' && has('originals/ra_one-crop.png') && has('originals/rb_two-crop.png'), 'both originals come back in one go, each with its tags or caption, and the crops are put away', r.slice(0, 60));
  r = fs.readdirSync(D).filter(n => /^r[ab]_.*-crop/.test(n)); ok(r.length === 0, 'nothing of either crop is left beside the restored images', r);
  ok(await hereKeys() === 'ra_one.jpg / ra_one.jpg', 'and what was chosen for the image alone returns to the original’s name', await hereKeys());
  for (const n of ['ra_one.jpg', 'rb_two.jpg', 'ra_one.txt', 'rb_two.caption']) fs.unlinkSync(D + n);
  await page.evaluate(() => { Datasetup.setSetting('redunHere', {}); Datasetup.setSetting('atSkipHere', {}); });
  await page.click('#bWsMasks'); await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);

  // ---------------- a folder opened by the browser itself
  r = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(); try { await root.removeEntry('cds', { recursive: true }); } catch (e) {}
    const ds = await root.getDirectoryHandle('cds', { create: true });
    const put = async (name, blob) => { const w = await (await ds.getFileHandle(name, { create: true })).createWritable(); await w.write(blob); await w.close(); };
    const c = new OffscreenCanvas(64, 48), g = c.getContext('2d'); g.fillStyle = '#123'; g.fillRect(0, 0, 64, 48); g.fillStyle = '#fa0'; g.fillRect(10, 10, 20, 20);
    await put('p1.png', await c.convertToBlob()); await put('p1.txt', new Blob(['a, b'])); window.__cds = ds; Datasetup.cropClose(); await Datasetup.setDirectory(ds, true); return true;
  });
  await shown('p1.png'); await page.click('#bCrop'); await field('cropX', 10); await field('cropY', 10); await field('cropW', 20); await field('cropH', 20); await page.click('#bCropGo'); await dlg(); await shown('p1-crop.png'); await idle();
  r = await page.evaluate(async () => { const ls = async (d) => { const o = []; for await (const [n, h] of d.entries()) o.push(n + (h.kind === 'directory' ? '/' : '')); return o.sort().join(); }; return [await ls(window.__cds), await ls(await window.__cds.getDirectoryHandle('originals')), Datasetup.doc.iw, Datasetup.doc.ih]; });
  ok(r[0] === 'originals/,p1-crop.png,p1-crop.txt' && r[1] === 'p1.png,p1.txt' && r[2] === 20 && r[3] === 20, 'cropping works the same way there', r);
  await page.click('#bCrop'); await page.click('#bCropRestore'); await dlg(); await shown('p1.png'); await idle();
  r = await page.evaluate(async () => { const ls = async (d) => { const o = []; for await (const [n, h] of d.entries()) o.push(n + (h.kind === 'directory' ? '/' : '')); return o.sort().join(); }; return [await ls(window.__cds), await ls(await window.__cds.getDirectoryHandle('originals'))]; });
  ok(r[0] === 'originals/,p1.png,p1.txt' && r[1] === 'p1-crop.png,p1.txt', 'and so does restoring', r);

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
