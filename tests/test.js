// SPDX-License-Identifier: MIT
const { chromium } = require('playwright');
const fs = require('fs');
const URL = 'http://127.0.0.1:8765/?ws=masks';
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  page.on('console', m => { if (m.type() === 'error') console.log('  [console error]', m.text()); });
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto(URL);

  // Build a small dataset in the browser's private file system (same handle API as a real folder).
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    try { await root.removeEntry('ds', { recursive: true }); } catch (e) {}
    const ds = await root.getDirectoryHandle('ds', { create: true });
    const put = async (name, blob) => { const w = await (await ds.getFileHandle(name, { create: true })).createWritable(); await w.write(blob); await w.close(); };
    const mk = (w, h, fn) => { const c = new OffscreenCanvas(w, h); fn(c.getContext('2d')); return c; };
    // image 1: 400x300, grey with a red block; mask: white block painted on a TRANSPARENT layer
    await put('img1.png', await mk(400, 300, g => { g.fillStyle = '#888'; g.fillRect(0, 0, 400, 300); g.fillStyle = '#d00'; g.fillRect(100, 80, 120, 100); }).convertToBlob());
    await put('img1-masklabel.png', await mk(400, 300, g => { g.fillStyle = '#fff'; g.fillRect(100, 80, 120, 100); }).convertToBlob());
    // image 2: jpeg, no mask
    await put('img2.jpg', await mk(640, 480, g => { g.fillStyle = '#246'; g.fillRect(0, 0, 640, 480); g.fillStyle = '#fc0'; g.beginPath(); g.arc(320, 240, 100, 0, 7); g.fill(); }).convertToBlob({ type: 'image/jpeg' }));
    // image 3: left half see-through
    await put('img3.png', await mk(200, 200, g => { g.fillStyle = '#0a0'; g.fillRect(100, 0, 100, 200); }).convertToBlob());
    await put('notes.txt', new Blob(['tag one, tag two']));
    window.__ds = ds;
    await Datasetup.setDirectory(ds);
  });
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);

  const st = () => page.evaluate(() => { const d = Datasetup.doc; return { n: Datasetup.state.entries.length, names: Datasetup.state.entries.map(e => e.rel), w: d.w, h: d.h, undo: d.undo.length, redo: d.redo.length, dirty: d.stateId !== d.savedId, name: d.entry.rel }; });
  const px = (x, y) => page.evaluate(([x, y]) => { const d = Datasetup.doc; return d.mask[y * d.w + x]; }, [x, y]);
  const toScreen = async (x, y) => page.evaluate(([x, y]) => { const r = document.getElementById('view').getBoundingClientRect(), v = Datasetup.view; return [r.left + v.ox + x * v.scale, r.top + v.oy + y * v.scale]; }, [x, y]);
  const drag = async (pts, opts = {}) => { let [sx, sy] = await toScreen(...pts[0]); await page.mouse.move(sx, sy); await page.mouse.down(opts); for (const p of pts.slice(1)) { [sx, sy] = await toScreen(...p); await page.mouse.move(sx, sy, { steps: 6 }); } await page.mouse.up(opts); };
  const set = (k, v) => page.evaluate(([k, v]) => Datasetup.setSetting(k, v), [k, v]);

  let s = await st();
  ok(s.n === 3 && s.names.join() === 'img1.png,img2.jpg,img3.png', 'lists 3 images, skips the mask and the .txt', s.names);
  ok(s.w === 400 && s.h === 300, 'mask is the image size', [s.w, s.h]);
  ok(await px(150, 120) === 255 && await px(20, 20) === 0, 'loads white-on-transparent mask: inside 255, see-through part 0', [await px(150, 120), await px(20, 20)]);

  // ---- brush
  await set('size', 40); await set('soft', 0); await set('strength', 100); await set('grey', 255); await set('blend', 'normal');
  await drag([[300, 60.5], [340, 60.5]]);
  s = await st();
  ok(await px(320, 60) === 255 && s.undo === 1 && s.dirty, 'brush stroke paints white, one undo step, marked unsaved', [await px(320, 60), s.undo, s.dirty]);
  ok(await px(320, 30) === 0 && await px(320, 90) === 0, 'stroke stays within its 40 px width', [await px(320, 30), await px(320, 90)]);
  await set('strength', 50); await set('grey', 200);
  await drag([[300, 250.5], [340, 250.5]]);
  ok(Math.abs(await px(320, 250) - 100) <= 1, 'strength 50% of grey 200 on black gives 100 and does not build up within a stroke', await px(320, 250));
  await set('soft', 100); await set('strength', 100); await set('grey', 255); await set('size', 60);
  await drag([[50, 250.5], [51, 250.5]]);
  const c0 = await px(50, 250), c1 = await px(50, 235), c2 = await px(50, 224);
  ok(c0 === 255 && c1 < 255 && c1 > c2 && c2 > 0, 'soft brush fades from centre to edge', [c0, c1, c2]);
  // right-click with the brush erases
  await set('soft', 0); await set('size', 30);
  await drag([[150, 120.5], [160, 120.5]], { button: 'right' });
  ok(await px(155, 120) === 0, 'right-drag with the brush erases', await px(155, 120));
  // eraser tool
  await page.keyboard.press('e');
  await drag([[200, 160.5], [210, 160.5]]);
  ok(await px(205, 160) === 0, 'eraser tool erases', await px(205, 160));
  await page.keyboard.press('b');
  // lighten only keeps whites when painting grey
  await set('blend', 'lighten'); await set('grey', 100);
  await drag([[110, 90.5], [112, 90.5]]);
  ok(await px(111, 90) === 255, 'lighten-only does not darken white', await px(111, 90));
  await set('blend', 'normal'); await set('grey', 255);

  // ---- undo / redo
  s = await st(); const stepsBefore = s.undo;
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  ok(await px(205, 160) === 255, 'undo restores the erased area', await px(205, 160));
  await page.keyboard.press('Control+y');
  ok(await px(205, 160) === 0, 'redo re-applies it', await px(205, 160));
  await page.keyboard.press('Control+Shift+z');
  s = await st();
  ok(s.undo === stepsBefore && s.redo === 0, 'redo stack empties after redoing everything', [s.undo, s.redo]);

  // ---- fill
  await page.keyboard.press('g');
  await set('fillSrc', 'mask'); await set('fillThr', 10); await set('fillContig', true); await set('fillFeather', 0);
  await set('grey', 128); await set('strength', 100);
  { const [sx, sy] = await toScreen(10.5, 150.5); await page.mouse.click(sx, sy); }
  await page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  ok(await px(10, 150) === 128 && await px(390, 10) === 128, 'fill floods the connected black background with grey 128', [await px(10, 150), await px(390, 10)]);
  ok(await px(150, 100) === 255, 'fill stops at the white block (outside the threshold)', await px(150, 100));
  await page.keyboard.press('Control+z');
  ok(await px(10, 150) === 0, 'fill is one undo step', await px(10, 150));
  // fill by image colour: the red block
  await set('fillSrc', 'image'); await set('fillThr', 40); await set('grey', 255);
  await page.evaluate(() => { document.getElementById('bClear').click(); });
  await page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  { const [sx, sy] = await toScreen(160.5, 130.5); await page.mouse.click(sx, sy); }
  await page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  ok(await px(101, 81) === 255 && await px(218, 178) === 255 && await px(98, 81) === 0 && await px(222, 100) === 0, 'fill by image colour selects exactly the red block', [await px(101, 81), await px(218, 178), await px(98, 81), await px(222, 100)]);

  // ---- grow / shrink (mask is now the 120x100 block at 100..219, 80..179)
  await page.keyboard.press('b');
  await set('growPx', 5); await set('growSoft', 0);
  await page.click('#bGrow'); await page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  ok(await px(95, 130) === 255 && await px(94, 130) === 0 && await px(224, 130) === 255 && await px(225, 130) === 0, 'grow 5 px, hard edge: exactly 5 px wider on each side', [await px(95, 130), await px(94, 130), await px(224, 130), await px(225, 130)]);
  ok(await px(96, 76) === 0 && await px(98, 77) === 255, 'grown corners are rounded', [await px(96, 76), await px(98, 77)]);
  await page.click('#bShrink'); await page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  ok(await px(100, 130) === 255 && await px(99, 130) === 0 && await px(219, 130) === 255 && await px(220, 130) === 0, 'shrink 5 px returns the edges to where they were', [await px(100, 130), await px(99, 130), await px(219, 130), await px(220, 130)]);
  await set('growPx', 10); await set('growSoft', 10);
  await page.click('#bGrow'); await page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const g = [await px(96, 130), await px(92, 130), await px(90, 130), await px(88, 130), await px(84, 130)];
  ok(g[0] === 255 && g[1] > g[2] && g[2] > g[3] && g[3] > 0 && g[4] === 0 && Math.abs(g[2] - 128) < 12, 'soft grow: full inside, half-way at 10 px, gone by 15 px', g);
  // grey levels survive a grow
  await page.evaluate(() => { const d = Datasetup.doc; d.mask.fill(0); for (let y = 100; y < 140; y++) for (let x = 100; x < 140; x++) d.mask[y * d.w + x] = 90; });
  await set('growPx', 3); await set('growSoft', 0);
  await page.click('#bGrow'); await page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  ok(await px(120, 120) === 90 && await px(98, 120) === 90 && await px(96, 120) === 0, 'growing a grey area keeps its grey level', [await px(120, 120), await px(98, 120), await px(96, 120)]);
  await page.keyboard.press('Control+z');

  // ---- blur, threshold, invert
  await page.evaluate(() => { for (const el of document.querySelectorAll('details')) el.open = true; });
  await page.evaluate(() => { const d = Datasetup.doc; d.mask.fill(0); for (let y = 100; y < 200; y++) for (let x = 100; x < 200; x++) d.mask[y * d.w + x] = 255; });
  await set('blurPx', 8); await page.click('#bBlur'); await page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const b = [await px(150, 150), await px(100, 150), await px(90, 150)];
  ok(b[0] === 255 && b[1] > 90 && b[1] < 165 && b[2] < b[1], 'blur softens the edge (about half at the old edge)', b);
  await set('thrLevel', 128); await page.click('#bThr'); await page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const vals = await page.evaluate(() => [...new Set(Datasetup.doc.mask)].sort());
  ok(vals.join() === '0,255', 'threshold leaves only black and white', vals);
  await page.click('#bInvert'); await page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  ok(await px(150, 150) === 0 && await px(10, 10) === 255, 'invert', [await px(150, 150), await px(10, 10)]);
  await page.keyboard.press('Control+z');

  // ---- switching images keeps unsaved edits and history
  const before1 = await page.evaluate(() => ({ undo: Datasetup.doc.undo.length, sum: Datasetup.doc.mask.reduce((a, v) => a + v, 0) }));
  await page.keyboard.press('PageDown');
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel === 'img2.jpg' && Datasetup.doc.bmp);
  s = await st(); ok(s.w === 640 && s.undo === 0 && !s.dirty, 'image 2 opens with an empty mask and no history', s);
  await set('size', 50); await set('soft', 0); await set('grey', 255);
  await drag([[100, 100.5], [200, 100.5]]);
  await page.keyboard.press('PageUp');
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel === 'img1.png' && Datasetup.doc.bmp);
  const after1 = await page.evaluate(() => ({ undo: Datasetup.doc.undo.length, sum: Datasetup.doc.mask.reduce((a, v) => a + v, 0), dirty: Datasetup.doc.stateId !== Datasetup.doc.savedId }));
  ok(after1.undo === before1.undo && after1.sum === before1.sum && after1.dirty, 'back on image 1: unsaved edits and all undo steps are still there', [before1, after1]);
  const u1 = after1.undo; await page.keyboard.press('Control+z');
  ok((await st()).undo === u1 - 1, 'undo still works on image 1 after switching away and back');
  await page.keyboard.press('Control+y');
  const tags = await page.evaluate(() => Datasetup.state.entries.map(e => [...e.row.querySelectorAll('.tag')].map(t => t.textContent).join('+')));
  ok(tags[0] === '• mask' && tags[1] === '• mask' && tags[2] === '', 'file list shows which images are unsaved', tags);

  // ---- many undo steps
  await page.keyboard.press('PageDown'); await page.keyboard.press('PageDown');
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel === 'img3.png' && Datasetup.doc.bmp);
  await set('size', 6);
  for (let i = 0; i < 60; i++) { const [sx, sy] = await toScreen(10 + i * 3 + 0.5, 20.5); await page.mouse.click(sx, sy); }
  ok((await st()).undo === 60, '60 separate strokes give 60 undo steps', (await st()).undo);
  for (let i = 0; i < 60; i++) await page.keyboard.press('Control+z');
  s = await st();
  ok(s.undo === 0 && s.redo === 60 && !s.dirty && await page.evaluate(() => Datasetup.doc.mask.every(v => v === 0)), 'undoing all 60 returns to the untouched mask (no longer unsaved)', s);
  for (let i = 0; i < 60; i++) await page.keyboard.press('Control+y');
  ok((await st()).undo === 60 && await px(10, 20) === 255, 'redoing all 60 restores them');
  // fill transparent areas (image-colour sampling on img3: left half is see-through)
  await page.keyboard.press('g'); await set('fillSrc', 'image'); await set('fillThr', 20); await set('fillTransp', false);
  { const [sx, sy] = await toScreen(30.5, 150.5); await page.mouse.click(sx, sy); }
  await page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  ok(await px(30, 150) === 0, 'with “Fill transparent areas” off, a see-through image area is not filled', await px(30, 150));
  await set('fillTransp', true);
  { const [sx, sy] = await toScreen(30.5, 150.5); await page.mouse.click(sx, sy); }
  await page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  ok(await px(30, 150) === 255 && await px(90, 190) === 255 && await px(110, 150) === 0, 'with it on, the see-through area fills and stops at the opaque half', [await px(30, 150), await px(90, 190), await px(110, 150)]);

  // ---- SAM helper (mock model)
  await page.evaluate(() => document.getElementById('bSamCheck').click());
  await page.waitForFunction(() => document.getElementById('samState').textContent.includes('Connected'));
  ok(true, 'page reaches the SAM helper', await page.evaluate(() => document.getElementById('samState').textContent));
  await page.evaluate(() => { const d = Datasetup.doc; const b = d.mask.slice(); d.mask.fill(0); });
  await set('samInc', 'thing'); await set('samExc', ''); await set('samMode', 'replace'); await set('grey', 255);
  await page.evaluate(() => document.getElementById('bSamText').click()); await page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  ok(await px(100, 100) === 255 && await px(52, 52) === 255 && await px(40, 100) === 0 && await px(152, 100) === 0, 'detect-from-words result lands at the right place and size', [await px(100, 100), await px(52, 52), await px(40, 100), await px(152, 100)]);
  await page.keyboard.press('s');
  { const [sx, sy] = await toScreen(100.5, 100.5); await page.mouse.click(sx, sy, { button: 'right' }); }
  await page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  ok(await px(100, 100) === 0 && await px(100, 130) === 0 && await px(100, 140) === 255, 'SAM right-click removes the object at the clicked point', [await px(100, 100), await px(100, 130), await px(100, 140)]);

  // ---- save, and read the files back
  await page.keyboard.press('PageUp'); await page.keyboard.press('PageUp');
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel === 'img1.png' && Datasetup.doc.bmp);
  await page.keyboard.press('b'); await set('size', 40); await set('soft', 60); await set('grey', 180);
  await drag([[60, 60.5], [300, 200.5]]);
  await page.keyboard.press('Control+s');
  await page.waitForFunction(() => document.getElementById('busy').style.display === 'none' && Datasetup.doc.stateId === Datasetup.doc.savedId);
  const saved = await page.evaluate(async () => {
    const ds = window.__ds, names = []; for await (const [n] of ds.entries()) names.push(n);
    try { for await (const [n] of (await ds.getDirectoryHandle('backups')).entries()) names.push('backups/' + n); } catch (e) {}
    const f = await (await ds.getFileHandle('img1-masklabel.png')).getFile();
    const bytes = new Uint8Array(await f.arrayBuffer());
    const bmp = await createImageBitmap(f, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    const px = g.getImageData(0, 0, bmp.width, bmp.height).data, d = Datasetup.doc; let diff = 0;
    for (let i = 0; i < d.mask.length; i++) if (px[i * 4] !== d.mask[i] || px[i * 4 + 3] !== 255) diff++;
    return { names: names.sort(), w: bmp.width, h: bmp.height, diff, bytes: Array.from(bytes), mask: Array.from(d.mask) };
  });
  ok(saved.w === 400 && saved.h === 300 && saved.diff === 0, 'saved PNG decodes to exactly the edited mask', [saved.w, saved.h, saved.diff]);
  ok(saved.names.includes('backups/img1-masklabel.png') && !saved.names.some(n => /\.bak$/.test(n)) && !saved.names.includes('img2-masklabel.png'), 'the original mask is kept in the backups folder; unsaved image 2 has no file yet', saved.names);
  fs.writeFileSync('saved.png', Buffer.from(saved.bytes)); fs.writeFileSync('mask.json', JSON.stringify(saved.mask));
  s = await st(); ok(!s.dirty && s.undo > 0, 'after saving: not unsaved, history still available', s);
  await page.click('#bSaveAll');
  await page.waitForFunction(() => document.getElementById('busy').style.display === 'none' && [...Datasetup.docs.values()].every(d => d.stateId === d.savedId));
  const names2 = await page.evaluate(async () => { const n = []; for await (const [k] of window.__ds.entries()) n.push(k); return n.sort(); });
  ok(names2.includes('img2-masklabel.png') && names2.includes('img3-masklabel.png'), 'Save all writes the other two masks', names2);

  // ---- reopening the folder reads the saved masks back
  await page.evaluate(async () => { await Datasetup.setDirectory(window.__ds); });
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp && Datasetup.doc.entry.rel === 'img1.png');
  const re = await page.evaluate((m) => { const d = Datasetup.doc; let diff = 0; for (let i = 0; i < m.length; i++) if (d.mask[i] !== m[i]) diff++; return diff; }, saved.mask);
  ok(re === 0, 'reopened mask is identical to what was saved', re);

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
    await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
    const un = await page.evaluate(() => { const d = Datasetup.doc; return { sum: d.mask.reduce((a, v) => a + v, 0), dirty: d.stateId !== d.savedId }; });
    await page.keyboard.press('Control+s'); await page.waitForTimeout(600);
    const back = await page.evaluate(i => Datasetup.state.entries[i].hasMask, info.i);
    ok(un.sum > 0 && un.dirty && back, 'Undo brings the mask back as unsaved, and Save writes the file again', [un, back]);
  }
  await page.evaluate(() => { for (const el of document.querySelectorAll('details')) el.open = el.querySelector('summary').textContent.match(/Brush|Fill|Grow|View/) ? true : false; });
  const [mx, my] = await toScreen(230, 150); await page.mouse.move(mx, my);
  await page.screenshot({ path: 'shot.png' });

  // The ending of mask file names, in a folder the browser opened itself.
  {
    await page.keyboard.press('Control+s'); await page.waitForTimeout(500);
    const files = () => page.evaluate(async () => { const o = []; for await (const [n, h] of window.__ds.entries()) if (h.kind === 'file') o.push(n); return o.sort().join(); });
    const press = async (label) => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); await page.locator('#dlgBtns button', { hasText: label }).first().click(); await page.waitForFunction(() => document.getElementById('dlg').hidden && document.getElementById('busy').style.display === 'none' && Datasetup.doc && Datasetup.doc.bmp); await page.waitForTimeout(200); };
    const was = await files(), n = was.split(',').filter(x => x.includes('-masklabel')).length;
    await page.evaluate(() => Datasetup.setSetting('maskSuffix', '_m')); await press('Move');
    const now = await files(), paired = await page.evaluate(() => Datasetup.state.entries.filter(e => e.hasMask).map(e => e.maskName).join());
    ok(n > 0 && now === was.replace(/-masklabel/g, '_m').split(',').sort().join() && paired.split(',').length === n && !paired.includes('masklabel'), 'changing the ending of mask names renames the folder’s masks there too, and they stay paired', [was, now]);
    await page.evaluate(async () => { await Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => !e.hasMask)); }); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp && !Datasetup.doc.entry.hasMask);
    const stem = await page.evaluate(() => Datasetup.doc.entry.stem);
    await page.click('#bFillAll'); await page.keyboard.press('Control+s'); await page.waitForFunction(() => Datasetup.doc.entry.hasMask); await page.waitForTimeout(300);
    ok((await files()).split(',').includes(stem + '_m.png'), 'and a new mask is written under the new ending', await files());
    await page.evaluate(() => Datasetup.setSetting('maskSuffix', '-masklabel')); await press('Move');
    ok((await files()).split(',').includes(stem + '-masklabel.png') && !(await files()).includes('_m.png'), 'changing it back renames them back');
    // and masks in a folder of their own
    const inDir = (d) => page.evaluate(async (d) => { let h = window.__ds; try { for (const part of d.split('/')) h = await h.getDirectoryHandle(part); } catch (e) { return ''; } const o = []; for await (const [n, x] of h.entries()) if (x.kind === 'file') o.push(n); return o.sort().join(); }, d);
    const masksWere = (await files()).split(',').filter(x => x.includes('-masklabel')).map(x => x.replace('-masklabel', '')).sort().join();
    await page.evaluate(() => Datasetup.setSetting('maskWhere', 'folder')); await press('Move');
    ok(await inDir('masks') === masksWere && !(await files()).includes('masklabel') && await page.evaluate(() => Datasetup.state.entries.filter(e => e.hasMask).length) === masksWere.split(',').length, 'masks can be kept in a folder under the images’ own names there too', await inDir('masks'));
    await page.evaluate(async () => { await Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.hasMask)); }); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp && Datasetup.doc.entry.hasMask);
    const sum = await page.evaluate(() => { let s = 0; for (const v of Datasetup.doc.mask) s += v; return s; }), nm = await page.evaluate(() => Datasetup.doc.entry.maskName);
    await page.click('#bInvert'); await page.keyboard.press('Control+s'); await page.waitForTimeout(500);
    ok(sum > 0 && (await inDir('backups/masks')).split(',').includes(nm), 'a mask there is read, saved, and backed up into the same folder inside the backups', [sum, await inDir('backups/masks')]);
    await page.click('#bInvert'); await page.keyboard.press('Control+s'); await page.waitForTimeout(400);
    await page.evaluate(() => Datasetup.setSetting('maskWhere', 'beside')); await press('Move');
    ok(await inDir('masks') === '' && (await files()).split(',').filter(x => x.includes('-masklabel')).length === masksWere.split(',').length, 'and moved back beside the images');
  }
  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
