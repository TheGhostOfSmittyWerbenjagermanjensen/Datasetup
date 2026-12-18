// SPDX-License-Identifier: MIT
// Erasing from the image: the Inpaint brush and its layer, erasing by selection, the pending picture with compare,
// keep and discard, what is written and what is kept. The server runs with --mock: the stand-in "model" fills what
// is marked with one flat colour.
const { chromium } = require('playwright');
const fs = require('fs'), cp = require('child_process');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/', has = (n) => fs.existsSync(D + n);
// pixels of a picture on disk, through Python (exact, unlike a canvas): [width, height, mode, changed-vs-other, ...]
const cmp = (a, b, box) => JSON.parse(cp.execSync(`python3 -c "
import sys, json
from PIL import Image
import numpy as np
A = Image.open(sys.argv[1]); B = Image.open(sys.argv[2])
a = np.asarray(A.convert('RGB')).astype(int); b = np.asarray(B.convert('RGB')).astype(int)
d = np.abs(a - b).sum(axis=2) > 0
x0, y0, x1, y1 = [int(v) for v in sys.argv[3].split(',')]
inside = d[y0:y1, x0:x1]; far = d.copy(); far[max(0, y0 - 20):y1 + 20, max(0, x0 - 20):x1 + 20] = False
print(json.dumps({'size': list(B.size), 'format': B.format, 'mode': B.mode, 'inside': float(inside.mean()), 'far': int(far.sum()), 'flat': int(len(np.unique(b[y0 + 6:y1 - 6, x0 + 6:x1 - 6].reshape(-1, 3), axis=0)))}))
" "${a}" "${b}" ${box}`).toString());
(async () => {
  fs.copyFileSync(D + '01_jagged.png', 'inp_before.png'); fs.copyFileSync(D + '03_bigger.jpg', 'inp_before3.jpg');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1700, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  let calls = 0; page.on('request', q => { if (q.url().includes('/api/erase?')) calls++; });
  await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const settle = () => page.waitForTimeout(220), idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const scr = (x, y) => page.evaluate(([x, y]) => { const r = document.getElementById('view').getBoundingClientRect(), v = Datasetup.view; return [r.left + v.ox + x * v.scale, r.top + v.oy + y * v.scale]; }, [x, y]);
  const drag = async (a, b, button) => { let [x, y] = await scr(...a); await page.mouse.move(x, y); await page.mouse.down({ button: button || 'left' }); [x, y] = await scr(...b); await page.mouse.move(x, y, { steps: 8 }); await page.mouse.up({ button: button || 'left' }); await settle(); };
  const marked = () => page.evaluate(() => { const d = Datasetup.doc; return d.inp ? d.inp.reduce((a, v) => a + (v ? 1 : 0), 0) : 0; });
  const maskSum = () => page.evaluate(() => Datasetup.doc.mask.reduce((a, v) => a + v, 0));
  const text = (id) => page.evaluate(i => document.getElementById(i).textContent, id);
  const yes = async () => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); await page.click('#dlgBtns .primary'); await settle(); return t; };
  const bar = () => page.evaluate(() => !document.getElementById('inpBar').hidden);
  let r;

  // ---------------- the Inpaint brush and its layer
  ok(await page.evaluate(() => !!document.querySelector('button.tool[data-tool=inpaint]').title && /Ready/.test(document.getElementById('erState').textContent)), 'there is an Inpaint tool, whose bar says erasing is ready', await text('erState'));
  const before = await maskSum(); await page.keyboard.press('i'); await settle();
  ok(await page.evaluate(() => document.getElementById('bInpErase').disabled) && /Paint over what should go/.test(await text('erNote')), 'with nothing marked, Erase is greyed and the bar says how to mark');
  ok(await page.evaluate(() => Datasetup.tool === 'inpaint' && getComputedStyle(document.querySelector('.og[data-for=inpaint]')).display !== 'none'), 'I selects it and shows its options');
  await page.evaluate(() => Datasetup.setSetting('inpSize', 30)); await drag([100, 100], [200, 100]); r = await marked();
  ok(r > 2500 && r < 4500 && await maskSum() === before, 'painting marks a green layer of its own and leaves the mask alone', r);
  ok(await page.evaluate(() => !document.getElementById('bInpErase').disabled) && /green strokes/.test(await text('erNote')), 'Erase then works on the strokes');
  await drag([150, 100], [200, 100], 'right'); ok(await marked() < r, 'right-click takes paint away', await marked());
  await page.click('#bInpClear'); await settle(); ok(await marked() === 0 && await page.evaluate(() => document.getElementById('bInpClear').disabled), 'Clear strokes empties the layer');
  await page.keyboard.press('Control+z'); await settle(); ok(await maskSum() === before, 'the layer is not part of the mask’s undo');

  // ---------------- the brush's size from the wheel, and Undo and Redo for the strokes
  { const size0 = await page.evaluate(() => Datasetup.S.inpSize), brush0 = await page.evaluate(() => Datasetup.S.size); const [wx, wy] = await scr(300, 300); await page.mouse.move(wx, wy);
    await page.keyboard.down('Control'); await page.mouse.wheel(0, -100); await page.keyboard.up('Control'); await settle(); const up1 = await page.evaluate(() => Datasetup.S.inpSize);
    await page.keyboard.down('Alt'); await page.mouse.wheel(0, 100); await page.keyboard.up('Alt'); await settle(); const down1 = await page.evaluate(() => Datasetup.S.inpSize);
    ok(up1 > size0 && down1 < up1 && await page.evaluate(() => Datasetup.S.size) === brush0, 'Ctrl+wheel and Alt+wheel change the Inpaint brush’s size, and leave the mask brush’s alone', [size0, up1, down1]);
    await page.evaluate((v) => Datasetup.setSetting('inpSize', v), size0);
    const m0 = await marked(), dis = () => page.evaluate(() => [document.getElementById('bUndo').disabled, document.getElementById('bRedo').disabled]);
    await drag([300, 300], [360, 300]); const m1 = await marked(); await drag([300, 400], [360, 400]); const m2 = await marked();
    await page.keyboard.press('Control+z'); await settle(); const u1 = await marked(); const b1 = await dis(); await page.keyboard.press('Control+z'); await settle(); const u2 = await marked(); const b2 = await dis();
    ok(m2 > m1 && m1 > m0 && u1 === m1 && u2 === m0 && !b1[0] && !b1[1] && !b2[1], 'Undo takes the strokes back one at a time, and the Undo and Redo buttons follow', [m0, m1, m2, u1, u2, b1, b2]);
    await page.keyboard.press('Control+y'); await settle(); const r1 = await marked(); await page.click('#bRedo'); await settle(); const r2 = await marked();
    ok(r1 === m1 && r2 === m2 && (await dis())[1], 'Redo brings them back, and has nothing left to redo', [r1, r2]);
    await page.click('#bInpClear'); await settle(); const c0 = await marked(); await page.click('#bUndo'); await settle(); const c1 = await marked();
    ok(c0 === 0 && c1 === m2 && await page.evaluate(() => Datasetup.doc.undo.length) === 0, 'Clear strokes can be undone too, and none of this touches the mask’s own history', [c0, c1]);
    await page.click('#bInpClear'); await settle(); }

  // ---------------- a box, a lasso, and strokes from the selection
  { await page.click('#bInpClear').catch(() => {}); await settle(); const at = (x, y) => page.evaluate(([x, y]) => Datasetup.doc.inp[y * Datasetup.doc.w + x], [x, y]);
    await page.click('#bInpBox'); await settle();
    ok(await page.evaluate(() => Datasetup.S.inpShape === 'box' && document.getElementById('bInpBox').classList.contains('on') && document.getElementById('inpSizeRow').style.visibility === 'hidden' && document.getElementById('bInpStraight').style.visibility === 'hidden' && document.getElementById('view').style.cursor === 'crosshair'),
      'Box is chosen on the bar; Size and Straight lines, which are the brush’s, are out of sight');
    const top = await page.evaluate(() => document.getElementById('bInpErase').getBoundingClientRect().left);
    await drag([100, 100], [200, 160]); const n1 = await marked();
    ok(n1 === 100 * 60 && await at(150, 130) === 255 && await at(205, 130) === 0 && await at(150, 165) === 0, 'dragging marks exactly the rectangle', n1);
    await drag([150, 90], [250, 170], 'right'); const n2 = await marked(); ok(n2 === 50 * 60 && await at(175, 130) === 0 && await at(120, 130) === 255, 'with the right button the rectangle is taken away', n2);
    await page.keyboard.press('Control+z'); await settle(); ok(await marked() === n1, 'each box is one step for Undo');
    await page.click('#bInpLasso'); await settle(); { let [x, y] = await scr(300, 300); await page.mouse.move(x, y); await page.mouse.down(); for (const q of [[400, 300], [400, 400], [300, 400]]) { [x, y] = await scr(...q); await page.mouse.move(x, y, { steps: 6 }); } await page.mouse.up(); await settle(); }
    const n3 = await marked() - n1; ok(Math.abs(n3 - 10000) < 500 && await at(350, 350) === 255 && await at(420, 350) === 0, 'a lasso dragged around an area closes and fills it', n3);
    await page.click('#bInpClear'); await settle(); ok(await page.evaluate(() => document.getElementById('bInpFromSel').disabled), 'From selection is greyed out with nothing selected');
    await page.evaluate(() => { Datasetup.setSetting('selMode', 'rect'); Datasetup.setTool('select'); }); await settle(); await drag([50, 50], [150, 120]); await page.evaluate(() => Datasetup.setTool('inpaint')); await settle();
    const before = await page.evaluate(() => [!!Datasetup.doc.sel, document.getElementById('bInpFromSel').disabled]); await page.click('#bInpFromSel'); await settle(); const n4 = await marked();
    ok(before[0] && !before[1] && Math.abs(n4 - 7000) < 300 && await at(100, 85) === 255 && await page.evaluate(() => !!Datasetup.doc.sel), 'with a selection, From selection turns it into strokes and leaves the selection', [before, n4]);
    await page.click('#bUndo'); await settle(); ok(await marked() === 0, 'and that is one step for Undo too');
    await page.click('#bInpBrush'); await settle(); await page.keyboard.press('Escape'); await settle();
    ok(await page.evaluate(() => document.getElementById('inpSizeRow').style.visibility === '' && document.getElementById('view').style.cursor === 'none') && Math.abs(await page.evaluate(() => document.getElementById('bInpErase').getBoundingClientRect().left) - top) < 1, 'back on Brush, its controls return, and the buttons after them never moved');
    r = await page.evaluate(() => ['bInpBrush', 'bInpBox', 'bInpLasso', 'bInpFromSel'].filter(id => !document.getElementById(id).title)); ok(r.length === 0, 'each has a description', r); }

  // ---------------- erasing what the strokes cover
  await drag([120, 120], [220, 120]); await page.click('#bInpErase'); await idle(); await settle();
  ok(calls === 1 && await bar() && await marked() === 0 && !fs.readFileSync(D + '01_jagged.png').equals(Buffer.alloc(0)) && fs.readFileSync(D + '01_jagged.png').equals(fs.readFileSync('inp_before.png')), 'Erase shows the result with a bar to keep or discard it; nothing is written and the strokes are used up');
  r = await page.evaluate(() => { const d = Datasetup.doc, p = Datasetup.inpPending; return [p && p.n, d.bmp !== p.orig, d.bmp.width]; }); ok(r[0] === 1 && r[1], 'the image on screen is the erased one', r);
  const peek = await page.locator('#bInpPeek').boundingBox(); await page.mouse.move(peek.x + 5, peek.y + 5); await page.mouse.down();
  ok(await page.evaluate(() => Datasetup.doc.bmp === Datasetup.inpPending.orig), 'holding the compare button shows it as it was'); await page.mouse.up();
  ok(await page.evaluate(() => Datasetup.doc.bmp !== Datasetup.inpPending.orig), 'and letting go shows the erased one again');
  await page.keyboard.press('d'); await settle(); ok(await page.evaluate(() => Datasetup.doc.entry.rel.startsWith('01_')) && /Keep or discard/.test(await text('toast')), 'another image cannot be opened until it is kept or discarded', await text('toast'));
  await page.click('#bInpDiscard'); await settle();
  ok(!(await bar()) && await page.evaluate(() => Datasetup.inpPending === null && !!Datasetup.doc.bmp) && fs.readFileSync(D + '01_jagged.png').equals(fs.readFileSync('inp_before.png')), 'Discard puts the image back and writes nothing');

  // ---------------- keeping it: a PNG stays a PNG, and the original is kept
  await drag([120, 120], [220, 120]); await page.click('#bInpErase'); await idle(); await settle();
  await drag([130, 150], [220, 150]); await page.click('#bInpErase'); await idle(); await settle();
  ok(calls === 3 && await page.evaluate(() => Datasetup.inpPending.n) === 2 && /Erase more/.test(await text('bInpErase')), 'more can be erased on top before anything is written');
  await page.click('#bInpKeep'); r = await yes(); await idle(); await settle();
  ok(/Write the erased picture as 01_jagged\.png\?/.test(r) && /kept in the folder “backups”, unless a copy is there already/.test(r), 'Keep asks first and says where the original goes', r);
  ok(has('backups/01_jagged.png') && fs.readFileSync(D + 'backups/01_jagged.png').equals(fs.readFileSync('inp_before.png')) && !(await bar()), 'the image as it was is in the backups folder');
  r = cmp('inp_before.png', D + '01_jagged.png', '105,105,235,165');
  ok(r.format === 'PNG' && r.size.join() === '600,600' && r.inside > 0.9 && r.far === 0 && r.flat <= 8, 'the file now has the marked place filled in, and nothing far from the marks has changed', r);
  ok(await page.evaluate(() => Datasetup.doc.entry.name === '01_jagged.png' && Datasetup.doc.entry.hasMask) && has('01_jagged-masklabel.png'), 'the image keeps its name, its mask and its place in the list');

  // ---------------- by selection; a JPEG becomes a PNG
  await page.locator('#list .row').nth(2).click(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel.startsWith('03_') && Datasetup.doc.bmp); await settle();
  await page.evaluate(() => { const d = Datasetup.doc; Datasetup.addShape(d, { kind: 'rect', x0: 50, y0: 60, x1: 150, y1: 120 }, false); }); await settle();
  ok(/selection will be erased/.test(await text('erNote')), 'with no strokes, the selection is what gets erased', await text('erNote'));
  await page.keyboard.press('v'); await settle(); await page.keyboard.press('Shift+I'); await idle(); await settle(); ok(await bar() && calls === 4, 'Shift+I erases from any tool, so a selection can be erased without leaving Select', calls); await page.click('#bInpDiscard'); await settle(); await page.keyboard.press('i'); await settle();
  const dims = await page.evaluate(() => { const d = Datasetup.doc; return [d.w, d.h, d.iw, d.ih]; });
  await page.click('#bInpErase'); await idle(); await settle(); await page.click('#bInpKeep'); r = await yes(); await idle(); await settle();
  ok(/as 03_bigger\.png, in place of 03_bigger\.jpg/.test(r), 'for a JPEG, Keep says the picture becomes a PNG in its place', r);
  ok(has('03_bigger.png') && !has('03_bigger.jpg') && fs.readFileSync(D + 'backups/03_bigger.jpg').equals(fs.readFileSync('inp_before3.jpg')), 'the PNG takes the JPEG’s place and the JPEG is in the backups folder');
  const k = dims[2] / dims[0]; r = cmp('inp_before3.jpg', D + '03_bigger.png', [50, 60, 150, 120].map(v => Math.round(v * k)).join(','));
  ok(r.format === 'PNG' && r.size.join() === dims.slice(2).join() && r.inside > 0.9 && r.far === 0, 'what was selected is filled in, at the image’s full size, and the rest is the same picture', r);
  r = await page.evaluate(() => { const e = Datasetup.doc.entry; return [e.name, e.rel, Datasetup.state.entries.filter(x => x.rel.startsWith('03_')).length, Datasetup.docs.has(e.rel), document.querySelectorAll('#list .row')[2].querySelector('.nm').textContent, [...Datasetup.picked]]; });
  ok(r[0] === '03_bigger.png' && r[1] === '03_bigger.png' && r[2] === 1 && r[3] && r[4] === '03_bigger.png' && r[5].join() === '03_bigger.png', 'the list, the open image and what is remembered about it follow the new name', r);
  await page.evaluate(() => Datasetup.applyPure(Datasetup.doc, (m) => m.map(v => 255 - v), false)); await page.keyboard.press('Control+s'); await page.waitForFunction(() => Datasetup.doc.stateId === Datasetup.doc.savedId); await idle(); await settle(); ok(has('03_bigger-masklabel.png'), 'and its mask can be saved as before');
  await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); r = await page.evaluate(() => Datasetup.state.entries.map(e => e.rel));
  ok(r.includes('03_bigger.png') && !r.some(x => /backups|\.jpg$/.test(x) && x.startsWith('03')), 'after a reload the folder lists the PNG once', r);

  // ---------------- nothing marked, backups off, and the server
  await page.evaluate(() => Datasetup.selectNone()); await settle(); ok(await page.evaluate(() => document.getElementById('bInpErase').disabled), 'with nothing marked there is nothing to erase');
  await page.evaluate(() => Datasetup.setSetting('backup', false)); await page.keyboard.press('i'); await drag([40, 40], [80, 40]); await page.click('#bInpErase'); await idle(); await settle(); await page.click('#bInpKeep'); r = await yes(); await idle(); await settle();
  ok(/Backups are switched off, so the image as it is now will be gone/.test(r), 'with backups off, Keep says the present image will be gone', r);
  r = await page.evaluate(async () => { const q = await fetch('/api/replace?rel=01_jagged.png', { method: 'POST', headers: { 'X-MS-Token': MS_SERVER.token }, body: 'not a png' }); return [q.status, await q.text()]; }); ok(r[0] === 400 && /must be a PNG/.test(r[1]), 'the server only puts a PNG in an image’s place', r);
  r = await page.evaluate(() => ['bInpErase', 'bInpClear', 'bInpKeep', 'bInpDiscard', 'bInpPeek', 'bErSetup'].filter(id => !document.getElementById(id).title).concat([...document.querySelectorAll('[data-k=inpSize], [data-k=inpGrow]')].filter(el => !(el.title || (el.closest('label') || el).title)).map(el => el.dataset.k))); ok(r.length === 0, 'every control has a description', r);

  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  await browser.close(); process.exit(fails ? 1 : 0);
})();
