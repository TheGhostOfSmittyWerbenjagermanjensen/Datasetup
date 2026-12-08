// SPDX-License-Identifier: MIT
const { chromium } = require('playwright');
const { execSync } = require('child_process');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const alive = () => { try { execSync('curl -s -m 2 http://127.0.0.1:8765/health', { stdio: 'pipe' }); return true; } catch (e) { return false; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1700, height: 950 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  const load = async () => { await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp); };
  await load();
  const idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const scr = (x, y) => page.evaluate(([x, y]) => { const r = document.getElementById('view').getBoundingClientRect(), v = MaskStudio.view; return [r.left + v.ox + x * v.scale, r.top + v.oy + y * v.scale]; }, [x, y]);
  const at = (x, y) => page.evaluate(([x, y]) => { const d = MaskStudio.doc; return d.mask[y * d.w + x]; }, [x, y]);
  const clear = () => page.evaluate(() => MaskStudio.doc.mask.fill(0));
  const click = async (x, y, o) => { const [sx, sy] = await scr(x, y); await page.mouse.click(sx, sy, o); };

  // ---------------- rasteriser against a known shape: a 200x100 rectangle at half-pixel offsets
  let r = await page.evaluate(() => { const s = MaskStudio.rasterPolygon([{ x: 10.5, y: 20.25 }, { x: 210.5, y: 20.25 }, { x: 210.5, y: 120.25 }, { x: 10.5, y: 120.25 }], 300, 200); let sum = 0; for (const v of s) sum += v; return { area: sum / 255, inside: s[60 * 300 + 100], leftEdge: s[60 * 300 + 10], topEdge: s[20 * 300 + 100], outside: s[60 * 300 + 9] }; });
  ok(Math.abs(r.area - 20000) < 30 && r.inside === 255 && Math.abs(r.leftEdge - 128) <= 1 && Math.abs(r.topEdge - 191) <= 1 && r.outside === 0, 'outline filling: area is right and half-covered edge pixels get half value', r);
  r = await page.evaluate(() => { const pts = []; for (let i = 0; i < 400; i++) { const a = i / 400 * 2 * Math.PI; pts.push({ x: 150 + 80 * Math.cos(a), y: 100 + 80 * Math.sin(a) }); } const s = MaskStudio.rasterPolygon(pts, 300, 200); let sum = 0, grey = 0; for (const v of s) { sum += v; if (v > 0 && v < 255) grey++; } return { area: sum / 255, expect: Math.PI * 6400, grey }; });
  ok(Math.abs(r.area - r.expect) / r.expect < 0.003 && r.grey > 300, 'a circle’s filled area is within 0.3% of πr², with a one-pixel anti-aliased rim', r);

  // ---------------- lasso: freehand
  await clear(); await page.keyboard.press('l');
  await page.evaluate(() => { for (const [k, v] of Object.entries({ lassoMode: 'free', lassoAA: true, lassoFeather: 0, grey: 255, strength: 100, blend: 'normal' })) MaskStudio.setSetting(k, v); });
  const path = [[100, 100], [300, 100], [300, 250], [100, 250]];
  let [sx, sy] = await scr(...path[0]); await page.mouse.move(sx, sy); await page.mouse.down();
  for (const q of path.slice(1).concat([path[0]])) { [sx, sy] = await scr(...q); await page.mouse.move(sx, sy, { steps: 12 }); }
  await page.mouse.up(); await idle();
  ok(await at(200, 175) === 255 && await at(90, 175) === 0 && await at(200, 260) === 0 && await page.evaluate(() => MaskStudio.doc.undo.length) === 1, 'freehand lasso fills the outlined area as one undo step', [await at(200, 175), await at(90, 175)]);
  [sx, sy] = await scr(150, 150); await page.mouse.move(sx, sy); await page.mouse.down({ button: 'right' });
  for (const q of [[250, 150], [250, 200], [150, 200], [150, 150]]) { [sx, sy] = await scr(...q); await page.mouse.move(sx, sy, { steps: 8 }); }
  await page.mouse.up({ button: 'right' }); await idle();
  ok(await at(200, 175) === 0 && await at(120, 120) === 255, 'right-drag with the lasso erases the outlined area', [await at(200, 175), await at(120, 120)]);
  // ---------------- lasso: straight lines, Enter closes, Backspace removes a point
  await clear(); await page.evaluate(() => MaskStudio.setSetting('lassoMode', 'poly'));
  for (const q of [[100, 100], [400, 100], [400, 300], [500, 500]]) await click(...q);
  await page.keyboard.press('Backspace');                                   // drop the stray (500,500)
  await click(100, 300);
  ok(await page.evaluate(() => MaskStudio.lasso && MaskStudio.lasso.pts.length) === 4, 'straight-line lasso: four points placed after removing one with Backspace');
  await page.keyboard.press('Enter'); await idle();
  ok(await at(250, 200) === 255 && await at(450, 400) === 0 && await at(95, 200) === 0, 'Enter closes it and fills the rectangle (the removed point is not part of it)', [await at(250, 200), await at(450, 400)]);
  await page.keyboard.press('Control+z');
  for (const q of [[100, 100], [400, 100], [400, 300]]) await click(...q);
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => MaskStudio.lasso) === null && await at(300, 150) === 0, 'Esc cancels a shape in progress and changes nothing');
  // ---------------- lasso: smooth curve bulges past straight lines; AA off gives only black and white; feather softens
  await page.evaluate(() => { MaskStudio.setSetting('lassoMode', 'spline'); MaskStudio.setSetting('lassoAA', false); });
  for (const q of [[300, 150], [450, 300], [300, 450], [150, 300]]) await click(...q);
  await click(300, 150);                                                    // clicking the first point closes
  await idle();
  r = await page.evaluate(() => { const d = MaskStudio.doc, a = (x, y) => d.mask[y * d.w + x], vals = new Set(d.mask); return { centre: a(300, 300), bulge: a(385, 215), corner: a(440, 160), levels: [...vals].sort((p, q) => p - q) }; });
  ok(r.centre === 255 && r.bulge === 255 && r.corner === 0 && r.levels.join() === '0,255', 'smooth-curve lasso rounds out past the straight diamond; with anti-alias off there are no greys', r);
  await page.keyboard.press('Control+z');
  await page.evaluate(() => { MaskStudio.setSetting('lassoAA', true); MaskStudio.setSetting('lassoFeather', 12); });
  for (const q of [[300, 150], [450, 300], [300, 450], [150, 300]]) await click(...q);
  await page.keyboard.press('Enter'); await idle();
  r = await page.evaluate(() => { let g = 0; for (const v of MaskStudio.doc.mask) if (v > 0 && v < 255) g++; return g; });
  ok(r > 8000, 'feather gives the shape a wide soft edge', r);
  await page.evaluate(() => MaskStudio.setSetting('lassoFeather', 0));

  // ---------------- SAM: one connected area / bridge gaps / fill holes (the tidy step, on a made-up result)
  r = await page.evaluate(() => {
    const d = MaskStudio.doc, W = d.w, mk = () => { const f = new Uint8Array(W * d.h); const rect = (x0, y0, x1, y1, v) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) f[y * W + x] = v; };
      rect(100, 100, 200, 200, 255); rect(130, 130, 170, 170, 0);        // main piece with a hole
      rect(208, 100, 260, 200, 255);                                     // a piece 8 px away
      rect(400, 400, 440, 440, 255); return f; };                        // a stray patch far away
    const run = (o) => { for (const k in o) MaskStudio.S[k] = o[k]; const t = MaskStudio.tidyFound(d, mk(), { x: 110, y: 110 }), a = (x, y) => t[y * W + x]; return [a(110, 110), a(230, 150), a(420, 420), a(150, 150)]; };
    return { off: run({ samConnected: false, samGap: 0, samHoles: false }), strict: run({ samConnected: true, samGap: 0, samHoles: false }), gap10: run({ samConnected: true, samGap: 10, samHoles: false }),
             gap6: run({ samConnected: true, samGap: 6, samHoles: false }), holes: run({ samConnected: true, samGap: 0, samHoles: true }) };
  });
  ok(r.off.join() === '255,255,255,0', 'option off: everything SAM found is kept', r.off);
  ok(r.strict.join() === '255,0,0,0', 'one connected area: only the piece under the click is kept; the near piece and the stray patch go', r.strict);
  ok(r.gap10.join() === '255,255,0,0' && r.gap6.join() === '255,0,0,0', 'bridge gaps 10 keeps the piece 8 px away (and still drops the far patch); 6 does not', [r.gap10, r.gap6]);
  ok(r.holes.join() === '255,0,0,255', 'fill holes closes the hole inside the kept piece', r.holes);
  // through the real click path with the stand-in model (a disc): still one piece, inside the mask where clicked
  await clear(); await page.evaluate(() => { MaskStudio.setSetting('samConnected', true); MaskStudio.setSetting('samGap', 0); MaskStudio.setSetting('samHoles', true); });
  await page.keyboard.press('s'); await click(300.5, 300.5); await idle();
  ok(await at(300, 300) === 255 && await page.evaluate(() => MaskStudio.doc.undo.length) > 0, 'SAM click with the options on still adds the clicked object');
  await page.evaluate(() => { MaskStudio.setSetting('samConnected', false); MaskStudio.setSetting('samHoles', false); });

  // ---------------- eye button
  await page.click('#bEye');
  r = await page.evaluate(() => [MaskStudio.S.viewMode, document.getElementById('eyeOff').hidden]);
  await page.click('#bEye');
  ok(r[0] === 'image' && r[1] === false && await page.evaluate(() => MaskStudio.S.viewMode) === 'overlay', 'the eye button hides the mask (and shows a crossed eye), and shows it again');

  // ---------------- icons are vector, tips complete
  r = await page.evaluate(() => { const missing = []; document.querySelectorAll('button, [data-k], #fText, #fKind').forEach(el => { if (el.closest('#keyList, #dlg')) return; const t = el.title || (el.closest('.c') || {}).title; if (!t) missing.push(el.id || el.dataset.k || el.textContent.trim().slice(0, 20)); }); return { missing, svgs: document.querySelectorAll('header button svg').length, lasso: document.querySelector('button.tool[data-tool="lasso"] svg circle') !== null }; });
  ok(r.missing.length === 0 && r.svgs >= 13 && r.lasso, 'every control has a description; toolbar icons are inline vector drawings', r);
  await page.screenshot({ path: 'shot_new.png' });

  // ---------------- folder dialog through the server (the dialog itself is stood in for)
  await page.evaluate(() => { for (const d of MaskStudio.docs.values()) d.savedId = d.stateId; });      // nothing unsaved, so no question is asked
  await page.click('#bOpen'); await page.waitForFunction(() => MaskStudio.state.entries.length === 10, null, { timeout: 15000 });
  ok(await page.evaluate(() => window.MS_SERVER.folder.endsWith('data')), 'Open folder asks the server for the system dialog and opens what was chosen', await page.evaluate(() => window.MS_SERVER.folder));
  await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp);

  // ---------------- closing
  await page.evaluate(() => { const d = MaskStudio.doc; for (let i = 0; i < 500; i++) d.mask[i] = 255; });
  await page.keyboard.press('b'); await page.evaluate(() => { MaskStudio.setSetting('size', 30); MaskStudio.setSetting('grey', 255); });
  [sx, sy] = await scr(60, 60); await page.mouse.move(sx, sy); await page.mouse.down(); [sx, sy] = await scr(120, 80); await page.mouse.move(sx, sy, { steps: 4 }); await page.mouse.up();
  await page.click('#bExit');
  r = await page.evaluate(() => ({ open: !document.getElementById('dlg').hidden, text: document.getElementById('dlgText').textContent, buttons: [...document.querySelectorAll('#dlgBtns button')].map(b => b.textContent) }));
  ok(r.open && /1 image has unsaved/.test(r.text) && r.buttons.join('|') === 'Save all and exit|Exit without saving|Cancel', 'Exit with unsaved work asks: save all, exit without saving, or cancel', r);
  await page.click('#dlgBtns button[data-value="cancel"]');
  ok(await page.evaluate(() => document.getElementById('dlg').hidden && document.getElementById('closed').hidden) && alive(), 'Cancel keeps everything open and the server running');
  // a reload must not stop the server
  await page.evaluate(() => { for (const d of MaskStudio.docs.values()) d.savedId = d.stateId; });
  await load(); await sleep(8000);
  ok(alive(), 'reloading the page does not stop the server (still up 8 s later)');
  // exit for real: save all and exit
  [sx, sy] = await scr(60, 60); await page.mouse.move(sx, sy); await page.mouse.down(); [sx, sy] = await scr(120, 80); await page.mouse.move(sx, sy, { steps: 4 }); await page.mouse.up();
  await page.click('#bExit'); await page.click('#dlgBtns button[data-value="save"]');
  await page.waitForFunction(() => !document.getElementById('closed').hidden, null, { timeout: 15000 }).catch(() => {});
  const closedShown = page.isClosed() || await page.evaluate(() => !document.getElementById('closed').hidden).catch(() => true);
  await sleep(2500);
  ok(closedShown && !alive(), 'Save all and exit saves, shows the closed screen (or closes the tab), and the server stops within seconds', { closedShown, serverUp: alive() });
  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
