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
  const press = async id => { await page.evaluate(i => document.getElementById(i).click(), id); await idle(); };
  const scr = (x, y) => page.evaluate(([x, y]) => { const r = document.getElementById('view').getBoundingClientRect(), v = MaskStudio.view; return [r.left + v.ox + x * v.scale, r.top + v.oy + y * v.scale]; }, [x, y]);
  const at = (x, y) => page.evaluate(([x, y]) => { const d = MaskStudio.doc; return d.mask[y * d.w + x]; }, [x, y]);
  const set = (o) => page.evaluate(o => { for (const k in o) MaskStudio.setSetting(k, o[k]); }, o);
  const drag = async (a, b, o = {}) => { let [x, y] = await scr(...a); await page.mouse.move(x, y); if (o.shift) await page.keyboard.down('Shift'); await page.mouse.down(); [x, y] = await scr(...b); await page.mouse.move(x, y, { steps: 6 }); await page.mouse.up(); if (o.shift) await page.keyboard.up('Shift'); };
  const click = async (x, y, o = {}) => { const [sx, sy] = await scr(x, y); if (o.shift) await page.keyboard.down('Shift'); await page.mouse.click(sx, sy, o); if (o.shift) await page.keyboard.up('Shift'); };
  // two white squares: A at 100..199, B at 350..449 (both y 200..299)
  const two = () => page.evaluate(() => { const d = MaskStudio.doc; d.mask.fill(0); d.sel = null; for (let y = 200; y < 300; y++) { for (let x = 100; x < 200; x++) d.mask[y * d.w + x] = 255; for (let x = 350; x < 450; x++) d.mask[y * d.w + x] = 255; } MaskStudio.selectNone(); });
  const edges = () => page.evaluate(() => { const d = MaskStudio.doc, row = 250 * d.w, f = (a, b, s) => { for (let x = a; x !== b; x += s) if (d.mask[row + x] >= 128) return x; return -1; }; return { aL: f(0, 300, 1), aR: f(299, 0, -1), bL: f(300, 599, 1), bR: f(599, 300, -1) }; });

  // ---------------- box selection limits Grow
  await two(); await set({ growPx: 10, growSoft: 0, selMode: 'rect' });
  await page.keyboard.press('v');
  ok(await page.evaluate(() => MaskStudio.tool) === 'select', 'V selects the Select tool');
  await drag([60, 150], [260, 350]);
  let r = await page.evaluate(() => ({ sel: MaskStudio.doc.sel && MaskStudio.doc.sel.type, n: MaskStudio.doc.sel.shapes.length, scope: document.getElementById('scopeText').textContent }));
  ok(r.sel === 'region' && r.n === 1 && /inside the selection/.test(r.scope), 'dragging a box makes a selection, and the panel says actions apply inside it', r);
  await press('bGrow'); r = await edges();
  ok(r.aL === 90 && r.aR === 209 && r.bL === 350 && r.bR === 449, 'Grow 10 px: the square inside the selection grows, the one outside does not', r);
  // ---------------- move and resize the selection instead of redrawing it
  await drag([160, 170], [410, 170]);                                     // drag from inside the selection: moves it 250 px right
  r = await page.evaluate(() => MaskStudio.doc.sel.shapes[0]);
  ok(Math.abs(r.x0 - 310) < 2 && Math.abs(r.x1 - 510) < 2 && Math.abs(r.y0 - 150) < 2, 'dragging inside a selection moves it', r);
  // a resize handle sits a little outside the shape's box: take hold of it there and move it by (dx, dy) mask pixels
  const hdrag = async (fx, fy, dx, dy) => { const h = await page.evaluate(([fx, fy]) => MaskStudio.handleAt(MaskStudio.shapeBox(MaskStudio.doc.sel.shapes[0]), fx, fy), [fx, fy]); await drag([h.x, h.y], [h.x + dx, h.y + dy]); };
  await hdrag(1, 0.5, -40, 0);                                            // its right-middle handle: 40 px narrower
  r = await page.evaluate(() => MaskStudio.doc.sel.shapes[0]);
  ok(Math.abs(r.x1 - 470) < 2 && Math.abs(r.x0 - 310) < 2, 'dragging a handle resizes it', r);
  await press('bGrow'); r = await edges();
  ok(r.bL === 340 && r.bR === 459 && r.aL === 90, 'after moving, Grow acts on the other square', r);
  // ---------------- invert, erase inside
  await two(); await drag([60, 150], [260, 350]);
  await page.keyboard.press('Shift+V');
  ok(await page.evaluate(() => MaskStudio.doc.sel.inv && /outside/.test(document.getElementById('scopeText').textContent)), 'Shift+V inverts the selection');
  await page.keyboard.press('Control+x');  await idle();
  ok(await at(150, 250) === 255 && await at(400, 250) === 0, 'Ctrl+X erases inside the (inverted) selection: square B goes, square A stays', [await at(150, 250), await at(400, 250)]);
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => MaskStudio.doc.sel === null && /whole mask/.test(document.getElementById('scopeText').textContent)), 'Esc drops the selection');
  // ---------------- a smooth-curve selection, then adding a second shape with Shift
  await two(); await set({ selMode: 'spline' });
  for (const q of [[150, 150], [260, 250], [150, 350], [40, 250]]) await click(...q);
  await page.keyboard.press('Enter');
  await set({ selMode: 'rect' }); await drag([330, 180], [470, 320], { shift: true });
  r = await page.evaluate(() => MaskStudio.doc.sel.shapes.map(s => s.kind));
  ok(r.join() === 'spline,rect', 'a curve selection, plus a box added with Shift, are both kept', r);
  await press('bSelErase');
  ok(await at(150, 250) === 0 && await at(400, 250) === 0, 'Erase inside clears both selected regions');
  await page.keyboard.press('Control+z');
  // drag one control point of the curve
  await drag([260, 250], [300, 250]);
  r = await page.evaluate(() => MaskStudio.doc.sel.shapes[0].pts[1]);
  ok(Math.abs(r.x - 300) < 2, 'a curve’s own points can be dragged to reshape it', r);

  // ---------------- selecting mask areas by clicking them
  await two(); await set({ selMode: 'objects', growPx: 10, growSoft: 0 });
  await click(150.5, 250.5);
  r = await page.evaluate(() => ({ t: MaskStudio.doc.sel.type, n: MaskStudio.doc.sel.cov.reduce((a, v) => a + (v ? 1 : 0), 0), scope: document.getElementById('scopeText').textContent }));
  ok(r.t === 'objects' && r.n === 10000 && /selected mask areas/.test(r.scope), 'clicking a masked area selects all of it (10,000 pixels)', r);
  await press('bGrow'); await press('bGrow'); r = await edges();
  ok(r.aL === 80 && r.aR === 219 && r.bL === 350 && r.bR === 449, 'Grow twice: only the clicked area grows (20 px), with no box drawn', r);
  await click(400.5, 250.5, { shift: true });
  await set({ growPx: 5 }); await press('bShrink'); r = await edges();
  ok(r.aL === 85 && r.bL === 355 && r.bR === 444, 'Shift-click adds the second area; Shrink then acts on both', r);
  await click(150.5, 250.5, { shift: true });                              // take A out again
  await press('bSelErase');
  ok(await at(400, 250) === 0 && await at(150, 250) === 255 && await page.evaluate(() => MaskStudio.doc.sel === null), 'Shift-click removes an area from the selection; Erase inside then deletes only the remaining one');
  await click(300, 100);
  ok(await page.evaluate(() => MaskStudio.doc.sel === null), 'clicking empty space selects nothing');

  // ---------------- lines and curve selections: points come before resize handles; points can be added and removed
  {
    const drag2 = async (a, b) => { let [x, y] = await scr(...a); await page.mouse.move(x, y); await page.mouse.down(); [x, y] = await scr(...b); await page.mouse.move(x, y, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(80); };
    const pts = () => page.evaluate(() => MaskStudio.doc.sel.shapes[0].pts.map(q => [Math.round(q.x), Math.round(q.y)]));
    const make = (kind) => page.evaluate((kind) => { MaskStudio.doc.mask.fill(0); MaskStudio.selectNone(); MaskStudio.addShape(MaskStudio.doc, { kind, pts: [{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 300 }, { x: 100, y: 300 }] }, false); }, kind);
    await set({ selMode: 'poly' }); await page.keyboard.press('v'); await page.waitForTimeout(250);     // the options bar changes height, and the image is re-seated: wait for that
    await make('poly'); await page.waitForTimeout(60); await drag2([100, 100], [60, 140]); let q = await pts();
    ok(q.length === 4 && q[0].join() === '60,140' && q[1].join() === '300,100' && q[2].join() === '300,300' && q[3].join() === '100,300', 'a point lying on a resize handle is the one that is moved: only that point changes, the shape is not resized', q);
    await make('poly'); await drag2([160, 100], [160, 60]); q = await pts();
    ok(q.length === 5 && q[1].join() === '160,60' && q[0].join() === '100,100' && q[2].join() === '300,100', 'pressing on the outline adds a point there, already held: dragging moves it', q);
    { const [x, y] = await scr(160, 60); await page.keyboard.down('Alt'); await page.mouse.click(x, y); await page.keyboard.up('Alt'); await page.waitForTimeout(80); }
    q = await pts();
    ok(q.length === 4 && q[1].join() === '300,100', 'Alt-click on a point removes it', q);
    await page.evaluate(() => { MaskStudio.selectNone(); MaskStudio.addShape(MaskStudio.doc, { kind: 'poly', pts: [{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 200, y: 300 }] }, false); });
    { const [x, y] = await scr(200, 300); await page.keyboard.down('Alt'); await page.mouse.click(x, y); await page.keyboard.up('Alt'); await page.waitForTimeout(80); }
    ok((await pts()).length === 3 && /at least three/.test(await page.evaluate(() => document.getElementById('toast').textContent)), 'a shape keeps at least three points');
    await make('spline'); const on = await page.evaluate(() => { const o = MaskStudio.splinePoints(MaskStudio.doc.sel.shapes[0].pts); let b = o[0]; for (const p of o) if (Math.abs(p.x - 150) < Math.abs(b.x - 150) && p.y < 200) b = p; return [b.x, b.y]; });
    await drag2(on, [150, 40]); q = await pts();
    ok(q.length === 5 && q[1].join() === '150,40', 'the same on a curve: a point is added on the curve between its two neighbours', q);
    await drag2([200, 200], [220, 210]); q = await pts();
    ok(q.length === 5 && q[0].join() === '120,110', 'dragging inside still moves the whole shape', q);
    // the square handles sit outside the shape, so a point exactly where one used to be leaves both usable
    await page.evaluate(() => { MaskStudio.selectNone(); MaskStudio.addShape(MaskStudio.doc, { kind: 'poly', pts: [{ x: 100, y: 100 }, { x: 200, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 300 }, { x: 100, y: 300 }] }, false); });
    const where = await page.evaluate(() => { const b = MaskStudio.shapeBox(MaskStudio.doc.sel.shapes[0]), v = MaskStudio.view, n = MaskStudio.handleAt(b, 0.5, 0), nw = MaskStudio.handleAt(b, 0, 0); return { n: [(b.y0 - n.y) * v.scale, n.x], nw: [(b.x0 - nw.x) * v.scale, (b.y0 - nw.y) * v.scale] }; });
    ok(Math.abs(where.n[0] - 9.5) < 0.01 && where.n[1] === 200 && Math.abs(where.nw[0] - 9.5) < 0.01 && Math.abs(where.nw[1] - 9.5) < 0.01, 'each square handle sits about 10 screen pixels outside the box', where);
    await drag2([200, 100], [200, 70]); q = await pts();
    ok(q.length === 5 && q[1].join() === '200,70' && q[3].join() === '300,300', 'a point at the middle of the top edge is moved as a point', q);
    await page.evaluate(() => { MaskStudio.doc.sel.shapes[0].pts[1] = { x: 200, y: 100 }; MaskStudio.doc.sel.cov = null; });
    await hdrag(0.5, 0, 0, -50); q = await pts();
    ok(q.length === 5 && q[0].join() === '100,50' && q[1].join() === '200,50' && q[3].join() === '300,300', 'and the top-middle square handle, just above it, still resizes the shape', q);
    await set({ handleSize: 21 }); await page.waitForTimeout(80);
    const big = await page.evaluate(() => { const b = MaskStudio.shapeBox(MaskStudio.doc.sel.shapes[0]), v = MaskStudio.view, n = MaskStudio.handleAt(b, 0.5, 0); return (b.y0 - n.y) * v.scale; });
    await hdrag(1, 1, 30, 30); q = await pts(); const far = await page.evaluate(() => MaskStudio.shapeBox(MaskStudio.doc.sel.shapes[0]));
    ok(Math.abs(big - 16.5) < 0.01 && Math.round(far.x1) === 330 && Math.round(far.y1) === 330, 'a larger handle size moves the handles further out, and they still work', [big, far]);
    await set({ handleSize: 7 });
    const fitKey = await page.evaluate(() => document.querySelector('#bFit kbd').textContent);
    ok(fitKey === 'F', 'the Fit button shows its key like the tools beside it', fitKey);
    const hint = await page.evaluate(() => document.getElementById('selHint').textContent);
    ok(/Click its outline to add a point; Alt-click a point to remove it/.test(hint), 'the hint under the tools says how', hint);
    await page.keyboard.press('Escape'); await set({ selMode: 'rect' });
  }

  // ---------------- clicking mask areas: joined at half strength or more, each with its own soft edge
  {
    const scene = (soft, line) => page.evaluate(([soft, line]) => { const d = MaskStudio.doc, W = d.w, m = d.mask; m.fill(0); MaskStudio.selectNone();
      const blob = (cx, cy, rr) => { for (let y = 0; y < d.h; y++) for (let x = 0; x < W; x++) { const q = Math.hypot(x - cx, y - cy); const v = q <= rr ? 255 : soft ? Math.max(0, Math.round(255 * (1 - (q - rr) / soft))) : 0; if (v > m[y * W + x]) m[y * W + x] = v; } };
      blob(180, 300, 90); blob(430, 300, 90); if (line) for (let x = 180; x < 430; x++) m[300 * W + x] = Math.max(m[300 * W + x], 3); }, [soft, line]);
    const cov = () => page.evaluate(() => { const d = MaskStudio.doc, s = d.sel, W = d.w; if (!s) return null; const c = s.cov; return { type: s.type, left: c[300 * W + 180], right: c[300 * W + 430], ownEdge: c[300 * W + 285], otherEdge: c[300 * W + 325], valley: c[300 * W + 305] }; });
    await set({ selMode: 'objects' }); await page.keyboard.press('v');
    await scene(0, false); await click(180, 300); let o = await cov();
    ok(o && o.type === 'objects' && o.left === 255 && o.right === 0, 'Clicking mask areas: a click selects that area and not the other', o);
    await click(430, 300, { shift: true }); o = await cov(); const both = o.left === 255 && o.right === 255;
    await click(180, 300, { shift: true }); o = await cov();
    ok(both && o.left === 0 && o.right === 255, 'Shift-click adds an area, and Shift-click on a selected one takes it out', o);
    await scene(40, false); await click(180, 300); o = await cov();
    ok(o.left === 255 && o.right === 0 && o.ownEdge === 255 && o.otherEdge === 0, 'two areas whose faint soft edges touch are separate; the selected one keeps its own soft edge', o);
    await click(292, 300); o = await cov();
    ok(o && o.left === 255 && o.right === 0, 'a click on an area’s soft edge selects that area', o);
    await scene(0, true); await click(180, 300); o = await cov();
    ok(o.left === 255 && o.right === 0, 'a near-invisible trace between two areas does not join them', o);
    await scene(40, false); await click(180, 300); await page.evaluate(() => document.getElementById('bSelErase').click()); await idle();
    const left = await page.evaluate(() => { const d = MaskStudio.doc, W = d.w; let n = 0; for (let y = 0; y < d.h; y++) for (let x = 0; x < 300; x++) if (d.mask[y * W + x]) n++; return [n, d.mask[300 * W + 430]]; });
    ok(left[0] === 0 && left[1] === 255, 'Erase inside removes the selected area with its soft edge, and leaves the other', left);
    // the outline of selected areas, and the selection's colour
    await page.evaluate(() => { const d = MaskStudio.doc, W = d.w; d.mask.fill(0); MaskStudio.selectNone(); for (let y = 100; y < 200; y++) for (let x = 100; x < 250; x++) d.mask[y * W + x] = 255; for (let y = 300; y < 340; y++) for (let x = 300; x < 340; x++) d.mask[y * W + x] = 255; for (let y = 130; y < 150; y++) for (let x = 150; x < 180; x++) d.mask[y * W + x] = 0; });
    await click(110, 110);
    const o1 = await page.evaluate(() => { const o = MaskStudio.areaOutline(MaskStudio.doc); return [o.loops, o.segments]; });
    await click(310, 310, { shift: true });
    const o2 = await page.evaluate(() => { const o = MaskStudio.areaOutline(MaskStudio.doc); return [o.loops, o.segments]; });
    ok(o1[0] === 2 && o1[1] <= 10 && o2[0] === 3 && o2[1] <= 15, 'the outline follows the selected areas: a rectangle with a hole is two loops of straight runs, and a second area adds a third', [o1, o2]);
    const px = (x, y) => page.evaluate(async ([x, y]) => { const c = document.getElementById('view'), r = c.getBoundingClientRect(), v = MaskStudio.view, k = c.width / r.width; const g = c.getContext('2d').getImageData(Math.round((v.ox + x * v.scale) * k), Math.round((v.oy + y * v.scale) * k), 1, 1).data; return [g[0], g[1], g[2]]; }, [x, y]);
    await set({ selAnts: false, selColor: '#28d2ff', viewOpacity: 100 }); await page.waitForTimeout(150); const blue = await px(120, 120);
    await set({ selColor: '#ffe000' }); await page.waitForTimeout(150); const yellow = await px(120, 120);
    ok(blue[2] > 200 && blue[0] < 120 && yellow[0] > 200 && yellow[1] > 180 && yellow[2] < 120, 'the selection colour setting recolours the selected areas', [blue, yellow]);
    await set({ selAnts: true }); await page.waitForTimeout(150);
    const edge1 = await page.evaluate(() => document.getElementById('view').toDataURL()); await page.waitForTimeout(260);
    const edge2 = await page.evaluate(() => document.getElementById('view').toDataURL());
    await set({ selAnts: false }); await page.waitForTimeout(200);
    const still1 = await page.evaluate(() => document.getElementById('view').toDataURL()); await page.waitForTimeout(260);
    const still2 = await page.evaluate(() => document.getElementById('view').toDataURL());
    ok(edge1 !== edge2 && still1 === still2, 'with the moving outline on, the picture keeps changing; with it off, it is still');
    await page.evaluate(() => { MaskStudio.resetAll(false); MaskStudio.setWorkspace('masks'); });
    await page.keyboard.press('Escape'); await set({ selMode: 'rect' });
  }

  // ---------------- clean up: fill holes
  await page.evaluate(() => { const d = MaskStudio.doc, W = d.w, m = d.mask; m.fill(0); MaskStudio.selectNone();
    const rect = (x0, y0, x1, y1, v) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * W + x] = v; };
    rect(100, 100, 400, 400, 255);
    rect(150, 150, 153, 153, 0); rect(200, 160, 202, 162, 0);              // pinholes
    rect(120, 300, 380, 302, 0);                                           // a thin enclosed gap, 2 px
    rect(250, 180, 300, 230, 0);                                           // a real 50 px hole
    rect(100, 250, 104, 260, 0);                                           // a 4 px notch open to the outside
    rect(450, 100, 550, 200, 140); rect(490, 140, 493, 143, 0); });        // a grey area with a pinhole
  const snapshot = () => page.evaluate(() => Array.from(MaskStudio.doc.mask));
  const pre = await snapshot();
  await set({ cleanPx: 6 }); await press('bHoles');
  r = { pin: await at(151, 151), pin2: await at(200, 160), gap: await at(250, 300), big: await at(275, 205), notch: await at(101, 255), greyPin: await at(491, 141) };
  ok(r.pin === 255 && r.pin2 === 255 && r.gap === 255, 'Fill holes (up to 6 px): pinholes and a thin enclosed gap are filled', r);
  ok(r.big === 0 && r.notch === 0, 'a 50 px hole and a notch open to the outside are left alone', r);
  ok(r.greyPin === 140, 'a hole in a grey area is filled with that grey, not white', r.greyPin);
  const post = await snapshot(); let other = 0; for (let i = 0; i < pre.length; i++) if (pre[i] !== post[i] && pre[i] !== 0) other++;
  ok(other === 0, 'no existing mask pixel was changed by Fill holes (plain holes, no grey ring)', other);
  await set({ cleanPx: 60 }); await press('bHoles');
  ok(await at(275, 205) === 255, 'raising the size to 60 fills the 50 px hole too');

  // ---------------- fill holes: the grey ring round a hole goes to the level of the solid mask too
  await page.evaluate(() => { const d = MaskStudio.doc, W = d.w, m = d.mask; m.fill(0); MaskStudio.selectNone();
    const rect = (x0, y0, x1, y1, v) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * W + x] = v; };
    for (let k = 0; k < 6; k++) rect(100 - 6 + k, 100 - 6 + k, 400 + 6 - k, 400 + 6 - k, 40 + k * 36);   // soft outer edge: 40,76,112,148,184,220
    rect(100, 100, 400, 400, 255);
    rect(196, 196, 207, 207, 150); rect(198, 198, 205, 205, 200); rect(200, 200, 203, 203, 0);            // hole with a two-step grey ring
    rect(104, 250, 107, 253, 0); rect(103, 249, 108, 254, 170); rect(104, 250, 107, 253, 0);              // ringed hole 4 px inside the edge
    rect(450, 100, 550, 200, 140); rect(488, 138, 495, 145, 130); rect(490, 140, 493, 143, 0); });       // grey area, hole ringed with a fainter grey
  const preRing = await snapshot();
  await set({ cleanPx: 6 }); await press('bHoles');
  const postRing = await snapshot();
  r = await page.evaluate(() => { const d = MaskStudio.doc, W = d.w, m = d.mask; let grey = 0;
    for (let y = 190; y < 215; y++) for (let x = 190; x < 215; x++) if (m[y * W + x] !== 255) grey++;
    let grey2 = 0; for (let y = 249; y < 254; y++) for (let x = 103; x < 108; x++) if (m[y * W + x] !== 255) grey2++;
    let g3 = 0; for (let y = 130; y < 153; y++) for (let x = 480; x < 503; x++) if (m[y * W + x] !== 140) g3++;
    return { grey, grey2, g3 }; });
  ok(r.grey === 0, 'a hole in a white area and its grey ring all become white', r.grey);
  ok(r.grey2 === 0, 'so does a ringed hole a few pixels inside the edge', r.grey2);
  ok(r.g3 === 0, 'in a grey area the hole and its fainter ring become that grey, not white', r.g3);
  { const W = await page.evaluate(() => MaskStudio.doc.w); let edge = 0, lowered = 0;
    for (let i = 0; i < preRing.length; i++) { const x = i % W, y = (i / W) | 0; if (postRing[i] < preRing[i]) lowered++;
      if (preRing[i] !== postRing[i] && x < 460 && (x < 100 || x >= 400 || y < 100 || y >= 400)) edge++; }
    ok(edge === 0 && lowered === 0, 'the soft outer edge is untouched and nothing was made darker', [edge, lowered]); }
  await page.keyboard.press('Control+z');
  ok(JSON.stringify(await snapshot()) === JSON.stringify(preRing), 'undo puts the holes and rings back');

  // ---------------- fill holes: faint dimples (never below 128) are raised too
  await page.evaluate(() => { const d = MaskStudio.doc, W = d.w, m = d.mask; m.fill(0); MaskStudio.selectNone();
    const rect = (x0, y0, x1, y1, v) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * W + x] = v; };
    for (let k = 0; k < 6; k++) rect(100 - 6 + k, 100 - 6 + k, 400 + 6 - k, 400 + 6 - k, 40 + k * 36);
    rect(100, 100, 400, 400, 255);
    rect(200, 200, 204, 204, 180); rect(300, 150, 303, 153, 230); rect(102, 300, 105, 303, 200);          // dimples, one near the edge
    rect(250, 250, 300, 300, 180);                                                                        // a deliberate 50 px grey patch
    rect(450, 100, 550, 200, 140); rect(490, 140, 493, 143, 131); });                                     // grey area with a fainter dimple
  const preDim = await snapshot();
  await set({ cleanPx: 6 }); await press('bHoles');
  const postDim = await snapshot();
  r = { a: await at(201, 201), b: await at(301, 151), c: await at(103, 301), patch: await at(275, 275), g: await at(491, 141) };
  ok(r.a === 255 && r.b === 255 && r.c === 255, 'faint grey dimples in a white area become white', r);
  ok(r.patch === 180, 'a 50 px grey patch is left alone', r.patch);
  ok(r.g === 140, 'a dimple in a grey area is raised to that grey', r.g);
  { const W = await page.evaluate(() => MaskStudio.doc.w); let edge = 0, lowered = 0;
    for (let i = 0; i < preDim.length; i++) { const x = i % W, y = (i / W) | 0; if (postDim[i] < preDim[i]) lowered++;
      if (preDim[i] !== postDim[i] && x < 460 && (x < 100 || x >= 400 || y < 100 || y >= 400)) edge++; }
    ok(edge === 0 && lowered === 0, 'the soft outer edge is still untouched', [edge, lowered]); }

  // ---------------- clean up: remove specks
  await page.evaluate(() => { const d = MaskStudio.doc, W = d.w, m = d.mask; m.fill(0);
    const rect = (x0, y0, x1, y1, v) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * W + x] = v; };
    rect(100, 100, 300, 300, 255);                                         // the real area
    rect(300, 200, 360, 202, 255);                                         // a thin line ATTACHED to it
    rect(400, 100, 403, 103, 255); rect(450, 130, 452, 132, 255);          // dots
    rect(380, 300, 520, 302, 255);                                         // an isolated thin line
    rect(420, 400, 450, 430, 255); });                                     // a 30 px patch
  const pre2 = await snapshot();
  await set({ cleanPx: 6 }); await press('bSpecks');
  r = { dot: await at(401, 101), dot2: await at(450, 130), line: await at(450, 300), patch: await at(435, 415), attached: await at(330, 200), corner: await at(100, 100), corner2: await at(299, 299) };
  ok(r.dot === 0 && r.dot2 === 0 && r.line === 0, 'Remove specks (up to 6 px): isolated dots and a thin line are removed', r);
  ok(r.patch === 255 && r.attached === 255 && r.corner === 255 && r.corner2 === 255, 'a 30 px patch stays; the main area keeps its corners and the thin line attached to it', r);
  const post2 = await snapshot(); let grown = 0; for (let i = 0; i < pre2.length; i++) if (post2[i] > pre2[i]) grown++;
  ok(grown === 0, 'Remove specks never adds mask', grown);
  await set({ cleanPx: 40 }); await press('bSpecks');
  ok(await at(435, 415) === 0 && await at(200, 200) === 255, 'raising the size to 40 removes the 30 px patch and still keeps the main area');
  // limited to a selection
  await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z');
  await set({ selMode: 'rect', cleanPx: 6 }); await drag([390, 90], [420, 115]); await press('bSpecks');
  ok(await at(401, 101) === 0 && await at(450, 130) === 255, 'with a selection, Remove specks only acts inside it', [await at(401, 101), await at(450, 130)]);
  await page.keyboard.press('Escape');

  // ---------------- SAM click stops at existing mask
  r = await page.evaluate(() => {
    const d = MaskStudio.doc, W = d.w, m = d.mask; m.fill(0); MaskStudio.selectNone();
    for (let k = 0; k < 400; k++) m[(100 + k) * W + (100 + k)] = 255;                        // a one-pixel diagonal line: the wall
    const mk = () => { const f = new Uint8Array(W * d.h); for (let y = 150; y < 450; y++) for (let x = 150; x < 450; x++) f[y * W + x] = 255; return f; };   // what "SAM" found: a square across the wall
    const run = (o, c) => { for (const k in o) MaskStudio.S[k] = o[k]; const t = MaskStudio.tidyFound(d, mk(), c), a = (x, y) => t[y * W + x]; return [a(400, 200), a(200, 400)]; };
    return { off: run({ samStop: 'off', samConnected: false, samHoles: false, samGap: 0 }, { x: 400, y: 200 }), on: run({ samStop: 'all' }, { x: 400, y: 200 }), otherSide: run({ samStop: 'all' }, { x: 200, y: 400 }), withGap: run({ samStop: 'all', samConnected: true, samGap: 12 }, { x: 400, y: 200 }) };
  });
  ok(r.off.join() === '255,255', 'option off: SAM’s area crosses the painted line', r.off);
  ok(r.on.join() === '255,0' && r.otherSide.join() === '0,255', 'Stop at existing mask: the area stays on the clicked side of a one-pixel diagonal line', [r.on, r.otherSide]);
  ok(r.withGap.join() === '255,0', 'it still holds when Bridge gaps is on', r.withGap);
  await page.evaluate(() => { MaskStudio.setSetting('samStop', 'all'); MaskStudio.setSetting('samConnected', false); MaskStudio.setSetting('samGap', 0); MaskStudio.setSetting('samHoles', false); const d = MaskStudio.doc; d.mask.fill(0); for (let y = 0; y < d.h; y++) { d.mask[y * d.w + 300] = 255; d.mask[y * d.w + 301] = 255; } });
  await page.keyboard.press('s'); await click(250.5, 300.5); await idle();   // the stand-in model returns a 200 px disc centred on the click, crossing x=300
  ok(await at(240, 300) === 255 && await at(320, 300) === 0 && await at(300, 300) === 255, 'through the real click path: the added area stops at the painted line', [await at(240, 300), await at(320, 300)]);
  await set({ samStop: 'off' });

  // ---------------- SAM inside an arbitrary selection; adjusting it from SAM click
  await page.evaluate(() => { const d = MaskStudio.doc; d.mask.fill(0); MaskStudio.selectNone(); MaskStudio.setSetting('samMode', 'add'); MaskStudio.setSetting('grey', 255);
    MaskStudio.addShape(d, { kind: 'poly', pts: [{ x: 150, y: 150 }, { x: 450, y: 150 }, { x: 300, y: 450 }] }, false); });      // a triangle, point down
  r = await page.evaluate(() => { const a = MaskStudio.samArea(MaskStudio.doc); return [a.x, a.y, a.w, a.h]; });
  ok(Math.abs(r[0] - 150) <= 1 && Math.abs(r[1] - 150) <= 1 && Math.abs(r[2] - 300) <= 2 && Math.abs(r[3] - 300) <= 2, 'for a triangular selection SAM is sent the rectangle around it', r);
  await page.keyboard.press('s');
  await page.evaluate(() => { MaskStudio.setSetting('samInc', 'thing'); MaskStudio.setSetting('samExc', ''); }); await press('bSamText');   // the stand-in model answers with the middle half of the rectangle: a square 225..375
  r = await page.evaluate(() => { const d = MaskStudio.doc, at = (x, y) => d.mask[y * d.w + x]; return { centre: at(300, 300), insideBoth: at(300, 240), squareCornerOutsideTriangle: at(230, 370), outside: at(100, 300) }; });
  ok(r.centre === 255 && r.insideBoth === 255 && r.squareCornerOutsideTriangle === 0 && r.outside === 0, 'what SAM finds is kept only where the selection is: the part of its square outside the triangle is dropped', r);
  await click(160.5, 440.5); await idle();
  ok(/inside the selection/.test(await page.evaluate(() => document.getElementById('toast').textContent)), 'a click inside the rectangle but outside the triangle is refused');
  await page.evaluate(() => { const d = MaskStudio.doc; d.mask.fill(0); MaskStudio.setSetting('selMode', 'objects'); for (let y = 200; y < 300; y++) for (let x = 100; x < 200; x++) d.mask[y * d.w + x] = 255; MaskStudio.pickObject(d, { x: 150, y: 250 }, false); });
  r = await page.evaluate(() => { const a = MaskStudio.samArea(MaskStudio.doc); return [a.x, a.y, a.w, a.h]; });
  ok(r.join() === '100,200,100,100', 'a selection made by clicking a mask area limits SAM the same way', r);
  await page.evaluate(() => { MaskStudio.selectNone(); MaskStudio.doc.mask.fill(0); MaskStudio.addShape(MaskStudio.doc, { kind: 'rect', x0: 100, y0: 100, x1: 300, y1: 250 }, false); MaskStudio.setTool('sam'); });
  const undoBefore = await page.evaluate(() => MaskStudio.doc.undo.length);
  await hdrag(1, 0.5, 60, 0);                                              // in SAM click: the right-middle handle
  r = await page.evaluate(() => MaskStudio.doc.sel.shapes[0]);
  ok(Math.abs(r.x1 - 360) < 2 && Math.abs(r.x0 - 100) < 2 && await page.evaluate(() => MaskStudio.tool) === 'sam' && await page.evaluate(() => MaskStudio.doc.undo.length) === undoBefore, 'the selection’s handles can be dragged while SAM click is the active tool, without triggering a click', r);
  await page.keyboard.press('Escape');

  // ---------------- cursor, and the wheel on a number field
  await page.keyboard.press('b');
  r = await page.evaluate(() => document.getElementById('view').style.cursor);
  ok(r === 'none', 'with an image open, the brush hides the pointer (its ring is drawn instead)', r);
  const fresh = await page.context().newPage(); await fresh.goto('file://' + require('path').resolve(__dirname, '..', 'mask-studio.html') + '?ws=masks');     // no folder open yet
  await fresh.waitForFunction(() => window.MaskStudio);
  r = await fresh.evaluate(() => { const out = []; for (const t of ['brush', 'eraser', 'fill', 'pan']) { MaskStudio.setTool(t); out.push(document.getElementById('view').style.cursor); } return out; });
  await fresh.close();
  ok(r.every(c => c === 'default'), 'before a folder is open, the pointer stays visible over the canvas with every tool', r);
  await set({ growPx: 10 });
  const num = page.locator('#panel input[type=number][data-k="growPx"]'); await num.focus(); await num.hover();
  await page.mouse.wheel(0, -100); await page.mouse.wheel(0, -100); const w1 = await page.evaluate(() => MaskStudio.S.growPx);
  await page.mouse.wheel(0, 100); const w2 = await page.evaluate(() => MaskStudio.S.growPx);
  await page.keyboard.down('Shift'); await page.mouse.wheel(0, -100); await page.keyboard.up('Shift'); const w3 = await page.evaluate(() => MaskStudio.S.growPx);
  await page.evaluate(() => document.activeElement.blur()); await page.mouse.wheel(0, -100); const w4 = await page.evaluate(() => MaskStudio.S.growPx);
  ok(w1 === 12 && w2 === 11 && w3 === 21 && w4 === 21, 'scrolling over a focused number field: up +1, down −1, Shift ±10; without focus nothing changes', [w1, w2, w3, w4]);

  // ---------------- brush size: Ctrl+wheel and left-hand keys
  await page.keyboard.press('b'); await set({ size: 60, soft: 30 });
  const [mx, my] = await scr(300, 300); await page.mouse.move(mx, my);
  await page.keyboard.down('Control'); await page.mouse.wheel(0, -100); const up = await page.evaluate(() => MaskStudio.S.size); await page.mouse.wheel(0, 100); await page.mouse.wheel(0, 100); await page.keyboard.up('Control');
  const down = await page.evaluate(() => MaskStudio.S.size), zoom = await page.evaluate(() => MaskStudio.view.scale);
  await page.keyboard.press('2'); const k2 = await page.evaluate(() => MaskStudio.S.size); await page.keyboard.press('1'); await page.keyboard.press('1');
  await page.keyboard.press('4'); const k4 = await page.evaluate(() => MaskStudio.S.soft);
  ok(up > 60 && down < up && k2 > down && await page.evaluate(() => MaskStudio.S.size) < k2 && k4 === 40, 'Ctrl+wheel up/down and keys 2/1 change the brush size; 4 softens it', { up, down, k2, k4 });
  await page.keyboard.press('Shift+D'); await idle();
  ok(await page.evaluate(() => MaskStudio.doc.undo.length) > 0 && await page.evaluate(() => MaskStudio.keyOf('view.peek')) === 'c' && await page.evaluate(() => MaskStudio.keyOf('wheel')) === 'q', 'Shift+D runs Grow; C is the show/hide key and Q the action wheel');
  const right = await page.evaluate(() => { const leftHand = new Set('`12345qwertasdfgzxcvb'.split('').concat(['tab', 'escape', 'space'])); return [...document.querySelectorAll('#keyList button')].length, Object.fromEntries([]); });
  r = await page.evaluate(() => { const L = new Set('`12345qwertasdfgzxcvb'.split('').concat(['tab', 'escape', 'space', 'y'])); const bad = []; for (const id of ['tool.brush','tool.eraser','tool.swap','tool.fill','tool.select','tool.lasso','tool.sam','tool.pan','size.down','size.up','soft.down','soft.up','img.prev','img.next','view.cycle','view.peek','view.fit','undo','redo','save','saveall','copy','paste','pasteprev','grow','shrink','smooth','holes','specks','sel.invert','sel.erase','sam.detect','box.clear']) { const k = MaskStudio.keyOf(id).split('+').pop(); if (!L.has(k)) bad.push(id + '=' + k); } return bad; });
  ok(r.length === 0, 'every default key is under the left hand (Ctrl+Y for redo aside, which also has Ctrl+Shift+Z)', r);

  // ---------------- layout still fits; every control described
  for (const [w, h] of [[1920, 1080], [1500, 900], [1366, 768]]) { await page.setViewportSize({ width: w, height: h }); const m = await page.evaluate(() => { const p = document.getElementById('panel'); return p.scrollHeight - p.clientHeight; }); ok(m <= 0, `at ${w}×${h} the right panel fits without scrolling`, m); }
  await page.setViewportSize({ width: 1800, height: 1000 });
  r = await page.evaluate(() => { const missing = []; document.querySelectorAll('button, [data-k], #fText, #fKind').forEach(el => { if (el.closest('#keyList, #dlg')) return; const t = el.title || (el.closest('.c') || {}).title; if (!t) missing.push(el.id || el.dataset.k || el.textContent.trim().slice(0, 20)); }); return missing; });
  ok(r.length === 0, 'every control has a description', r);
  await two(); await page.keyboard.press('v'); await set({ selMode: 'spline' });
  for (const q of [[150, 130], [280, 250], [150, 370], [40, 250]]) await click(...q); await page.keyboard.press('Enter');
  await page.waitForTimeout(3500); await page.screenshot({ path: 'shot_sel.png' });
  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
