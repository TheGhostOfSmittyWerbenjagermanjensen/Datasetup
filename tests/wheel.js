// SPDX-License-Identifier: MIT
// The action wheel: hold Q at the pointer, move towards an action, let go. Layers, amounts, and the editor.
const { chromium } = require('playwright');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1800, height: 1000 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp);
  const idle = async () => { await page.waitForFunction(() => document.getElementById('busy').style.display === 'none'); await page.waitForTimeout(120); };
  const count = () => page.evaluate(() => MaskStudio.doc.mask.reduce((a, v) => a + (v >= 128 ? 1 : 0), 0));
  const undoN = () => page.evaluate(() => MaskStudio.doc.undo.length);
  const st = () => page.evaluate(() => { const w = MaskStudio.wheel; return { open: document.getElementById('wheel').classList.contains('on'), pick: w ? w.pick : null, layer: w ? w.layer : null, sticky: w ? w.sticky : null,
    on: (document.querySelector('.wslot.on span') || {}).textContent || '', mid: document.getElementById('wheelMid').textContent, slots: [...document.querySelectorAll('.wslot span')].map(s => s.textContent) }; });
  const X = 900, Y = 500;                                   // where the wheel is opened
  const hold = async () => { await page.mouse.move(X, Y); await page.keyboard.down('q'); await page.waitForTimeout(300); };
  const aim = async (dx, dy) => { await page.mouse.move(X + dx, Y + dy, { steps: 4 }); await page.waitForTimeout(60); };
  const release = async () => { await page.keyboard.up('q'); await idle(); };

  ok(await page.evaluate(() => MaskStudio.keyOf('wheel') === 'q' && MaskStudio.keyOf('view.peek') === 'c'), 'Q is the action wheel by default, and show/hide moved to C');

  // ---------------- hold, aim, release
  await hold();
  let s = await st();
  ok(s.open && s.pick === -1 && s.slots.join('|') === 'Grow|Smooth|Fill holes|Specks|Shrink|Erase in sel.|Undo|Invert sel.', 'holding Q opens the wheel at the pointer with the first layer', s.slots);
  await aim(0, -110); s = await st();
  ok(s.pick === 0 && s.on === 'Grow' && /Grow4 px/.test(s.mid), 'moving up highlights Grow and the centre shows its amount', s.mid);
  await page.mouse.wheel(0, -100); await page.mouse.wheel(0, -100); s = await st();
  ok(/6 px/.test(s.mid) && await page.evaluate(() => MaskStudio.S.growPx) === 6, 'the mouse wheel changes the amount of the highlighted action', s.mid);
  const c0 = await count(), u0 = await undoN();
  await release(); s = await st();
  ok(!s.open && await count() > c0 && await undoN() === u0 + 1, 'letting go runs it: the mask grew, as one undo step', [c0, await count()]);
  await hold(); await aim(-110, 0); s = await st(); const onUndo = s.on; await release();
  ok(onUndo === 'Undo' && await count() === c0, 'moving left and letting go runs Undo', [onUndo, await count()]);

  // ---------------- cancelling
  await hold(); await release();
  ok(!(await st()).open && await undoN() === u0, 'letting go in the centre after holding cancels');
  await hold(); await aim(110, 0); await page.keyboard.press('Escape'); const closed = !(await st()).open; await release();
  ok(closed && await undoN() === u0 && await count() === c0, 'Esc cancels even with an action highlighted');
  await hold(); await aim(0, 110); await page.keyboard.press('b'); await page.keyboard.press('Control+z'); s = await st(); await page.keyboard.press('Escape'); await page.keyboard.up('q');
  ok(s.open && await page.evaluate(() => MaskStudio.tool) === 'brush' && await count() === c0, 'other keys do nothing while the wheel is open');

  // ---------------- a quick tap keeps it open for a click
  await page.mouse.move(X, Y); await page.keyboard.down('q'); await page.waitForTimeout(40); await page.keyboard.up('q'); await page.waitForTimeout(100);
  s = await st();
  ok(s.open && s.sticky === true && /click an action/.test(s.mid), 'a quick tap leaves the wheel open', s.mid);
  await page.click('.wslot[data-i="4"]'); await idle();
  ok(!(await st()).open && await count() < c0, 'clicking Shrink on it runs Shrink', [c0, await count()]);
  await page.keyboard.press('Control+z'); await idle();
  await page.mouse.move(X, Y); await page.keyboard.down('q'); await page.waitForTimeout(40); await page.keyboard.up('q'); await page.waitForTimeout(100);
  await page.mouse.click(X + 400, Y + 300); await page.waitForTimeout(100);
  ok(!(await st()).open && await count() === c0, 'clicking outside it closes it and paints nothing');

  // ---------------- layers
  await hold(); await page.keyboard.press('f'); s = await st();
  ok(s.layer === 1 && s.slots[0] === 'Copy mask' && /Layer 2 of 2/.test(s.mid), 'F moves to the next layer while Q is held', s.slots);
  await page.keyboard.press('d'); const viaD = (await st()).layer; await page.keyboard.press('Tab'); const viaTab = (await st()).layer;
  const hint = await page.evaluate(() => document.getElementById('wheelHint').textContent);
  ok(viaD === 0 && viaTab === 0 && /D \/ F or right-click/.test(hint), 'D moves back; Tab no longer changes layer; the hint names the keys', hint);
  await page.keyboard.press('f');
  await page.mouse.wheel(0, 100); const back0 = (await st()).layer; await page.mouse.wheel(0, 100); const back1 = (await st()).layer;
  ok(back0 === 0 && back1 === 1, 'the mouse wheel in the centre moves between layers', [back0, back1]);
  await aim(-80, 80); s = await st(); const inv0 = await count();
  await release();
  ok(s.on === 'Invert mask' && await count() !== inv0, 'an action on the second layer runs (Invert the whole mask)', [inv0, await count()]);
  await page.keyboard.press('Control+z'); await idle();
  await hold(); await page.keyboard.press('2'); const byNum = (await st()).layer; await page.keyboard.press('Escape'); await page.keyboard.up('q');
  ok(byNum === 1, 'a number key jumps to that layer');

  // ---------------- typing is not disturbed
  await page.click('#fText'); await page.keyboard.type('quiq');
  ok(!(await st()).open && await page.inputValue('#fText') === 'quiq', 'typing q in a text field types it');
  await page.fill('#fText', ''); await page.evaluate(() => document.activeElement.blur());

  // ---------------- the editor
  await page.click('#bKeys'); await page.click('#bWheelEdit'); await page.waitForTimeout(150);
  let ed = await page.evaluate(() => ({ open: !document.getElementById('popWheel').hidden, layers: document.querySelectorAll('.wlayer').length, selects: document.querySelectorAll('.wgrid select').length,
    top: document.querySelector('.wgrid select[data-layer="0"][data-pos="0"]').value, order: [...document.querySelectorAll('.wlayer')[0].querySelectorAll('select')].map(e => e.dataset.pos).join('') }));
  ok(ed.open && ed.layers === 2 && ed.selects === 16 && ed.top === 'grow' && ed.order === '70162543', 'the editor shows each layer as a grid laid out like the wheel', ed);
  await page.selectOption('.wgrid select[data-layer="0"][data-pos="0"]', 'mask.fill');
  await page.selectOption('.wgrid select[data-layer="0"][data-pos="2"]', '');
  await page.click('#bWheelAdd'); await page.waitForTimeout(100);
  await page.selectOption('.wgrid select[data-layer="2"][data-pos="4"]', 'tool.pan');
  await page.keyboard.press('Escape');
  await hold(); s = await st();
  ok(s.slots[0] === 'Fill mask' && s.slots[2] === '·' && /Layer 1 of 3/.test(s.mid), 'the wheel shows the new choices: a changed place, an empty place, a third layer', [s.slots, s.mid]);
  await aim(110, 0); const emptyPick = (await st()).pick; await aim(0, -110); await release();
  ok(emptyPick === -1 && await count() === 600 * 600, 'an empty place cannot be chosen; the changed place runs its new action (Fill the whole mask)', [emptyPick, await count()]);
  await page.keyboard.press('Control+z'); await idle();
  await hold(); await page.keyboard.press('3'); await aim(0, 110); await release();
  ok(await page.evaluate(() => MaskStudio.tool) === 'pan', 'the third layer works (Pan tool)');
  await page.keyboard.press('b');
  await page.reload(); await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp);
  ok(await page.evaluate(() => MaskStudio.S.wheel.length === 3 && MaskStudio.S.wheel[0][0] === 'mask.fill'), 'the wheel is remembered after a reload');
  await page.click('#bKeys'); await page.click('#bWheelEdit'); await page.waitForTimeout(150);
  await page.click('.wlayer:nth-child(3) .head button'); await page.waitForTimeout(100);
  const after = await page.evaluate(() => document.querySelectorAll('.wlayer').length);
  await page.click('#bWheelReset'); await page.waitForTimeout(100);
  ed = await page.evaluate(() => ({ layers: document.querySelectorAll('.wlayer').length, top: document.querySelector('.wgrid select[data-layer="0"][data-pos="0"]').value }));
  ok(after === 2 && ed.layers === 2 && ed.top === 'grow', 'a layer can be removed, and Reset puts the original wheel back', [after, ed]);
  // the two layer keys can be changed, and only apply while the wheel is open
  let lk = await page.evaluate(() => [document.getElementById('bWheelPrev').textContent, document.getElementById('bWheelNext').textContent]);
  await page.click('#bWheelNext'); const waiting = await page.textContent('#bWheelNext'); await page.keyboard.press('r');
  await page.click('#bWheelPrev'); await page.keyboard.press('q'); const refused = await page.textContent('#bWheelPrev');
  await page.click('#bWheelPrev'); await page.keyboard.press('e');
  const set = await page.evaluate(() => [MaskStudio.S.wheelPrev, MaskStudio.S.wheelNext, MaskStudio.tool]);
  ok(lk.join() === 'D,F' && /Press a key/.test(waiting) && refused === 'D' && set.join() === 'e,r,brush', 'the layer keys start as D and F and can be changed (the key that opens the wheel is refused)', [lk, refused, set]);
  await page.keyboard.press('Escape');
  await hold(); await page.keyboard.press('r'); const l1 = (await st()).layer; await page.keyboard.press('f'); const l2 = (await st()).layer; await page.keyboard.press('e'); const l3 = (await st()).layer;
  await page.keyboard.press('Escape'); await page.keyboard.up('q');
  ok(l1 === 1 && l2 === 1 && l3 === 0 && await page.evaluate(() => MaskStudio.tool) === 'brush', 'the new keys change layer, the old ones no longer do, and the Eraser key did not switch tool', [l1, l2, l3]);
  await page.click('#bKeys'); await page.click('#bWheelEdit'); await page.waitForTimeout(150);
  await page.click('#bWheelReset'); await page.waitForTimeout(100);
  lk = await page.evaluate(() => [MaskStudio.S.wheelPrev, MaskStudio.S.wheelNext]);
  ok(lk.join() === 'd,f', 'Reset puts D and F back', lk);
  const tips = await page.evaluate(() => [...document.querySelectorAll('#popWheel button, #popWheel select, #bWheelEdit')].filter(e => !e.title).length);
  ok(tips === 0, 'every control of the editor has a description', tips);
  await page.keyboard.press('Escape');

  // ---------------- near the edge of the window the wheel stays on screen
  await page.mouse.move(5, 995); await page.keyboard.down('q'); await page.waitForTimeout(120);
  const box = await page.evaluate(() => { const r = document.getElementById('wheelRing').getBoundingClientRect(); return [r.left >= 0, r.bottom <= innerHeight]; });
  await page.mouse.move(700, 500); await page.waitForTimeout(300); await page.screenshot({ path: 'shot_wheel.png' });
  await page.keyboard.press('Escape'); await page.keyboard.up('q');
  ok(box[0] && box[1], 'opened at the corner of the window, the whole wheel is still on screen', box);

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
