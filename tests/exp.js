// SPDX-License-Identifier: MIT
// Export for training: the arrow on Save all and its menu, the dialog, the three places for masks, what is left
// out, a destination that already holds files, what is refused, and the same from a folder the browser opened.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data/', OUT = path.resolve('exp_out'), tree = (d) => { const o = []; const walk = (p, pre) => { for (const n of fs.readdirSync(p).sort()) { const f = path.join(p, n); if (fs.statSync(f).isDirectory()) walk(f, pre + n + '/'); else o.push(pre + n); } }; if (fs.existsSync(d)) walk(d, ''); return o; };
const wipe = () => { for (const d of [OUT, OUT + '_masks', OUT + '2', OUT + '2_m']) fs.rmSync(d, { recursive: true, force: true }); };
(async () => {
  wipe();
  fs.mkdirSync(D + 'originals', { recursive: true }); fs.copyFileSync(D + 'c_rgb.png', D + 'originals/old.png'); fs.mkdirSync(D + 'backups', { recursive: true }); fs.writeFileSync(D + 'backups/a_gray8.txt', 'older'); fs.mkdirSync(D + 'duplicates', { recursive: true }); fs.copyFileSync(D + 'c_rgb.png', D + 'duplicates/twin.png');
  fs.writeFileSync(D + 'c_rgb.txt', 'tag one, tag two'); fs.writeFileSync(D + 'c_rgb.caption', 'A caption.');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const dlg = async (label) => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); if (label) { await page.locator('#dlgBtns button', { hasText: label }).first().click(); await page.waitForFunction(() => document.getElementById('dlg').hidden); } return t; };
  const idle = async () => { await page.waitForFunction(() => document.getElementById('busy').style.display === 'none'); await page.waitForTimeout(200); };
  const toast = () => page.evaluate(() => document.getElementById('toast').textContent);
  const openAs = async (who) => { await page.click('#bSaveMore'); await page.click('#bExport'); await page.waitForFunction(() => !document.getElementById('popExport').hidden); await page.selectOption('#exFor', who); };
  const open = () => openAs('custom');
  let r;

  // ---------------- the arrow, the menu, the dialog
  r = await page.evaluate(() => { const a = document.getElementById('bSaveAll').getBoundingClientRect(), b = document.getElementById('bSaveMore').getBoundingClientRect(); return { joined: Math.abs(a.right - b.left) < 1.5 && Math.abs(a.top - b.top) < 1, w: b.width, menu: document.getElementById('saveMenu').hidden, tip: !!document.getElementById('bSaveMore').title, enabled: !document.getElementById('bSaveMore').disabled }; });
  ok(r.joined && r.w < 26 && r.menu && r.tip && r.enabled, 'Save all has a narrow arrow joined to its right edge, usable also when nothing is unsaved', r);
  await page.click('#bSaveMore');
  r = await page.evaluate(() => { const m = document.getElementById('saveMenu'), a = document.getElementById('bSaveAll').getBoundingClientRect(), b = m.getBoundingClientRect(); return [!m.hidden, m.textContent.trim(), b.top >= a.bottom, b.right <= innerWidth]; });
  ok(r[0] && /^Export for training…/.test(r[1]) && r[2] && r[3], 'a click on it opens a menu under the button, with Export in it', r);
  await page.keyboard.press('Escape'); ok(await page.evaluate(() => document.getElementById('saveMenu').hidden), 'Esc closes the menu');
  await page.click('#bSaveMore'); await page.mouse.click(800, 500); ok(await page.evaluate(() => document.getElementById('saveMenu').hidden), 'and so does a click elsewhere');
  await page.click('#bSaveMore'); await page.click('#bExport'); await page.waitForFunction(() => !document.getElementById('popExport').hidden);
  r = await page.evaluate(() => ({ who: document.getElementById('exFor').value, rows: ['exMasksRow', 'exNameRow', 'exFlatRow', 'exFillRow'].map(i => document.getElementById(i).style.display).join(), how: document.getElementById('exHow').textContent }));
  ok(r.who === 'onetrainer' && r.rows === 'none,none,none,none' && /name-masklabel\.png/.test(r.how), 'the dialog asks which trainer the copy is for, and for one it knows shows no further choices, only what it will do', r);
  await page.selectOption('#exFor', 'custom');
  r = await page.evaluate(() => ({ masks: document.getElementById('exMasks').value, lbl: document.getElementById('exNameLbl').textContent, name: document.getElementById('exName').value, note: document.getElementById('exNote').textContent, menu: document.getElementById('saveMenu').hidden }));
  ok(r.masks === 'beside' && r.lbl === 'Mask files end in' && r.name === '-masklabel' && r.menu && /10 images, 2 tag files, 1 caption and 9 masks will be copied/.test(r.note) && /“originals”, “duplicates” and “backups” are left out/.test(r.note), 'the dialog starts on how masks are kept now, and says what will be copied and what is left out', r.note);
  r = await page.evaluate(() => { const out = []; document.querySelectorAll('#popExport button, #popExport input, #popExport select').forEach(el => { if (!(el.title || (el.closest('.c') || {}).title)) out.push(el.id); }); return out; });
  ok(r.length === 0, 'every control of it has a description', r);

  // ---------------- what is refused
  await page.click('#bExGo'); ok(/Name the folder to export into/.test(await toast()), 'without a destination nothing is exported', await toast());
  await page.fill('#exDest', path.resolve(D, 'inside')); await page.click('#bExGo'); r = await dlg('OK');
  ok(/open folder or inside it/.test(r) && !fs.existsSync(D + 'inside'), 'the destination cannot be inside the open folder', r.slice(0, 80));
  await page.fill('#exDest', OUT); await page.fill('#exName', 'a/b'); await page.click('#bExGo'); ok(/cannot be used/.test(await toast()) && !fs.existsSync(OUT), 'an ending that cannot be part of a file name is refused', await toast());

  // ---------------- masks beside the images
  const before = tree(D);
  await page.fill('#exName', '_mask'); await page.click('#bExGo'); await idle();
  r = tree(OUT);
  ok(r.length === 22 && r.includes('a_gray8.jpg') && r.includes('a_gray8_mask.png') && r.includes('a_gray8.txt') && r.includes('c_rgb.caption') && r.includes('h_webp_mask.webp') && !r.some(n => n.includes('masklabel') || n.includes('/')), 'the images, their text files and their masks are copied; the masks have the ending asked for here', r.length);
  ok(fs.readFileSync(OUT + '/c_rgb.png').equals(fs.readFileSync(D + 'c_rgb.png')) && fs.readFileSync(OUT + '/c_rgb_mask.png').equals(fs.readFileSync(D + 'c_rgb-masklabel.png')) && fs.readFileSync(OUT + '/c_rgb.txt', 'utf8') === 'tag one, tag two', 'each copy is the file as it is, byte for byte');
  ok(tree(D).join() === before.join() && /Exported 10 images, 3 text files and 9 masks/.test(await toast()) && await page.evaluate(() => document.getElementById('popExport').hidden), 'the open folder is untouched, the dialog closes, and the count is reported', await toast());

  // ---------------- a destination that already holds files
  fs.writeFileSync(OUT + '/mine.txt', 'keep'); fs.writeFileSync(OUT + '/c_rgb.txt', 'stale');
  await open(); ok(await page.inputValue('#exDest') === OUT, 'the destination is remembered');
  await page.click('#bExGo'); r = await dlg();
  ok(/already contains files/.test(r) && /same names are replaced/.test(r) && /left as it is/.test(r) && await page.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].map(b => b.textContent).join('|')) === 'Export anyway|Cancel', 'a destination that holds files is not written to at once: you are told, with Export anyway and Cancel', r.slice(0, 70));
  await page.locator('#dlgBtns button', { hasText: 'Cancel' }).click(); await page.waitForTimeout(200);
  ok(fs.readFileSync(OUT + '/c_rgb.txt', 'utf8') === 'stale' && await page.evaluate(() => !document.getElementById('popExport').hidden), 'Cancel copies nothing and leaves the dialog open');
  await page.click('#bExGo'); await dlg('Export anyway'); await idle();
  ok(fs.readFileSync(OUT + '/c_rgb.txt', 'utf8') === 'tag one, tag two' && fs.readFileSync(OUT + '/mine.txt', 'utf8') === 'keep', 'Export anyway replaces the files of the same names and leaves the others');

  // ---------------- a folder inside, and a folder beside; sub-folders
  await page.evaluate(() => Datasetup.setSetting('subfolders', true)); await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.state.entries.some(e => e.rel === 'sub/k_sub.png'));
  await open(); await page.fill('#exDest', OUT + '2'); await page.selectOption('#exMasks', 'folder');
  ok(await page.inputValue('#exName') === '.masks' && await page.evaluate(() => document.getElementById('exNameLbl').textContent) === 'Masks go to the folder', 'for a folder inside, “.masks” is proposed, which ai-toolkit does not read as images');
  r = await page.evaluate(() => [document.getElementById('exFlatRow').style.display, document.getElementById('exFlat').checked, document.getElementById('exFill').checked]);
  ok(r[0] === '' && r[1] === true && r[2] === false, 'with sub-folders listed, “one folder for all masks” is offered and on; white masks are off', r);
  await page.click('#bExGo'); await idle(); r = tree(OUT + '2');
  ok(r.includes('.masks/a_gray8.png') && r.includes('.masks/h_webp.webp') && r.includes('sub/k_sub.png') && r.includes('.masks/k_sub.png') && !r.includes('sub/.masks/k_sub.png') && !r.some(n => /masklabel|originals|backups|duplicates/.test(n)), 'every mask goes into the one folder at the top, under its image’s name, as ai-toolkit looks for them; originals, backups and duplicates are not copied', r.filter(n => n.includes('k_sub')));
  fs.rmSync(OUT + '2', { recursive: true, force: true });
  await open(); await page.selectOption('#exMasks', 'folder'); await page.uncheck('#exFlat'); await page.check('#exFill');
  ok(/1 white mask made/.test(await page.evaluate(() => document.getElementById('exNote').textContent)), 'ticking the white masks says how many will be made', await page.evaluate(() => document.getElementById('exNote').textContent));
  await page.click('#bExGo'); await idle(); r = tree(OUT + '2');
  { const { execFileSync } = require('child_process'); const info = execFileSync('python3', ['-I', '-c', `from PIL import Image\nm=Image.open(${JSON.stringify(OUT + '2/.masks/i_nomask.png')}); i=Image.open(${JSON.stringify(OUT + '2/i_nomask.jpg')}); print(m.size==i.size, m.mode, m.getextrema())`], { encoding: 'utf8' }).trim();
    ok(r.includes('sub/.masks/k_sub.png') && !r.includes('.masks/k_sub.png') && r.includes('.masks/i_nomask.png') && info === 'True L (255, 255)' && /made 1 white mask/.test(await toast()), 'unticked, each folder of images keeps its own folder of masks; an image without a mask gets a white one of its own size', [info, await toast()]); }
  fs.rmSync(OUT + '2', { recursive: true, force: true });
  await open(); await page.selectOption('#exMasks', 'outside'); await page.fill('#exName', '_m'); await page.uncheck('#exFlat'); await page.uncheck('#exFill'); await page.click('#bExGo'); await idle();
  r = [tree(OUT + '2'), tree(OUT + '2_m')];
  ok(r[0].length === 14 && !r[0].some(n => /masklabel/.test(n)) && r[1].length === 10 && r[1].includes('a_gray8.png') && r[1].includes('sub/k_sub.png') && /10 masks/.test(await toast()), 'for a folder beside, the masks are in a folder named as the destination with the ending added, sub-folders repeated', [r[0].length, r[1].length]);
  fs.copyFileSync(D + 'a_gray8.jpg', D + 'sub/a_gray8.jpg'); fs.copyFileSync(D + 'a_gray8-masklabel.png', D + 'sub/a_gray8-masklabel.png');
  await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.state.entries.some(e => e.rel === 'sub/a_gray8.jpg'));
  fs.rmSync(OUT + '2', { recursive: true, force: true }); fs.rmSync(OUT + '2_m', { recursive: true, force: true });
  await open(); await page.selectOption('#exMasks', 'outside'); await page.check('#exFlat'); await page.click('#bExGo'); r = await dlg('OK');
  ok(/Two files would be written as a_gray8\.png/.test(r) && /different sub-folders/.test(r) && tree(OUT + '2').length === 0, 'two images of one name in different sub-folders cannot share one folder of masks: nothing is copied, and you are told', r.slice(0, 90));
  fs.unlinkSync(D + 'sub/a_gray8.jpg'); fs.unlinkSync(D + 'sub/a_gray8-masklabel.png'); await page.click('#bExCancel');
  await page.evaluate(() => Datasetup.setSetting('subfolders', false)); await page.waitForTimeout(600);

  // ---------------- how masks are kept in the open folder does not matter; unsaved work is asked about
  await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.state.entries.length === 10 && Datasetup.doc && Datasetup.doc.bmp);
  await page.evaluate(() => Datasetup.setSetting('maskWhere', 'folder')); await dlg('Move 10 masks'); await idle();
  wipe(); await page.click('#bWsTags'); await page.waitForFunction(() => !document.getElementById('tagText').readOnly); await page.click('#tagText'); await page.keyboard.type('new tag');
  await open(); await page.fill('#exDest', OUT); await page.selectOption('#exMasks', 'beside'); await page.click('#bExGo'); r = await dlg('Save all and continue'); await idle();
  const cur = await page.evaluate(() => Datasetup.doc.entry.stem);
  ok(/unsaved changes/.test(r) && fs.readFileSync(OUT + '/' + cur + '.txt', 'utf8').includes('new tag') && tree(OUT).filter(n => n.endsWith('-masklabel.png') || n.endsWith('-masklabel.webp')).length === 9, 'unsaved changes are saved first when you agree, and masks kept in a folder are exported beside the images when that is asked', tree(OUT).length);
  await page.evaluate(() => Datasetup.setSetting('maskWhere', 'beside')); await dlg('Move 10 masks'); await idle();

  // ---------------- exporting for a named trainer
  wipe(); fs.mkdirSync(D + 'sub', { recursive: true });
  await page.click('#bWsMasks'); await page.evaluate(() => Datasetup.setSetting('subfolders', true)); await page.waitForFunction(() => Datasetup.state.entries.some(e => e.rel === 'sub/k_sub.png') && document.getElementById('busy').style.display === 'none');
  await openAs('ait'); await page.fill('#exDest', OUT);
  r = await page.evaluate(() => ({ how: document.getElementById('exHow').textContent, rows: ['exMasksRow', 'exNameRow', 'exFlatRow', 'exFillRow'].map(i => document.getElementById(i).style.display).join() }));
  ok(r.rows === 'none,none,none,none' && r.how.includes('mask_path: ' + OUT + '/.masks') && r.how.includes('folder_path: ' + OUT) && /begins with a dot/.test(r.how), 'for ai-toolkit it says where the masks go and what to give as folder_path and mask_path', r.how.slice(0, 120));
  await page.click('#bExGo'); await idle(); r = tree(OUT);
  ok(r.includes('.masks/a_gray8.png') && r.includes('.masks/k_sub.png') && r.includes('sub/k_sub.png') && !r.some(n => n.startsWith('sub/.masks') || /masklabel/.test(n)) && !r.includes('.masks/i_nomask.png'), 'and exports as ai-toolkit was seen to read: one “.masks” at the top for every mask, none made for images without', r.filter(n => n.includes('.masks')).length);
  wipe(); await openAs('kohya'); await page.fill('#exDest', OUT);
  r = await page.evaluate(() => document.getElementById('exHow').textContent);
  ok(r.includes('conditioning_data_dir = ' + OUT + '/masks') && /white one/.test(r) && /caption_extension/.test(r), 'for kohya’s scripts it names conditioning_data_dir and says that images without a mask get a white one', r.slice(0, 120));
  await page.click('#bExGo'); await idle(); r = tree(OUT);
  ok(r.includes('masks/a_gray8.png') && r.includes('masks/i_nomask.png') && r.includes('sub/masks/k_sub.png') && !r.includes('masks/k_sub.png'), 'and exports so: a “masks” folder beside each folder of images, with a mask for every image', r.filter(n => n.includes('masks/')).length);
  wipe(); await openAs('onetrainer'); await page.fill('#exDest', OUT); await page.click('#bExGo'); await idle(); r = tree(OUT);
  ok(r.includes('a_gray8-masklabel.png') && r.includes('sub/k_sub-masklabel.png') && !r.some(n => n.includes('masks/')) && !r.includes('i_nomask-masklabel.png'), 'for OneTrainer or Fizgig the masks stay beside their images as name-masklabel.png');
  await page.click('#bSaveMore'); await page.click('#bExport'); ok(await page.inputValue('#exFor') === 'onetrainer', 'the trainer last chosen is remembered'); await page.click('#bExCancel');
  await page.evaluate(() => Datasetup.setSetting('subfolders', false)); await page.waitForFunction(() => Datasetup.state.entries.length === 10 && document.getElementById('busy').style.display === 'none');
  wipe();

  // ---------------- smaller images, and images of one kind
  const sizes = (d) => JSON.parse(require('child_process').execFileSync('python3', ['-I', '-c', 'import sys,os,json\nfrom PIL import Image\no={}\nfor r,_,fs in os.walk(sys.argv[1]):\n  for f in fs:\n    if f.lower().endswith((".png",".jpg",".webp")):\n      im=Image.open(os.path.join(r,f)); o[os.path.relpath(os.path.join(r,f),sys.argv[1]).replace(os.sep,"/")]=[im.size[0],im.size[1],im.format,im.mode]\nprint(json.dumps(o))', d]).toString());
  const same = (n, m) => fs.readFileSync(D + n).equals(fs.readFileSync(path.join(OUT, m || n)));
  const set = (k, v) => page.evaluate(([k, v]) => Datasetup.setSetting(k, v), [k, v]);
  const note = () => page.evaluate(() => document.getElementById('exShapeNote').textContent);
  await open(); await page.fill('#exDest', OUT);
  r = await page.evaluate(() => ['exSideRow', 'exQRow'].map(i => document.getElementById(i).style.display).join() + '|' + document.getElementById('exShapeNote').textContent);
  ok(r === 'none,none|Images are copied exactly as they are.', 'the dialog offers a size and a format; as they are, images are copied exactly', r);
  await page.selectOption('#exSize', 'side'); await page.fill('#exSide', '160'); await page.waitForFunction(() => /will be written anew/.test(document.getElementById('exShapeNote').textContent));
  r = await page.evaluate(() => [document.getElementById('exSideRow').style.display, document.getElementById('exQRow').style.display, document.getElementById('exShapeNote').textContent]);
  ok(r[0] === '' && r[1] === 'none' && /^All 10 images will be written anew, smaller\./.test(r[2]) && /mask is made smaller/.test(r[2]) && /camera data/.test(r[2]) && !/rest are copied/.test(r[2]), 'a longest side asks for its number and says how many images it changes', r[2].slice(0, 70));
  await page.click('#bExGo'); await idle(); r = sizes(OUT); let t = await toast();
  ok(Object.keys(r).length === 19 && Object.values(r).every(v => v[0] === 160 && v[1] === 120), 'every image and every mask comes out at the smaller size', Object.entries(r).filter(([, v]) => v[0] !== 160).map(([k, v]) => k + v[0]));
  ok(r['a_gray8.jpg'][2] === 'JPEG' && r['c_rgb.png'][2] === 'PNG' && r['c_rgb-masklabel.png'][3] === 'L' && r['h_webp-masklabel.png'] && !r['h_webp-masklabel.webp'] && /10 images were written anew, 10 smaller/.test(t), 'each image in the kind it had, each mask as a grey PNG', t.slice(-60));
  const rd = (n) => fs.readFileSync(path.join(OUT, n), 'utf8');
  ok(rd('a_gray8.txt') === fs.readFileSync(D + 'a_gray8.txt', 'utf8') && rd('c_rgb.caption') === 'A caption.' && sizes(D)['c_rgb.png'][0] === 320, 'the text files are copied as before, and the open folder keeps its sizes', [rd('a_gray8.txt'), rd('c_rgb.caption'), sizes(D)['c_rgb.png']]);
  wipe(); await open(); await page.fill('#exDest', OUT); await page.fill('#exSide', '1000'); r = await note();
  ok(/^No image needs changing/.test(r), 'no image is ever made larger', r.slice(0, 60));
  await page.click('#bExGo'); await idle(); ok(same('c_rgb.png') && same('a_gray8.jpg') && same('h_webp-masklabel.webp'), 'and then every file is the very file that was there');
  wipe(); await set('ovSide', 200); await open(); await page.fill('#exDest', OUT); await page.selectOption('#exSize', 'area');
  await page.waitForFunction(() => /written anew/.test(document.getElementById('exShapeNote').textContent)); r = await note(); ok(/The training size is 200 × 200, set in the overview/.test(r), 'the training size of the overview is offered as the limit', r.slice(-60));
  await page.click('#bExGo'); await idle(); r = sizes(OUT);
  ok(r['c_rgb.png'][0] === 231 && r['c_rgb.png'][1] === 173 && r['c_rgb-masklabel.png'][0] === 231, 'and brings a larger image down to that area, in its own shape', r['c_rgb.png']);
  await set('ovSide', 1024); await set('exSize', 'keep');
  wipe(); await open(); await page.fill('#exDest', OUT); await page.selectOption('#exFmt', 'jpg');
  r = await page.evaluate(() => [document.getElementById('exQRow').style.display, document.getElementById('exQ').value, document.getElementById('exShapeNote').textContent]);
  ok(r[0] === '' && r[1] === '95' && /^8 of 10 images will be written anew; the rest/.test(r[2]) && /turn white/.test(r[2]), 'a format asks for a quality and says how many images it changes', r[2].slice(0, 60));
  await page.click('#bExGo'); await idle(); r = sizes(OUT); t = tree(OUT);
  ok(same('a_gray8.jpg') && same('i_nomask.jpg') && r['c_rgb.jpg'] && r['c_rgb.jpg'][2] === 'JPEG' && r['c_rgb.jpg'][0] === 320 && !t.includes('c_rgb.png') && same('c_rgb-masklabel.png') && t.filter(n => /\.jpg$/.test(n)).length === 10, 'as JPEG: those that were JPEG are copied untouched, the others written anew, the masks left alone', t.filter(n => /\.jpg$/.test(n)).length);
  await set('exFmt', 'keep');
  wipe(); await openAs('kohya'); await page.fill('#exDest', OUT); await page.selectOption('#exSize', 'side'); await page.fill('#exSide', '160'); await page.waitForFunction(() => /All 10 images/.test(document.getElementById('exShapeNote').textContent));
  await page.click('#bExGo'); await idle(); r = sizes(OUT);
  ok(r['masks/i_nomask.png'] && r['masks/i_nomask.png'][0] === 160 && r['masks/i_nomask.png'][1] === 120 && r['masks/c_rgb.png'][0] === 160, 'a white mask made for an image without one has the smaller size too', r['masks/i_nomask.png']);
  await set('exSize', 'keep'); wipe(); await openAs('onetrainer'); await page.click('#bExCancel');
  fs.copyFileSync(D + 'i_nomask.jpg', D + 'c_rgb.jpg'); const relist = async () => { await page.evaluate(() => Datasetup.setSetting('subfolders', true)); await page.waitForFunction(() => Datasetup.state.entries.some(e => e.rel === 'sub/k_sub.png') && document.getElementById('busy').style.display === 'none'); await page.evaluate(() => Datasetup.setSetting('subfolders', false)); await page.waitForFunction(() => !Datasetup.state.entries.some(e => e.rel === 'sub/k_sub.png') && document.getElementById('busy').style.display === 'none'); }; await relist();
  if (await page.evaluate(() => Datasetup.state.entries.filter(e => e.stem === 'c_rgb').length === 2)) {
    await open(); await page.fill('#exDest', OUT); await page.selectOption('#exFmt', 'jpg'); await page.click('#bExGo'); await page.waitForTimeout(400);
    ok(/would both be written under one name/.test(await toast()) && !fs.existsSync(OUT), 'two images that would get one name stop the export before it starts', (await toast()).slice(0, 60));
    await set('exFmt', 'keep'); await page.click('#bExCancel');
  } else ok(false, 'two images of one name are listed');
  fs.rmSync(D + 'c_rgb.jpg'); await relist(); await page.waitForFunction(() => Datasetup.state.entries.length === 10);

  // ---------------- kohya's folders named for repeats
  await openAs('kohya'); await page.fill('#exDest', OUT);
  r = await page.evaluate(() => ['exRepRow', 'exRepNameRow'].map(i => document.getElementById(i).style.display).join());
  ok(r === ',none', 'for kohya’s scripts the dialog asks for repeats, and for a name only once there are some', r);
  await page.fill('#exRep', '10'); await page.fill('#exRepName', 'meadow'); await page.locator('#exRepName').blur();
  r = await page.evaluate(() => [document.getElementById('exRepNote').textContent, document.getElementById('exHow').textContent]);
  ok(r[1].includes('image_dir = ' + OUT + '/10_meadow') && r[1].includes('conditioning_data_dir = ' + OUT + '/10_meadow/masks') && r[1].includes('train_data_dir = ' + OUT), 'it names the folder and what to give the scripts', r[0]);
  await page.click('#bExGo'); await idle(); r = tree(OUT);
  ok(r.includes('10_meadow/a_gray8.jpg') && r.includes('10_meadow/a_gray8.txt') && r.includes('10_meadow/masks/a_gray8.png') && r.every(n => n.startsWith('10_meadow/')), 'and the copy goes into “10_meadow” inside the destination', r.length);
  await openAs('ait'); ok(await page.evaluate(() => document.getElementById('exRepRow').style.display) === 'none', 'other trainers are not asked'); await page.fill('#exDest', OUT + '2'); await page.click('#bExGo'); await idle();
  ok(tree(OUT + '2').includes('a_gray8.jpg'), 'and get no such folder');
  await set('exRep', 0); wipe(); await openAs('onetrainer'); await page.click('#bExCancel');

  // ---------------- a folder the browser opened itself
  r = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(); for (const n of ['exsrc', 'exdst']) { try { await root.removeEntry(n, { recursive: true }); } catch (e) {} }
    const src = await root.getDirectoryHandle('exsrc', { create: true }), dst = await root.getDirectoryHandle('exdst', { create: true });
    const put = async (d, name, blob) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(blob); await w.close(); };
    const c = new OffscreenCanvas(40, 30), g = c.getContext('2d'); g.fillStyle = '#259'; g.fillRect(0, 0, 40, 30); const img = await c.convertToBlob(); g.fillStyle = '#fff'; g.fillRect(0, 0, 40, 30); const m = await c.convertToBlob();
    await put(src, 'p1.png', img); await put(src, 'p1-masklabel.png', m); await put(src, 'p1.txt', new Blob(['a, b'])); await put(src, 'p2.png', img);
    await put(await src.getDirectoryHandle('originals', { create: true }), 'old.png', img);
    window.__dst = dst; window.showDirectoryPicker = async () => dst;
    await Datasetup.setDirectory(src, true); return true; });
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp && Datasetup.state.entries.length === 2);
  await open();
  r = await page.evaluate(() => [document.querySelector('#exMasks option[value="outside"]').disabled, document.getElementById('exDest').readOnly]);
  ok(r[0] && r[1], 'there the folder beside is not offered, and the destination is chosen with the browser’s own window', r);
  await page.click('#bExChoose'); await page.selectOption('#exMasks', 'folder'); await page.fill('#exName', '.masks'); await page.click('#bExGo'); await idle();
  r = await page.evaluate(async () => { const o = []; const walk = async (d, pre) => { for await (const [n, h] of d.entries()) { if (h.kind === 'directory') await walk(h, pre + n + '/'); else o.push(pre + n); } }; await walk(window.__dst, ''); return o.sort().join(); });
  ok(r === '.masks/p1.png,p1.png,p1.txt,p2.png', 'the export works there too: images, text files and masks, without the originals', r);
  await open(); await page.click('#bExGo'); r = await dlg('Cancel');
  ok(/already contains files/.test(r), 'and a destination that holds files is asked about there as well', r.slice(0, 50));

  r = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(); for (const n of ['exsrc2', 'exdst2']) { try { await root.removeEntry(n, { recursive: true }); } catch (e) {} }
    const src = await root.getDirectoryHandle('exsrc2', { create: true }), dst = await root.getDirectoryHandle('exdst2', { create: true });
    const put = async (d, name, blob) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(blob); await w.close(); };
    const c = new OffscreenCanvas(200, 100), g = c.getContext('2d'); g.fillStyle = '#259'; g.fillRect(0, 0, 200, 100); const img = await c.convertToBlob(); g.fillStyle = '#000'; g.fillRect(0, 0, 200, 100); g.fillStyle = '#fff'; g.fillRect(0, 0, 100, 100); const m = await c.convertToBlob();
    await put(src, 'q1.png', img); await put(src, 'q1-masklabel.png', m); await put(src, 'q2.png', img);
    window.__dst = dst; window.showDirectoryPicker = async () => dst;
    await Datasetup.setDirectory(src, true); return true; });
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp && Datasetup.state.entries.length === 2 && Datasetup.state.entries[0].stem === 'q1');
  await open(); await page.click('#bExChoose'); await page.selectOption('#exSize', 'side'); await page.fill('#exSide', '100'); await page.selectOption('#exFmt', 'webp'); await page.check('#exFill');
  await page.waitForFunction(() => /All 2 images will be written anew, smaller/.test(document.getElementById('exShapeNote').textContent)); await page.click('#bExGo'); await idle();
  r = await page.evaluate(async () => { const o = {}; for await (const [n, h] of window.__dst.entries()) { const f = await h.getFile(), b = await createImageBitmap(f); const c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d'); g.drawImage(b, 0, 0); const px = g.getImageData(0, 0, b.width, b.height).data; o[n] = [b.width, b.height, px[4 * 10], px[4 * (b.width - 10)], new TextDecoder('latin1').decode(new Uint8Array(await f.slice(0, 12).arrayBuffer())).replace(/[^A-Z]/g, '')]; } return o; });
  ok(Object.keys(r).sort().join() === 'q1-masklabel.png,q1.webp,q2-masklabel.png,q2.webp' && r['q1.webp'][0] === 100 && r['q1.webp'][1] === 50 && /WEBP/.test(r['q1.webp'][4]), 'there too images come out smaller and in the format chosen', r['q1.webp']);
  ok(r['q1-masklabel.png'][0] === 100 && r['q1-masklabel.png'][2] > 250 && r['q1-masklabel.png'][3] < 5 && r['q2-masklabel.png'][0] === 100 && r['q2-masklabel.png'][3] > 250, 'with the mask made smaller the same way, and a white one of that size where asked', [r['q1-masklabel.png'], r['q2-masklabel.png']]);
  await page.evaluate(() => { Datasetup.setSetting('exSize', 'keep'); Datasetup.setSetting('exFmt', 'keep'); });
  await page.evaluate(async () => { for await (const [n] of window.__dst.entries()) await window.__dst.removeEntry(n, { recursive: true }); Datasetup.setSetting('exRep', 5); Datasetup.setSetting('exRepName', ''); });
  await open(); await page.click('#bExGo'); await idle();
  r = await page.evaluate(async () => { const o = []; const walk = async (d, pre) => { for await (const [n, h] of d.entries()) { if (h.kind === 'directory') await walk(h, pre + n + '/'); else o.push(pre + n); } }; await walk(window.__dst, ''); return o.sort().join(); });
  ok(r.split(',').every(n => n.startsWith('5_images/')) && r.includes('5_images/q1.png'), 'the folder for repeats is made there too, called “images” when no name is given', r);
  await page.evaluate(() => Datasetup.setSetting('exRep', 0));

  await browser.close(); wipe(); for (const d of ['originals', 'backups', 'duplicates', 'masks']) fs.rmSync(D + d, { recursive: true, force: true });
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
