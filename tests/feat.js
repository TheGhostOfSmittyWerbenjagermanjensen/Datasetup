// SPDX-License-Identifier: MIT
const { chromium } = require('playwright');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/?ws=masks');
  await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp);
  const idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const press = async id => { await page.evaluate(i => document.getElementById(i).click(), id); await idle(); };
  const go = async rel => { await page.evaluate(r => MaskStudio.gotoIndex(MaskStudio.state.entries.findIndex(e => e.rel === r)), rel); await page.waitForFunction(r => MaskStudio.doc && MaskStudio.doc.entry.rel === r && MaskStudio.doc.bmp, rel); };
  // outline statistics: area, edge length (count of 0/255 neighbour changes), radius spread along the outline, grey share
  const stats = () => page.evaluate(() => {
    const d = MaskStudio.doc, m = d.mask, W = d.w, H = d.h; let area = 0, edges = 0, greys = 0, sumR = 0, sumR2 = 0, nR = 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, a = m[i] >= 128; if (a) area++; if (m[i] > 0 && m[i] < 255) greys++;
      if (a !== (m[i + 1] >= 128)) edges++; if (a !== (m[i + W] >= 128)) edges++;
      if (a && !(m[i + 1] >= 128 && m[i - 1] >= 128 && m[i + W] >= 128 && m[i - W] >= 128)) { const r = Math.hypot(x - 300, y - 300); sumR += r; sumR2 += r * r; nR++; }
    }
    const mean = sumR / nR; return { area, edges, greys, rMean: +mean.toFixed(2), rSpread: +Math.sqrt(sumR2 / nR - mean * mean).toFixed(2) };
  });

  // ---------------- smooth
  await go('01_jagged.png');
  const before = await stats();
  const jag = await page.evaluate(() => Array.from(MaskStudio.doc.mask));
  await page.evaluate(() => { MaskStudio.setSetting('smoothPx', 12); MaskStudio.setSetting('smoothEdge', 1); });
  await press('bSmooth');
  const after = await stats();
  console.log('   jagged:', JSON.stringify(before)); console.log('   smooth:', JSON.stringify(after));
  ok(after.edges < before.edges * 0.8, 'smoothing shortens the outline (stair-steps and notches gone)', [before.edges, after.edges]);
  ok(after.rSpread < before.rSpread * 0.7, 'outline is closer to an even curve at smoothing 12', [before.rSpread, after.rSpread]);
  await page.keyboard.press('Control+z'); await page.evaluate(() => MaskStudio.setSetting('smoothPx', 30)); await press('bSmooth');
  const strong = await stats(); ok(strong.rSpread < after.rSpread && strong.edges <= after.edges && Math.abs(strong.area - before.area) / before.area < 0.01, 'a higher setting smooths more, still without changing the area', [strong.rSpread, strong.edges, strong.area]);
  await page.keyboard.press('Control+z'); await page.evaluate(() => MaskStudio.setSetting('smoothPx', 12)); await press('bSmooth');
  ok(Math.abs(after.area - before.area) / before.area < 0.01 && Math.abs(after.rMean - before.rMean) < 1.5, 'mask does not grow or shrink (area within 1%, mean radius within 1.5 px)', [before.area, after.area, before.rMean, after.rMean]);
  ok(after.greys > 0 && after.greys < before.edges * 3, 'edge is anti-aliased: a thin band of grey, about a pixel wide', after.greys);
  ok((await page.evaluate(() => MaskStudio.doc.undo.length)) === 1, 'smooth is one undo step');
  await page.keyboard.press('Control+z');
  ok(JSON.stringify(await stats()) === JSON.stringify(before), 'undo restores the jagged mask exactly');
  await page.evaluate(() => { MaskStudio.setSetting('smoothPx', 12); MaskStudio.setSetting('smoothEdge', 0); }); await press('bSmooth');
  ok((await stats()).greys === 0, 'edge fade 0 gives a hard black-and-white edge');
  await page.keyboard.press('Control+z');
  await page.evaluate(() => MaskStudio.setSetting('smoothEdge', 8)); await press('bSmooth');
  const soft = await stats(); ok(soft.greys > after.greys * 4, 'edge fade 8 gives a wide soft edge', [after.greys, soft.greys]);
  await page.keyboard.press('Control+z');
  // grey levels survive smoothing
  await page.evaluate(() => { const d = MaskStudio.doc; d.mask.fill(0); for (let y = 100; y < 300; y++) for (let x = 100; x < 300; x++) d.mask[y * d.w + x] = (x + y) % 9 === 0 && (x < 104) ? 0 : 140; });
  await page.evaluate(() => { MaskStudio.setSetting('smoothPx', 6); MaskStudio.setSetting('smoothEdge', 1); }); await press('bSmooth');
  const g = await page.evaluate(() => { const d = MaskStudio.doc; return [d.mask[200 * d.w + 200], d.mask[200 * d.w + 101], d.mask.reduce((a, v) => Math.max(a, v), 0)]; });
  ok(g[0] === 140 && g[1] === 140 && g[2] === 140, 'a grey area keeps its grey level, and pinholes at its edge are closed', g);
  await page.keyboard.press('Control+z');

  // ---------------- copy / paste
  await page.evaluate(j => MaskStudio.doc.mask.set(j), jag);      // the test above wrote to the mask directly: put the jagged blob back
  await page.evaluate(() => { MaskStudio.setSetting('smoothPx', 12); MaskStudio.setSetting('smoothEdge', 1); }); await press('bSmooth');   // an UNSAVED edit on image 1
  const src = await page.evaluate(() => Array.from(MaskStudio.doc.mask));
  ok(await page.evaluate(() => document.getElementById('bPaste').disabled), 'Paste is disabled until something is copied');
  await page.keyboard.press('Control+c');
  await go('02_same_shape.png');
  await page.evaluate(() => MaskStudio.setSetting('pasteMode', 'replace'));
  await page.keyboard.press('Control+v'); await idle();
  let r = await page.evaluate(s => { const d = MaskStudio.doc; let diff = 0; for (let i = 0; i < s.length; i++) if (d.mask[i] !== s[i]) diff++; return { diff, undo: d.undo.length, dirty: d.stateId !== d.savedId }; }, src);
  ok(r.diff === 0 && r.undo === 1 && r.dirty, 'Ctrl+C then Ctrl+V on a same-size image copies the mask exactly, unsaved edits included, as one undo step', r);
  await go('03_bigger.jpg'); await press('bPaste');
  r = await page.evaluate(() => { const d = MaskStudio.doc, at = (x, y) => d.mask[y * d.w + x]; let area = 0; for (const v of d.mask) if (v >= 128) area++; return { w: d.w, centre: at(450, 450), inside: at(450, 170), outside: at(450, 120), corner: at(20, 20), areaRatio: +(area / (d.w * d.h)).toFixed(4) }; });
  const srcRatio = +(src.filter(v => v >= 128).length / src.length).toFixed(4);
  ok(r.w === 900 && r.centre === 255 && r.inside === 255 && r.outside === 0 && r.corner === 0 && Math.abs(r.areaRatio - srcRatio) < 0.002, 'pasting onto a larger image of the same shape scales the mask to fit', [r, srcRatio]);
  await go('04_wide.jpg'); await press('bPaste');
  const warn = await page.evaluate(() => document.getElementById('toast').textContent);
  ok(/different shape/.test(warn) && await page.evaluate(() => MaskStudio.doc.mask.some(v => v === 255)), 'pasting onto a different-shaped image stretches it and says so', warn);
  // paste modes
  await go('02_same_shape.png');
  await page.evaluate(() => { const d = MaskStudio.doc; d.mask.fill(0); for (let y = 0; y < 300; y++) for (let x = 0; x < d.w; x++) d.mask[y * d.w + x] = 255; });   // top half white
  const mode = async m => { await page.evaluate(m => MaskStudio.setSetting('pasteMode', m), m); await press('bPaste'); const v = await page.evaluate(() => { const d = MaskStudio.doc, at = (x, y) => d.mask[y * d.w + x]; return [at(300, 200), at(300, 400), at(20, 20), at(20, 580)]; }); await page.keyboard.press('Control+z'); return v; };
  ok((await mode('add')).join() === '255,255,255,0', 'Add: union of both masks');
  ok((await mode('subtract')).join() === '0,0,255,0', 'Subtract: the copied shape is cut out');
  ok((await mode('intersect')).join() === '255,0,0,0', 'Keep only overlap: only where both are white');
  // paste the previous image's mask, read from DISK (reload so image 1 is not in memory)
  await page.evaluate(async () => { for (const d of MaskStudio.docs.values()) d.savedId = d.stateId; await MaskStudio.openServerFolder(''); });
  await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp && MaskStudio.docs.size === 1);
  await go('02_same_shape.png');
  await page.evaluate(async () => { const m = MaskStudio; m.docs.delete('01_jagged.png'); m.setSetting('pasteMode', 'replace'); });
  await press('bPastePrev');
  const disk = await page.evaluate(async () => { const d = MaskStudio.doc; const r = await fetch('/api/file?rel=01_jagged-masklabel.png', { headers: { 'X-MS-Token': window.MS_SERVER.token } }); const png = await MaskStudio.decodePngMask(await r.arrayBuffer()); let diff = 0; for (let i = 0; i < png.data.length; i++) if (png.data[i] !== d.mask[i]) diff++; return { diff, undo: d.undo.length }; });
  ok(disk.diff === 0 && disk.undo === 1, '“Paste the previous image’s mask” reads that image’s saved mask from disk when it is not open', disk);
  await go('01_jagged.png');
  ok(await page.evaluate(() => document.getElementById('bPastePrev').disabled), 'it is disabled on the first image');

  // ---------------- tooltips
  const tips = await page.evaluate(() => {
    const missing = [];
    document.querySelectorAll('button, [data-k], #fText, #fKind').forEach(el => { const t = el.title || (el.closest('.c') || {}).title; if (!t) missing.push(el.id || el.dataset.k || el.textContent.trim().slice(0, 20)); });
    return { missing, count: document.querySelectorAll('[title]').length, sample: document.getElementById('bSmooth').title };
  });
  ok(tips.missing.length === 0, 'every button, slider, box and tick has a description', tips);
  await page.evaluate(() => { for (const el of document.querySelectorAll('details')) el.open = /Grow|Smooth|Copy/.test(el.querySelector('summary').textContent); });
  await page.evaluate(() => { MaskStudio.setSetting('smoothPx', 12); MaskStudio.setSetting('smoothEdge', 1); });
  await page.screenshot({ path: 'shot_feat_before.png', clip: { x: 250, y: 40, width: 940, height: 880 } });
  await press('bSmooth');
  await page.screenshot({ path: 'shot_feat.png' });
  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
