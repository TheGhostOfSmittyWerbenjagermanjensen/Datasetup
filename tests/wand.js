// SPDX-License-Identifier: MIT
const { chromium } = require('playwright');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1800, height: 1000 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp);
  const idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const scr = (x, y) => page.evaluate(([x, y]) => { const r = document.getElementById('view').getBoundingClientRect(), v = MaskStudio.view; return [r.left + v.ox + x * v.scale, r.top + v.oy + y * v.scale]; }, [x, y]);
  const at = (x, y) => page.evaluate(([x, y]) => { const d = MaskStudio.doc; return d.mask[y * d.w + x]; }, [x, y]);
  const set = (o) => page.evaluate(o => { for (const k in o) MaskStudio.setSetting(k, o[k]); }, o);
  const click = async (x, y, o = {}) => { const [sx, sy] = await scr(x, y); if (o.shift) await page.keyboard.down('Shift'); await page.mouse.click(sx, sy, o); if (o.shift) await page.keyboard.up('Shift'); await idle(); };
  const drag = async (a, b) => { let [x, y] = await scr(...a); await page.mouse.move(x, y); await page.mouse.down(); [x, y] = await scr(...b); await page.mouse.move(x, y, { steps: 8 }); await page.mouse.up(); };
  const undoN = () => page.evaluate(() => MaskStudio.doc.undo.length);
  const count = () => page.evaluate(() => MaskStudio.doc.mask.reduce((a, v) => a + (v >= 128 ? 1 : 0), 0));
  const reset = () => page.evaluate(() => { const d = MaskStudio.doc; d.mask.fill(0); if (d.manual) d.manual.fill(0); d.samQ = null; MaskStudio.selectNone(); });
  await set({ samConnected: false, samGap: 0, samHoles: false, samStop: 'off', samMode: 'add', grey: 255, strength: 100, blend: 'normal' });

  // ---------------- SAM: more points for the same object (the stand-in model draws a 200 px disc per "this" point)
  await reset(); await page.keyboard.press('s');
  await click(200.5, 300.5);
  const one = await count(), u1 = await undoN();
  await click(380.5, 300.5, { shift: true });
  let r = { two: await count(), undo: await undoN(), left: await at(120, 300), right: await at(460, 300), pts: await page.evaluate(() => MaskStudio.doc.samQ.pts.length) };
  ok(r.two > one * 1.5 && r.left === 255 && r.right === 255 && r.pts === 2, 'Shift-click sends both points in one query: the result covers both', { one, ...r });
  ok(r.undo === u1, 'the refined answer replaces the first one (still one undo step, not two)', [u1, r.undo]);
  await click(200.5, 300.5, { shift: true, button: 'right' });
  r = { n: await count(), left: await at(200, 300), right: await at(440, 300), undo: await undoN(), pts: await page.evaluate(() => MaskStudio.doc.samQ.pts.map(p => p.l).join('')) };
  ok(r.left === 0 && r.right === 255 && r.pts === '110' && r.undo === u1, 'Shift+right-click adds a "not this" point: that part is left out of the same answer', r);
  await page.keyboard.press('Control+z'); await idle();          // the same again with Ctrl+Shift-click (Firefox opens its own menu on Shift+right-click)
  await click(200.5, 300.5); await click(380.5, 300.5, { shift: true });
  await page.keyboard.down('Control'); await click(200.5, 300.5, { shift: true }); await page.keyboard.up('Control');
  r = { left: await at(200, 300), right: await at(440, 300), pts: await page.evaluate(() => MaskStudio.doc.samQ.pts.map(p => p.l).join('')) };
  ok(r.left === 0 && r.right === 255 && r.pts === '110', 'Ctrl+Shift-click adds a "not this" point in the same way', r);
  await page.keyboard.press('Control+z');
  ok(await count() === 0, 'one Undo removes the whole refined result');
  await click(200.5, 300.5); await click(430.5, 300.5);
  ok(await undoN() === u1 + 1 && await page.evaluate(() => MaskStudio.doc.samQ.pts.length) === 1, 'a plain click (no Shift) starts a new, separate query');

  // ---------------- walls: only mask painted by hand, so earlier SAM results do not block later clicks
  await reset(); await set({ samStop: 'manual' });
  await click(200.5, 300.5);                                               // a SAM result: disc 100..300
  const afterFirst = await count();
  await click(290.5, 300.5);                                               // a second click whose disc (190..390) overlaps the first
  r = { n: await count(), beyond: await at(370, 300) };
  ok(r.beyond === 255 && r.n > afterFirst, 'Stop at "Mask I painted": a follow-up SAM click grows past the earlier SAM result instead of being walled in by it', r);
  // a hand-painted line is a wall in "Mask I painted"
  await reset(); await set({ samStop: 'manual', size: 6, soft: 0 }); await page.keyboard.press('b');
  await drag([300, 100], [300, 500]);                                      // a vertical line at x = 300
  const manualPixels = await page.evaluate(() => MaskStudio.doc.manual.reduce((a, v) => a + v, 0));
  await page.keyboard.press('s'); await click(250.5, 300.5);               // disc 150..350 would cross the line
  r = { leftOfLine: await at(240, 300), rightOfLine: await at(330, 300), manualPixels };
  ok(r.leftOfLine === 255 && r.rightOfLine === 0 && manualPixels > 1000, 'a line painted with the brush stops SAM click', r);
  await click(350.5, 300.5);                                               // now click the other side
  ok(await at(380, 300) === 255 && await at(330, 300) === 255, 'clicking the other side fills that side, up to the same line');
  // erasing the line removes the wall; undoing the erase brings it back
  await reset(); await page.keyboard.press('b'); await drag([300, 100], [300, 500]);
  await page.keyboard.press('e'); await set({ size: 20 }); await drag([300, 90], [300, 510]);
  await page.keyboard.press('s'); await click(250.5, 300.5);
  ok(await at(330, 300) === 255, 'after erasing the line, SAM click is no longer stopped there');
  await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z');     // undo the SAM click, undo the erase
  await click(250.5, 300.5);
  ok(await at(330, 300) === 0 && await at(240, 300) === 255, 'undoing the erase restores the wall (hand-painted marks are part of undo)', [await at(240, 300), await at(330, 300)]);
  // a panel action on a SAM result does not turn it into a wall
  await reset(); await click(200.5, 300.5); await set({ growPx: 4, growSoft: 0 });
  await page.evaluate(() => document.getElementById('bGrow').click()); await idle();
  await click(300.5, 300.5);
  ok(await at(390, 300) === 255, 'growing a SAM result does not make it a wall for the next click');
  await set({ samStop: 'off' });

  // ---------------- fuzzy fill: image colours, stop at mask, live threshold
  // image 1 is random noise, so make a test picture with flat regions: go to a generated one
  await page.evaluate(async () => {
    const d = MaskStudio.doc, c = new OffscreenCanvas(d.w, d.h), g = c.getContext('2d');
    g.fillStyle = 'rgb(100,100,100)'; g.fillRect(0, 0, d.w, d.h);
    g.fillStyle = 'rgb(130,130,130)'; g.fillRect(100, 100, 400, 400);       // 30 levels lighter
    g.fillStyle = 'rgb(160,160,160)'; g.fillRect(200, 200, 200, 200);       // 30 lighter again
    d.rgba = g.getImageData(0, 0, d.w, d.h).data;                           // what Fill samples
    d.mask.fill(0); if (d.manual) d.manual.fill(0); });
  await page.keyboard.press('g'); await set({ fillSrc: 'image', fillThr: 10, fillContig: true, fillFeather: 0, fillStop: false, fillTransp: true });
  await click(300.5, 300.5);
  const inner = await count(), uf = await undoN();
  ok(Math.abs(inner - 40000) < 400, 'fuzzy fill at threshold 10 covers only the inner square (40,000 px)', inner);
  await set({ fillThr: 40 }); await idle(); await page.waitForTimeout(250); await idle();
  const mid = await count();
  ok(Math.abs(mid - 160000) < 800 && await undoN() === uf, 'raising Threshold to 40 right after re-does the same fill: it now reaches the middle square, still one undo step', [mid, await undoN(), uf]);
  await set({ fillThr: 70 }); await page.waitForTimeout(250); await idle();
  ok(await count() === 360000, 'at 70 it covers the whole picture', await count());
  await set({ fillThr: 10 }); await page.waitForTimeout(250); await idle();
  ok(Math.abs(await count() - 40000) < 400, 'lowering it again shrinks the fill back', await count());
  // focused number field + wheel adjusts the last fill too
  const num = page.locator('#opts .og.on input[type=number][data-k="fillThr"]'); await num.focus(); await num.hover();
  for (let i = 0; i < 25; i++) await page.mouse.wheel(0, -100);
  await page.waitForTimeout(300); await idle();
  ok(await page.evaluate(() => MaskStudio.S.fillThr) === 35 && Math.abs(await count() - 160000) < 800, 'scrolling the focused Threshold field (10 → 35) grows the fill live', [await page.evaluate(() => MaskStudio.S.fillThr), await count()]);
  await page.evaluate(() => document.activeElement.blur());
  // once something else has been done, changing the threshold no longer touches the old fill
  await page.keyboard.press('b'); await set({ size: 10 }); await drag([20, 20], [40, 20]); await page.keyboard.press('g');
  const frozen = await count(); await set({ fillThr: 70 }); await page.waitForTimeout(250); await idle();
  ok(await count() === frozen, 'after another edit, changing Threshold leaves the earlier fill alone', [frozen, await count()]);
  // stop at existing mask
  await page.evaluate(() => { const d = MaskStudio.doc; d.mask.fill(0); for (let y = 0; y < d.h; y++) { d.mask[y * d.w + 300] = 255; d.mask[y * d.w + 301] = 255; } });
  await set({ fillThr: 10, fillStop: true }); await click(250.5, 300.5);
  r = { left: await at(250, 300), right: await at(350, 300) };
  ok(r.left === 255 && r.right === 0, 'with "Stop at existing mask", a fuzzy fill does not pass a painted line', r);
  await page.keyboard.press('Control+z'); await set({ fillStop: false }); await click(250.5, 300.5);
  ok(await at(350, 300) === 255, 'without it, the same fill runs through the line');
  r = await page.evaluate(() => { const missing = []; document.querySelectorAll('button, [data-k], #fText, #fKind').forEach(el => { if (el.closest('#keyList, #dlg')) return; const t = el.title || (el.closest('.c') || {}).title; if (!t) missing.push(el.id || el.dataset.k); }); return missing; });
  ok(r.length === 0, 'every control has a description', r);
  // ---------------- SAM click follows Result: Subtract takes away, and a right-click then adds
  await reset(); await page.keyboard.press('Escape');
  await set({ samConnected: false, samGap: 0, samHoles: false, samStop: 'off', samMode: 'add' });
  await page.evaluate(() => MaskStudio.doc.mask.fill(255));
  await set({ samMode: 'subtract' }); await page.keyboard.press('s'); await click(300.5, 300.5);
  r = { centre: await at(300, 300), far: await at(550, 550) };
  ok(r.centre === 0 && r.far === 255, 'with Result set to Subtract, a SAM click removes what it finds', r);
  await click(300.5, 300.5, { button: 'right' });
  ok(await at(300, 300) === 255, 'and a right-click then does the opposite: it adds', await at(300, 300));
  await page.evaluate(() => MaskStudio.doc.mask.fill(255)); await set({ samStop: 'all' }); await click(300.5, 300.5);
  ok(await at(300, 300) === 0 && await at(550, 550) === 255, 'Subtract still works with Stop at: Any existing mask (the mask being removed is not a wall)', [await at(300, 300), await at(550, 550)]);
  await page.evaluate(() => MaskStudio.doc.mask.fill(255)); await set({ samStop: 'off', samMode: 'intersect' }); await click(300.5, 300.5);
  ok(await at(300, 300) === 255 && await at(550, 550) === 0, 'Keep only overlap leaves just what SAM found', [await at(300, 300), await at(550, 550)]);
  await page.evaluate(() => MaskStudio.doc.mask.fill(0)); await set({ samMode: 'subtract' }); await click(300.5, 300.5);
  ok(await count() === 0 && /nothing to take away/.test(await page.evaluate(() => document.getElementById('toast').textContent)), 'subtracting where nothing is masked changes nothing and says so');
  // the reported case: select an area by clicking it, then SAM click with Subtract to take part of it away
  await page.evaluate(() => { const d = MaskStudio.doc, W = d.w; d.mask.fill(0); for (let y = 100; y < 500; y++) for (let x = 100; x < 500; x++) d.mask[y * W + x] = 255; for (let y = 520; y < 580; y++) for (let x = 520; x < 580; x++) d.mask[y * W + x] = 255; });
  await set({ selMode: 'objects', samMode: 'subtract' }); await page.keyboard.press('v'); await click(120.5, 120.5);
  await page.keyboard.press('s'); await click(300.5, 300.5);
  r = await page.evaluate(() => { const d = MaskStudio.doc, W = d.w, c = d.sel && d.sel.cov; return { centre: d.mask[300 * W + 300], corner: d.mask[110 * W + 110], other: d.mask[550 * W + 550], selCentre: c ? c[300 * W + 300] : null, selCorner: c ? c[110 * W + 110] : null }; });
  ok(r.centre === 0 && r.corner === 255 && r.other === 255, 'an area selected by clicking it can have part removed by a SAM click set to Subtract', r);
  ok(r.selCentre === 0 && r.selCorner === 255, 'what was removed is no longer part of the selection; the rest still is', r);
  await page.keyboard.press('Escape'); await set({ samMode: 'add', selMode: 'rect' });

  // ---------------- a border painted across mask that is already there is still a wall ("Mask I painted")
  await reset(); await page.keyboard.press('Escape');
  await set({ samConnected: false, samGap: 0, samHoles: false, samStop: 'manual', samMode: 'add', grey: 255, strength: 100, blend: 'normal', size: 20, soft: 0 });
  await page.evaluate(() => { const d = MaskStudio.doc; for (let y = 200; y < 400; y++) for (let x = 313; x < 330; x++) d.mask[y * d.w + x] = 255;      // earlier mask, right of where the border goes
    for (let y = 200; y < 400; y++) for (let x = 290; x < 311; x++) d.mask[y * d.w + x] = 255; });                                                   // and under the border itself
  await page.keyboard.press('b'); await drag([300, 100], [300, 500]);
  const marked = await page.evaluate(() => { const d = MaskStudio.doc; return [d.manual[300 * d.w + 300], d.manual[150 * d.w + 300], d.manual[300 * d.w + 320]]; });
  ok(marked.join() === '1,1,0', 'painting over existing mask marks it as painted; mask beside the stroke is not', marked);
  await page.keyboard.press('s'); await click(250, 300, { button: 'right' });                  // remove what SAM finds left of the border
  r = { left: await at(270, 300), right: await at(320, 300), wall: await at(300, 300) };
  ok(r.left === 0 && r.right === 255 && r.wall === 255, 'SAM click stops at that border and leaves the mask beyond it alone', r);
  await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z'); await idle();
  const back = await page.evaluate(() => { const d = MaskStudio.doc; return [d.manual[150 * d.w + 300], d.mask[150 * d.w + 300]]; });
  ok(back.join() === '0,0', 'undoing the stroke takes its painted mark away with it', back);

  // ---------------- Fill up to the mask: one click fills an enclosed area with no faint seam
  const ring = () => page.evaluate(() => { const d = MaskStudio.doc, W = d.w, H = d.h, hard = new Uint8Array(W * H); MaskStudio.selectNone(); if (d.manual) d.manual.fill(0);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = Math.hypot(x - 300, y - 300); if (q >= 150 && q <= 200) hard[y * W + x] = 255; }
    const soft = MaskStudio.gaussBlur(hard, W, H, 6); d.mask.set(soft);
    for (const [x, y] of [[300, 143], [457, 300], [300, 455], [160, 300]]) d.mask[y * W + x] = 0;      // stray holes just inside the border
    window.RING = d.mask.slice(); });
  const ringStats = () => page.evaluate(() => { const d = MaskStudio.doc, W = d.w, m = d.mask; let low = 0, outer = 0, dark = 0; for (let y = 0; y < d.h; y++) for (let x = 0; x < W; x++) { const q = Math.hypot(x - 300, y - 300), i = y * W + x;
    if (q < 165 && m[i] < 255) low++; if (q > 180 && m[i] !== RING[i]) outer++; if (m[i] < RING[i]) dark++; } return { low, outer, dark }; });
  // settings are changed with another tool chosen, so that no earlier fill is redone by the change
  const fillWith = async (o, x, y) => { await page.keyboard.press('b'); await set(o); await page.waitForTimeout(150); await idle(); await ring(); await page.keyboard.press('g'); const u = await undoN(); await click(x, y); return u; };
  await fillWith({ fillSrc: 'mask', fillThr: 32, fillContig: true, fillFeather: 2, fillStop: false, fillSolid: false, grey: 255, strength: 100, cleanPx: 10 }, 300.5, 300.5); r = await ringStats();
  ok(r.low > 500 && r.outer === 0, 'a plain fill inside a soft border leaves a faint seam against it', r);
  let u0 = await fillWith({ fillSolid: true }, 300.5, 300.5); r = await ringStats();
  ok(r.low === 0, '"Fill up to the mask": one click leaves nothing fainter than white inside, stray holes included', r);
  ok(r.outer === 0 && r.dark === 0, 'the outer edge of the border keeps its fade, and nothing is made fainter', r);
  ok(await undoN() === u0 + 1, 'it is one undo step');
  await set({ fillThr: 0, fillFeather: 0 }); await page.waitForTimeout(250); await idle(); r = await ringStats();
  ok(r.low === 0 && r.outer === 0, 'it does not depend on Threshold or Feather', r);
  await fillWith({ grey: 128, fillThr: 32 }, 300.5, 300.5); r = await ringStats();
  ok(r.dark === 0 && await at(300, 300) === 128 && await at(300, 125) === 255, 'a grey fill stops where the border is stronger than the fill, and darkens nothing', r);
  await fillWith({ grey: 255 }, 20.5, 20.5); r = await page.evaluate(() => { const d = MaskStudio.doc; return [d.mask[300 * d.w + 300], d.mask[20 * d.w + 20]]; });
  ok(r.join() === '0,255', 'a fill outside the border does not get into the area it encloses', r);
  await page.keyboard.press('b');
  await set({ fillFeather: 0 }); await page.evaluate(() => { MaskStudio.doc.mask.fill(0); if (MaskStudio.doc.manual) MaskStudio.doc.manual.fill(0); });

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
