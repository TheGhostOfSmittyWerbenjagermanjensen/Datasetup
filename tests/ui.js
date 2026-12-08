// SPDX-License-Identifier: MIT
const { chromium } = require('playwright');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  const load = async () => { await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp); };
  await load();
  const idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const scr = (x, y) => page.evaluate(([x, y]) => { const r = document.getElementById('view').getBoundingClientRect(), v = MaskStudio.view; return [r.left + v.ox + x * v.scale, r.top + v.oy + y * v.scale]; }, [x, y]);
  const visibleKeys = () => page.evaluate(() => [...document.querySelectorAll('#opts [data-k]')].filter(e => e.offsetParent).map(e => e.dataset.k).filter((k, i, a) => a.indexOf(k) === i));

  // ---------------- layout
  ok((await visibleKeys()).join() === 'size,soft,strength,grey,blend', 'options bar shows the brush settings while the brush is active', await visibleKeys());
  await page.keyboard.press('g');
  ok((await visibleKeys()).join() === 'fillThr,fillSrc,fillFeather,fillContig,fillTransp,fillStop,fillSolid,grey,strength', 'switching to Fill swaps in the fill settings', await visibleKeys());
  await page.keyboard.press('s');
  ok((await visibleKeys()).join() === 'samInc,samExc,samThr,samMode,samConnected,samGap,samStop,samHoles' && await page.evaluate(() => MaskStudio.tool) === 'sam', 'S selects SAM click and shows its settings');
  for (const [w, h] of [[1920, 1080], [1500, 900], [1366, 768]]) {
    await page.setViewportSize({ width: w, height: h });
    const m = await page.evaluate(() => { const p = document.getElementById('panel'), o = document.getElementById('opts'); return { panel: p.scrollHeight - p.clientHeight, optsH: o.offsetHeight, pageScroll: document.documentElement.scrollHeight - innerHeight }; });
    ok(m.panel <= 0 && m.pageScroll <= 0, `at ${w}×${h} the right panel fits without scrolling`, m);
  }
  await page.setViewportSize({ width: 1920, height: 1080 }); await page.waitForTimeout(250);     // the image is re-seated when the window changes size

  // ---------------- SAM inside a selection (this replaced the separate SAM box)
  await page.evaluate(() => { MaskStudio.doc.mask.fill(0); MaskStudio.setSetting('grey', 255); MaskStudio.setSetting('samMode', 'add'); });
  await page.evaluate(() => MaskStudio.setSetting('selMode', 'rect')); await page.keyboard.press('v');
  let [ax, ay] = await scr(100, 150), [bx, by] = await scr(300, 250);
  await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(bx, by, { steps: 5 }); await page.mouse.up();
  let st = await page.evaluate(() => ({ a: MaskStudio.samArea(MaskStudio.doc), scope: document.getElementById('scopeText').textContent, noBoxTool: !document.querySelector('button.tool[data-tool="box"]'), noText: !document.getElementById('boxState') }));
  st.a = { x: st.a.x, y: st.a.y, w: st.a.w, h: st.a.h };
  ok(st.a.x === 100 && st.a.y === 150 && st.a.w === 200 && st.a.h === 100 && /SAM: inside the selection/.test(st.scope) && st.noBoxTool && st.noText, 'a box drawn with Select is where SAM will work; there is no separate SAM box tool or status text', st);
  await page.keyboard.press('s');
  // click inside: the stand-in model returns a disc of radius (shorter side of what it was SENT)/6 around the click
  let [cx, cy] = await scr(200.5, 200.5); await page.mouse.click(cx, cy); await idle();
  let r = await page.evaluate(() => { const d = MaskStudio.doc, W = d.w; let n = 0, out = 0, minX = 1e9, maxX = -1, minY = 1e9, maxY = -1; for (let y = 0; y < d.h; y++) for (let x = 0; x < W; x++) if (d.mask[y * W + x]) { n++; if (x < 100 || x >= 300 || y < 150 || y >= 250) out++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; } return { n, out, minX, maxX, minY, maxY, undo: d.undo.length }; });
  ok(r.n > 0 && r.out === 0 && r.undo === 1, 'SAM click inside the selection changes only pixels inside it', r);
  ok(Math.abs((r.maxX - r.minX) - 33) <= 3 && Math.abs((r.maxY - r.minY) - 33) <= 3 && Math.abs((r.minX + r.maxX) / 2 - 200) <= 2, 'SAM was sent just the selection’s rectangle: the result is sized to the 200×100 crop (a ~33 px disc), centred on the click', [r.maxX - r.minX, r.maxY - r.minY]);
  [cx, cy] = await scr(400.5, 400.5); await page.mouse.click(cx, cy); await idle();
  ok(await page.evaluate(() => MaskStudio.doc.undo.length) === 1 && /inside the selection/.test(await page.evaluate(() => document.getElementById('toast').textContent)), 'a click outside the selection does nothing and says why');
  // words inside the box, replace mode: only the box is replaced
  await page.evaluate(() => { const d = MaskStudio.doc; for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) d.mask[y * d.w + x] = 255; MaskStudio.setSetting('samInc', 'thing'); MaskStudio.setSetting('samMode', 'replace'); });
  await page.keyboard.press('Control+Enter'); await idle();
  r = await page.evaluate(() => { const d = MaskStudio.doc, at = (x, y) => d.mask[y * d.w + x]; return { farCorner: at(20, 20), boxCentre: at(200, 200), boxEdge: at(110, 160), quarter: at(152, 177), outside: at(350, 200) }; });
  ok(r.farCorner === 255 && r.boxCentre === 255 && r.boxEdge === 0 && r.quarter === 255 && r.outside === 0, 'Detect from words (Ctrl+Enter) with a selection replaces only inside it; the rest of the mask is untouched', r);
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => MaskStudio.doc.sel === null), 'Esc drops the selection');
  await page.evaluate(() => MaskStudio.doc.mask.fill(0));
  [cx, cy] = await scr(300.5, 300.5); await page.mouse.click(cx, cy); await idle();
  r = await page.evaluate(() => { const d = MaskStudio.doc; let minX = 1e9, maxX = -1; for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (d.mask[y * d.w + x]) { if (x < minX) minX = x; if (x > maxX) maxX = x; } return maxX - minX; });
  ok(Math.abs(r - 200) <= 4, 'without a selection SAM click uses the whole image again (a ~200 px disc on the 600 px image)', r);

  // ---------------- keys
  await page.keyboard.press('x'); ok(await page.evaluate(() => MaskStudio.tool) === 'brush', 'X goes to the brush from another tool'); await page.keyboard.press('x'); ok(await page.evaluate(() => MaskStudio.tool) === 'eraser', 'X again switches to the eraser');
  await page.keyboard.press('d'); await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.entry.rel === '02_same_shape.png' && MaskStudio.doc.bmp);
  await page.keyboard.press('ArrowLeft'); await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.entry.rel === '01_jagged.png' && MaskStudio.doc.bmp);
  ok(true, 'D goes to the next image and ← back');
  await page.keyboard.press('m'); const pk = await page.evaluate(() => MaskStudio.S.viewMode); await page.keyboard.press('m');
  ok(pk === 'image' && await page.evaluate(() => MaskStudio.S.viewMode) === 'overlay', 'M hides the mask and shows it again');
  const s0 = await page.evaluate(() => MaskStudio.S.size); const [mx, my] = await scr(300, 300); await page.mouse.move(mx, my);
  await page.keyboard.down('Alt'); await page.mouse.wheel(0, -100); await page.keyboard.up('Alt');
  ok(await page.evaluate(() => MaskStudio.S.size) > s0, 'Alt+wheel makes the brush larger', [s0, await page.evaluate(() => MaskStudio.S.size)]);
  // rebind Brush to P through the Keys pop-up
  await page.click('#bKeys'); await page.click('#keyList button[data-action="tool.brush"]'); await page.keyboard.press('p');
  await page.keyboard.press('Escape');
  await page.keyboard.press('g'); await page.keyboard.press('b'); const afterB = await page.evaluate(() => MaskStudio.tool); await page.keyboard.press('p');
  ok(afterB === 'fill' && await page.evaluate(() => MaskStudio.tool) === 'brush' && await page.evaluate(() => document.querySelector('kbd[data-key="tool.brush"]').textContent) === 'P', 'after changing Brush to P: B does nothing, P selects the brush, and the button shows P');
  // give Eraser the key Fill uses: Fill loses it
  await page.click('#bKeys'); await page.click('#keyList button[data-action="tool.eraser"]'); await page.keyboard.press('g'); await page.keyboard.press('Escape');
  await page.keyboard.press('p'); await page.keyboard.press('g');
  ok(await page.evaluate(() => MaskStudio.tool) === 'eraser' && await page.evaluate(() => MaskStudio.keyOf('tool.fill')) === '', 'a key taken from another action leaves that action without a key (no double binding)');

  // ---------------- settings persist, and defaults
  await page.evaluate(() => { MaskStudio.setSetting('size', 123); MaskStudio.setSetting('growPx', 17); MaskStudio.setSetting('viewColor', '#00ff88'); });
  await page.waitForTimeout(700);
  await page.evaluate(() => localStorage.clear());                // prove the server's copy is what brings them back
  await load();
  let p = await page.evaluate(() => ({ size: MaskStudio.S.size, grow: MaskStudio.S.growPx, col: MaskStudio.S.viewColor, brushKey: MaskStudio.keyOf('tool.brush'), shown: document.querySelector('#opts input[type=number][data-k="size"]').value }));
  ok(p.size === 123 && p.grow === 17 && p.col === '#00ff88' && p.brushKey === 'p' && p.shown === '123', 'after a reload with the browser’s storage cleared, settings and changed keys are still there', p);
  await page.click('#bSettings'); await page.click('#bSaveDefaults');
  await page.evaluate(() => { MaskStudio.setSetting('size', 9); MaskStudio.setSetting('soft', 77); MaskStudio.setTool('brush'); });
  await page.keyboard.press('Escape');
  await page.dblclick('#opts .og.on label.c:nth-child(2) > span');          // double-click "Softness"
  p = await page.evaluate(() => [MaskStudio.S.soft, MaskStudio.S.size]);
  ok(p[0] === 30 && p[1] === 9, 'double-clicking a setting’s name resets just that one', p);
  await page.click('#bResetTool');
  ok(await page.evaluate(() => MaskStudio.S.size) === 123, 'the tool’s Reset returns to MY saved default (123), not the original 60');
  await page.evaluate(() => MaskStudio.setSetting('growPx', 99)); await page.click('.card[data-keys^="growPx"] .rst');
  ok(await page.evaluate(() => MaskStudio.S.growPx) === 17, 'a panel group’s ↺ resets that group to my defaults');
  page.once('dialog', d => d.accept());
  await page.click('#bSettings'); await page.click('#bResetFactory');
  p = await page.evaluate(() => ({ size: MaskStudio.S.size, grow: MaskStudio.S.growPx, key: MaskStudio.keyOf('tool.brush'), fill: MaskStudio.keyOf('tool.fill'), user: Object.keys(MaskStudio.user).length }));
  ok(p.size === 60 && p.grow === 4 && p.key === 'b' && p.fill === 'g' && p.user === 0, 'Reset all to original restores every setting and key and forgets my defaults', p);
  await page.keyboard.press('Escape');

  // ---------------- descriptions
  const tips = await page.evaluate(() => { const missing = []; document.querySelectorAll('button, [data-k], #fText, #fKind').forEach(el => { if (el.closest('#keyList')) return; const t = el.title || (el.closest('.c') || {}).title; if (!t) missing.push(el.id || el.dataset.k || el.textContent.trim().slice(0, 20)); }); return { missing, brush: document.querySelector('button.tool[data-tool="brush"]').title, save: document.getElementById('bSave').title }; });
  ok(tips.missing.length === 0 && /\(B\)$/.test(tips.brush) && /\(Ctrl\+S\)$/.test(tips.save), 'every control has a description, and it names the current key', tips);

  // screenshots
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.evaluate(() => { MaskStudio.addShape(MaskStudio.doc, { kind: 'rect', x0: 180, y0: 120, x1: 420, y1: 300 }, false); MaskStudio.setTool('sam'); });
  const [qx, qy] = await scr(300, 210); await page.mouse.click(qx, qy); await idle();
  await page.waitForTimeout(3500);
  await page.screenshot({ path: 'shot_ui.png' });
  await page.click('#bKeys'); await page.screenshot({ path: 'shot_keys.png' });
  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
