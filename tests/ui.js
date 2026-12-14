// SPDX-License-Identifier: MIT
const { chromium } = require('playwright');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  const load = async () => { await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); };
  await load();
  const idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const scr = (x, y) => page.evaluate(([x, y]) => { const r = document.getElementById('view').getBoundingClientRect(), v = Datasetup.view; return [r.left + v.ox + x * v.scale, r.top + v.oy + y * v.scale]; }, [x, y]);
  const visibleKeys = () => page.evaluate(() => [...document.querySelectorAll('#opts [data-k]')].filter(e => e.offsetParent).map(e => e.dataset.k).filter((k, i, a) => a.indexOf(k) === i));

  // ---------------- layout
  ok((await visibleKeys()).join() === 'size,soft,strength,grey,blend', 'options bar shows the brush settings while the brush is active', await visibleKeys());
  await page.keyboard.press('g');
  ok((await visibleKeys()).join() === 'fillThr,fillSrc,fillFeather,fillContig,fillTransp,fillStop,fillSolid,grey,strength', 'switching to Fill swaps in the fill settings', await visibleKeys());
  await page.keyboard.press('s');
  ok((await visibleKeys()).join() === 'samInc,samExc,samThr,samMode,samConnected,samGap,samStop,samHoles' && await page.evaluate(() => Datasetup.tool) === 'sam', 'S selects SAM click and shows its settings');
  for (const [w, h] of [[1920, 1080], [1500, 900], [1366, 768]]) {
    await page.setViewportSize({ width: w, height: h });
    const m = await page.evaluate(() => { const p = document.getElementById('panel'), o = document.getElementById('opts'); return { panel: p.scrollHeight - p.clientHeight, optsH: o.offsetHeight, pageScroll: document.documentElement.scrollHeight - innerHeight }; });
    ok(m.panel <= 0 && m.pageScroll <= 0, `at ${w}×${h} the right panel fits without scrolling`, m);
  }
  await page.setViewportSize({ width: 1920, height: 1080 });     // the image is re-seated when the window changes size: wait until it rests
  for (let was = '', n = 0; n < 40; n++) { await page.waitForTimeout(120); const now = JSON.stringify([await scr(0, 0), await scr(300, 250)]); if (now === was) break; was = now; }

  // ---------------- SAM inside a selection (this replaced the separate SAM box)
  await page.evaluate(() => { Datasetup.doc.mask.fill(0); Datasetup.setSetting('grey', 255); Datasetup.setSetting('samMode', 'add'); });
  const optsH = []; for (const t of ['brush', 'eraser', 'fill', 'lasso', 'select', 'pan']) { await page.evaluate((t) => Datasetup.setTool(t), t); await page.waitForTimeout(120); optsH.push(await page.evaluate(() => document.getElementById('opts').offsetHeight)); }
  ok(new Set(optsH).size === 1, 'the bar of tool options is the same height for every tool, so the image does not shift when the tool changes', optsH);
  await page.evaluate(() => Datasetup.setSetting('selMode', 'rect')); await page.keyboard.press('v');
  for (let was = '', n = 0; n < 40; n++) { await page.waitForTimeout(120); const now = JSON.stringify([await scr(0, 0), await scr(300, 250)]); if (now === was) break; was = now; }
  let [ax, ay] = await scr(100, 150), [bx, by] = await scr(300, 250);
  await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(bx, by, { steps: 5 }); await page.mouse.up();
  let st = await page.evaluate(() => ({ a: Datasetup.samArea(Datasetup.doc), scope: document.getElementById('scopeText').textContent, noBoxTool: !document.querySelector('button.tool[data-tool="box"]'), noText: !document.getElementById('boxState') }));
  st.a = { x: st.a.x, y: st.a.y, w: st.a.w, h: st.a.h };
  ok(st.a.x === 100 && st.a.y === 150 && st.a.w === 200 && st.a.h === 100 && /SAM: inside the selection/.test(st.scope) && st.noBoxTool && st.noText, 'a box drawn with Select is where SAM will work; there is no separate SAM box tool or status text', st);
  await page.keyboard.press('s');
  // click inside: the stand-in model returns a disc of radius (shorter side of what it was SENT)/6 around the click
  let [cx, cy] = await scr(200.5, 200.5); await page.mouse.click(cx, cy); await idle();
  let r = await page.evaluate(() => { const d = Datasetup.doc, W = d.w; let n = 0, out = 0, minX = 1e9, maxX = -1, minY = 1e9, maxY = -1; for (let y = 0; y < d.h; y++) for (let x = 0; x < W; x++) if (d.mask[y * W + x]) { n++; if (x < 100 || x >= 300 || y < 150 || y >= 250) out++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; } return { n, out, minX, maxX, minY, maxY, undo: d.undo.length }; });
  ok(r.n > 0 && r.out === 0 && r.undo === 1, 'SAM click inside the selection changes only pixels inside it', r);
  ok(Math.abs((r.maxX - r.minX) - 33) <= 3 && Math.abs((r.maxY - r.minY) - 33) <= 3 && Math.abs((r.minX + r.maxX) / 2 - 200) <= 2, 'SAM was sent just the selection’s rectangle: the result is sized to the 200×100 crop (a ~33 px disc), centred on the click', [r.maxX - r.minX, r.maxY - r.minY]);
  [cx, cy] = await scr(400.5, 400.5); await page.mouse.click(cx, cy); await idle();
  ok(await page.evaluate(() => Datasetup.doc.undo.length) === 1 && /inside the selection/.test(await page.evaluate(() => document.getElementById('toast').textContent)), 'a click outside the selection does nothing and says why');
  // words inside the box, replace mode: only the box is replaced
  await page.evaluate(() => { const d = Datasetup.doc; for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) d.mask[y * d.w + x] = 255; Datasetup.setSetting('samInc', 'thing'); Datasetup.setSetting('samMode', 'replace'); });
  await page.keyboard.press('Control+Enter'); await idle();
  r = await page.evaluate(() => { const d = Datasetup.doc, at = (x, y) => d.mask[y * d.w + x]; return { farCorner: at(20, 20), boxCentre: at(200, 200), boxEdge: at(110, 160), quarter: at(152, 177), outside: at(350, 200) }; });
  ok(r.farCorner === 255 && r.boxCentre === 255 && r.boxEdge === 0 && r.quarter === 255 && r.outside === 0, 'Detect from words (Ctrl+Enter) with a selection replaces only inside it; the rest of the mask is untouched', r);
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => Datasetup.doc.sel === null), 'Esc drops the selection');
  await page.evaluate(() => Datasetup.doc.mask.fill(0));
  [cx, cy] = await scr(300.5, 300.5); await page.mouse.click(cx, cy); await idle();
  r = await page.evaluate(() => { const d = Datasetup.doc; let minX = 1e9, maxX = -1; for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (d.mask[y * d.w + x]) { if (x < minX) minX = x; if (x > maxX) maxX = x; } return maxX - minX; });
  ok(Math.abs(r - 200) <= 4, 'without a selection SAM click uses the whole image again (a ~200 px disc on the 600 px image)', r);

  // ---------------- keys
  await page.keyboard.press('x'); ok(await page.evaluate(() => Datasetup.tool) === 'brush', 'X goes to the brush from another tool'); await page.keyboard.press('x'); ok(await page.evaluate(() => Datasetup.tool) === 'eraser', 'X again switches to the eraser');
  await page.keyboard.press('d'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel === '02_same_shape.png' && Datasetup.doc.bmp);
  await page.keyboard.press('ArrowLeft'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel === '01_jagged.png' && Datasetup.doc.bmp);
  ok(true, 'D goes to the next image and ← back');
  await page.keyboard.press('m'); const pk = await page.evaluate(() => Datasetup.S.viewMode); await page.keyboard.press('m');
  ok(pk === 'image' && await page.evaluate(() => Datasetup.S.viewMode) === 'overlay', 'M hides the mask and shows it again');
  const s0 = await page.evaluate(() => Datasetup.S.size); const [mx, my] = await scr(300, 300); await page.mouse.move(mx, my);
  await page.keyboard.down('Alt'); await page.mouse.wheel(0, -100); await page.keyboard.up('Alt');
  ok(await page.evaluate(() => Datasetup.S.size) > s0, 'Alt+wheel makes the brush larger', [s0, await page.evaluate(() => Datasetup.S.size)]);
  // rebind Brush to P through the Keys pop-up
  await page.click('#bKeys'); await page.click('#keyList button[data-action="tool.brush"]'); await page.keyboard.press('p');
  await page.keyboard.press('Escape');
  await page.keyboard.press('g'); await page.keyboard.press('b'); const afterB = await page.evaluate(() => Datasetup.tool); await page.keyboard.press('p');
  ok(afterB === 'fill' && await page.evaluate(() => Datasetup.tool) === 'brush' && await page.evaluate(() => document.querySelector('kbd[data-key="tool.brush"]').textContent) === 'P', 'after changing Brush to P: B does nothing, P selects the brush, and the button shows P');
  // give Eraser the key Fill uses: Fill loses it
  await page.click('#bKeys'); await page.click('#keyList button[data-action="tool.eraser"]'); await page.keyboard.press('g'); await page.keyboard.press('Escape');
  await page.keyboard.press('p'); await page.keyboard.press('g');
  ok(await page.evaluate(() => Datasetup.tool) === 'eraser' && await page.evaluate(() => Datasetup.keyOf('tool.fill')) === '', 'a key taken from another action leaves that action without a key (no double binding)');

  // ---------------- settings persist, and defaults
  await page.evaluate(() => { Datasetup.setSetting('size', 123); Datasetup.setSetting('growPx', 17); Datasetup.setSetting('viewColor', '#00ff88'); });
  await page.waitForTimeout(700);
  await page.evaluate(() => localStorage.clear());                // prove the server's copy is what brings them back
  await load();
  let p = await page.evaluate(() => ({ size: Datasetup.S.size, grow: Datasetup.S.growPx, col: Datasetup.S.viewColor, brushKey: Datasetup.keyOf('tool.brush'), shown: document.querySelector('#opts input[type=number][data-k="size"]').value }));
  ok(p.size === 123 && p.grow === 17 && p.col === '#00ff88' && p.brushKey === 'p' && p.shown === '123', 'after a reload with the browser’s storage cleared, settings and changed keys are still there', p);
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('bSaveDefaults')); await page.click('#bSaveDefaults');
  await page.evaluate(() => { Datasetup.setSetting('size', 9); Datasetup.setSetting('soft', 77); Datasetup.setTool('brush'); });
  await page.keyboard.press('Escape');
  await page.dblclick('#opts .og.on label.c:nth-child(2) > span');          // double-click "Softness"
  p = await page.evaluate(() => [Datasetup.S.soft, Datasetup.S.size]);
  ok(p[0] === 30 && p[1] === 9, 'double-clicking a setting’s name resets just that one', p);
  await page.click('#bResetTool');
  ok(await page.evaluate(() => Datasetup.S.size) === 123, 'the tool’s Reset returns to MY saved default (123), not the original 60');
  await page.evaluate(() => Datasetup.setSetting('growPx', 99)); await page.click('.card[data-keys^="growPx"] .rst');
  ok(await page.evaluate(() => Datasetup.S.growPx) === 17, 'a panel group’s ↺ resets that group to my defaults');
  page.once('dialog', d => d.accept());
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('bResetFactory')); await page.click('#bResetFactory');
  p = await page.evaluate(() => ({ size: Datasetup.S.size, grow: Datasetup.S.growPx, key: Datasetup.keyOf('tool.brush'), fill: Datasetup.keyOf('tool.fill'), user: Object.keys(Datasetup.user).length }));
  ok(p.size === 60 && p.grow === 4 && p.key === 'b' && p.fill === 'g' && p.user === 0, 'Reset all to original restores every setting and key and forgets my defaults', p);
  await page.keyboard.press('Escape');

  // ---------------- descriptions
  const tips = await page.evaluate(() => { const missing = []; document.querySelectorAll('button, [data-k], #fText, #fKind').forEach(el => { if (el.closest('#keyList')) return; const t = el.title || (el.closest('.c') || {}).title; if (!t) missing.push(el.id || el.dataset.k || el.textContent.trim().slice(0, 20)); }); return { missing, brush: document.querySelector('button.tool[data-tool="brush"]').title, save: document.getElementById('bSave').title }; });
  ok(tips.missing.length === 0 && /\(B\)$/.test(tips.brush) && /\(Ctrl\+S\)$/.test(tips.save), 'every control has a description, and it names the current key', tips);

  // screenshots
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.evaluate(() => { Datasetup.addShape(Datasetup.doc, { kind: 'rect', x0: 180, y0: 120, x1: 420, y1: 300 }, false); Datasetup.setTool('sam'); });
  const [qx, qy] = await scr(300, 210); await page.mouse.click(qx, qy); await idle();
  await page.waitForTimeout(3500);
  await page.screenshot({ path: 'shot_ui.png' });
  await page.click('#bKeys'); await page.screenshot({ path: 'shot_keys.png' });
  // ---------------- Settings in sections, and the box that finds a setting
  await page.setViewportSize({ width: 1366, height: 768 }); await page.keyboard.press('Escape'); await page.click('#bSettings'); await page.evaluate(() => Datasetup.secShow('general'));
  const secs = () => page.evaluate(() => ({ nav: [...document.querySelectorAll('#setNav button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(), open: [...document.querySelectorAll('#setBody section')].filter(s => !s.hidden).map(s => s.dataset.sec).join(),
    seen: [...document.querySelectorAll('#setBody [data-k], #setBody button')].filter(el => el.offsetParent).map(el => el.dataset.k || el.id), none: document.getElementById('setNone').hidden, box: (() => { const r = document.getElementById('popSettings').getBoundingClientRect(); return [Math.round(r.width), r.bottom <= innerHeight, r.left >= 0]; })() }));
  let sx = await secs();
  ok(sx.nav === 'General*,Display,Files and folders,Masks,Tags and captions,Tag help,AI tools' && sx.open === 'general' && sx.seen.includes('warnUnsaved') && !sx.seen.includes('maskSuffix'), 'Settings lists seven sections and shows one at a time', sx.nav);
  ok(sx.box[0] === 600 && sx.box[1] && sx.box[2], 'the panel is 600 wide and fits a 1366 × 768 window', sx.box);
  await page.click('#setNav button[data-sec="masks"]'); sx = await secs(); const h1 = await page.evaluate(() => document.getElementById('popSettings').offsetHeight);
  await page.click('#setNav button[data-sec="help"]'); const h2 = await page.evaluate(() => document.getElementById('popSettings').offsetHeight);
  ok(sx.open === 'masks' && sx.seen.includes('maskSuffix') && sx.seen.includes('pngLevel') && !sx.seen.includes('warnUnsaved') && h1 === h2, 'a click on a section shows its settings, and the panel keeps its height', [sx.open, h1, h2]);
  ok(await page.evaluate(() => [...document.querySelectorAll('#setBody [data-k], #setBody [data-color]')].every(el => el.closest('section[data-sec]'))) , 'every setting is in a section');
  await page.fill('#setQ', 'folder'); sx = await secs();
  ok(sx.open.split(',').length >= 3 && sx.seen.includes('bakDir') && sx.seen.includes('maskWhere') && sx.seen.includes('subfolders') && !sx.seen.includes('viewOpacity') && !sx.nav.includes('*'), 'the box finds settings by name in every section at once', sx.open);
  await page.fill('#setQ', 'marching'); sx = await secs();
  ok(sx.open === 'display' && sx.seen.join() === 'selAnts', 'down to a single one', sx.seen);
  await page.fill('#setQ', 'computer stops'); sx = await secs(); ok(sx.seen.join() === 'recover', 'descriptions are searched too', sx.seen);
  await page.fill('#setQ', 'qqqq'); sx = await secs(); ok(sx.open === '' && !sx.none, 'and says so when nothing has it');
  await page.fill('#setQ', ''); sx = await secs(); ok(sx.open === 'help' && sx.nav.includes('Tag help*') && sx.none, 'emptied, it shows the section that was open');
  await page.fill('#setQ', 'opacity'); await page.click('#setNav button[data-sec="files"]'); sx = await secs();
  ok(sx.open === 'files' && await page.inputValue('#setQ') === '' && sx.seen.includes('renOne'), 'a click on a section leaves the search');
  await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await page.click('#bSettings'); sx = await secs();
  ok(sx.open === 'files', 'the section last open is open the next time', sx.open); await page.keyboard.press('Escape');

  // ---------------- the status bar's zoom and memory figures, and the memory panel
  await page.waitForTimeout(900);
  let sb = await page.evaluate(() => [...document.querySelector('footer').children].filter(x => x.textContent.trim()).map(x => x.id + ':' + x.textContent.trim()));
  ok(sb.length === 5 && /^sDims:image \d+×\d+ mask/.test(sb[1]) && /^sZoom:zoom \d+%$/.test(sb[2]) && /^sHist:undo/.test(sb[3]) && /^sMem:memory [\d.]+ MB$/.test(sb[4]), 'the zoom, with its word, follows the image size; memory comes last', sb);
  let mpx = await page.evaluate(() => Datasetup.memParts());
  ok(mpx.thumbs > 0 && mpx.image > 0 && mpx.masks > 0 && mpx.total === mpx.masks + mpx.undo + mpx.thumbs + mpx.image + mpx.text + mpx.lists + mpx.erase, 'the memory figure counts thumbnails and the image on screen with the masks', mpx);
  ok(await page.evaluate(() => document.getElementById('popMem').hidden && !!document.getElementById('sMem').title), 'the figure is a button with a description');
  await page.click('#sMem');
  let mm = await page.evaluate(() => { const p = document.getElementById('popMem'); return { open: !p.hidden, title: document.getElementById('memTitle').textContent, status: document.getElementById('sMem').textContent, rows: [...p.querySelectorAll('.ovrows .l')].map(x => x.textContent).join('|'), caps: [...p.querySelectorAll('.ovrows .n')].map(x => x.textContent).join('|'), free: [...p.querySelectorAll('.memplain span:not(.n)')].map(x => x.textContent).join('|'), bottom: Math.round(innerHeight - p.getBoundingClientRect().bottom), fits: p.scrollHeight <= p.clientHeight + 1 }; });
  ok(mm.open && mm.title === 'Memory: ' + mm.status.replace('memory ', '') && mm.rows === 'Masks and undo|Thumbnails' && /of 1,024 MB\|[\d.]+ of 256 MB$/.test(mm.caps) && /The image on screen/.test(mm.free) && !/erase/.test(mm.free) && mm.bottom > 20 && mm.bottom < 60 && mm.fits,
    'a click opens a panel above it: the same total, the two limits with what they hold, and the rest without the rows that are empty', mm);
  await page.evaluate(() => Datasetup.memNote('test', 5 * 1048576 / 4, () => true)); await page.waitForTimeout(1300);
  mm = await page.evaluate(() => [...document.querySelectorAll('#popMem .memplain span')].map(x => x.textContent).join('|'));
  ok(/Tag lists and dictionaries\|\d+\.\d MB/.test(mm) && (await page.evaluate(() => Datasetup.memParts().lists)) >= 5 * 1048576, 'the panel keeps itself up to date while it is open', mm);
  await page.click('#popMem a'); await page.waitForTimeout(250);
  ok(await page.evaluate(() => document.getElementById('popMem').hidden && !document.getElementById('popSettings').hidden && document.querySelector('[data-k="memMB"]').getBoundingClientRect().height > 0), 'its link opens Settings at the memory limit');
  await page.keyboard.press('Escape'); await page.click('#sMem'); await page.keyboard.press('Escape');
  ok(await page.evaluate(() => document.getElementById('popMem').hidden), 'Esc closes the panel');
  await page.evaluate(() => Datasetup.setWorkspace('tags')); await page.waitForTimeout(300);
  sb = await page.evaluate(() => [...document.querySelector('footer').children].filter(x => x.textContent.trim()).map(x => x.id).join());
  ok(sb === 'sName,sDims,sZoom,sMem', 'in Tags & captions the memory figure is there too', sb);
  await page.evaluate(() => Datasetup.setWorkspace('masks'));

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
