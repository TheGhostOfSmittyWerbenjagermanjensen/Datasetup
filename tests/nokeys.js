// SPDX-License-Identifier: MIT
// Without the keyboard: what the Masks workspace did only with a key held has a control on the tool's bar as well.
const { chromium } = require('playwright');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  // DATASETUP_TEST_FONT=<a font's name> draws everything in that font: text is wider on some computers than others
  if (process.env.DATASETUP_TEST_FONT) await page.addInitScript((f) => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = `*{font-family:"${f}"!important}`; document.head.append(s); }), process.env.DATASETUP_TEST_FONT);
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const scr = (x, y) => page.evaluate(([x, y]) => { const r = document.getElementById('view').getBoundingClientRect(), v = Datasetup.view; return [r.left + v.ox + x * v.scale, r.top + v.oy + y * v.scale]; }, [x, y]);
  const at = (x, y) => page.evaluate(([x, y]) => { const d = Datasetup.doc; return d.mask[y * d.w + x]; }, [x, y]);
  const set = (o) => page.evaluate(o => { for (const k in o) Datasetup.setSetting(k, o[k]); }, o);
  const click = async (x, y, o = {}) => { const [sx, sy] = await scr(x, y); await page.mouse.click(sx, sy, o); await page.waitForTimeout(60); await idle(); };
  const drag = async (a, b) => { let [x, y] = await scr(...a); await page.mouse.move(x, y); await page.mouse.down(); [x, y] = await scr(...b); await page.mouse.move(x, y, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(60); };
  const count = () => page.evaluate(() => Datasetup.doc.mask.reduce((a, v) => a + (v >= 128 ? 1 : 0), 0));
  const reset = () => page.evaluate(() => { const d = Datasetup.doc; d.mask.fill(0); if (d.manual) d.manual.fill(0); d.samQ = null; d.samPend = []; Datasetup.selectNone(); });
  const shapes = () => page.evaluate(() => { const s = Datasetup.doc.sel; return s && s.shapes ? s.shapes.map(x => x.kind + (x.pts ? x.pts.length : '')) : []; });
  const rows = () => page.evaluate(() => document.getElementById('opts').offsetHeight);
  const tool = (t) => page.evaluate((t) => { Datasetup.setTool(t); document.querySelectorAll('.pop').forEach(x => { x.hidden = true; }); }, t);
  await set({ samConnected: false, samGap: 0, samHoles: false, samStop: 'off', samMode: 'add', grey: 255, strength: 100, blend: 'normal', size: 20, soft: 0 });
  let r;

  // ---------------- Select: New / Add
  await reset(); await tool('select'); await set({ selMode: 'rect' });
  await drag([100, 100], [200, 200]); await drag([300, 100], [400, 200]); r = await shapes();
  ok(r.length === 1 && await page.evaluate(() => document.getElementById('bSelNew').classList.contains('on')), 'with New chosen, a second box takes the place of the first', r);
  await page.click('#bSelAdd'); await drag([100, 300], [200, 400]); r = await shapes();
  ok(r.length === 2 && await page.evaluate(() => document.getElementById('bSelAdd').classList.contains('on') && !!document.getElementById('bSelAdd').title), 'with Add chosen, a box drawn joins the selection, with no key held', r);
  await drag([320, 120], [380, 180]); r = await shapes();
  ok(r.length === 3, 'and one drawn inside a shape that is there is another shape, not a move of that one', r);
  await page.keyboard.down('Shift'); await drag([500, 100], [560, 160]); await page.keyboard.up('Shift'); r = await shapes();
  ok(r.length === 1, 'Shift flips it for as long as it is held: with Add chosen, a new selection', r);
  await page.click('#bSelNew');

  // ---------------- Select: a point taken out by its menu
  await set({ selMode: 'poly' }); await page.evaluate(() => Datasetup.selectNone());
  for (const q of [[100, 100], [300, 100], [300, 300], [100, 300]]) await click(...q);
  r = await page.evaluate(() => [!document.getElementById('selPlacing').hidden, document.getElementById('selHint').hidden, [...document.querySelectorAll('#selPlacing button')].every(b => b.title)]);
  ok(r[0] && r[1] && r[2], 'while an outline is being placed, the bar shows Close shape, Undo point and Cancel in place of the hint', r);
  await page.click('#bselUndo'); r = await page.evaluate(() => Datasetup.lasso ? Datasetup.lasso.pts.length : -1);
  ok(r === 3, 'Undo point takes back the last point', r);
  await page.click('#bselClose'); await page.waitForTimeout(100); r = await shapes();
  ok(r.join() === 'poly3' && await page.evaluate(() => document.getElementById('selPlacing').hidden && !document.getElementById('selHint').hidden), 'Close shape closes it, and the hint is back', r);
  for (const q of [[500, 100], [600, 100]]) await click(...q); await page.click('#bselCancel'); await page.waitForTimeout(80);
  ok(await page.evaluate(() => !Datasetup.lasso) && (await shapes()).join() === 'poly3', 'Cancel gives up the shape being placed and leaves the selection as it was');
  await page.evaluate(() => Datasetup.selectNone()); for (const q of [[100, 100], [300, 100], [300, 300], [100, 300]]) await click(...q); await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  await click(300, 100, { button: 'right' });
  r = await page.evaluate(() => document.getElementById('ctx').hidden ? null : [...document.querySelectorAll('#ctx button')].map(b => b.textContent));
  ok(r && r.join('|') === 'Remove this point|Select none' && (await shapes()).join() === 'poly4', 'a right-click on a point of the outline opens a menu, and the selection stays', r);
  await page.locator('#ctx button').first().click(); await page.waitForTimeout(80);
  ok((await shapes()).join() === 'poly3', 'its first entry removes that point', await shapes());
  await click(500, 500, { button: 'right' });
  ok((await shapes()).length === 0 && await page.evaluate(() => document.getElementById('ctx').hidden), 'a right-click anywhere else still selects none');

  // ---------------- the lasso's shape in progress
  await tool('lasso'); await set({ lassoMode: 'poly' }); await reset();
  for (const q of [[100, 100], [300, 100], [300, 300]]) await click(...q);
  ok(await page.evaluate(() => !document.getElementById('lassoPlacing').hidden && document.getElementById('lassoHint').hidden) && await rows() === 40, 'the lasso’s bar shows the same three buttons while points are placed, still on one row');
  r = await page.evaluate(() => [...document.querySelectorAll('#lassoPlacing button')].map(b => b.getBoundingClientRect().height).concat([document.querySelector('.og.on select').getBoundingClientRect().height]));
  ok(new Set(r.slice(0, 3)).size === 1 && Math.abs(r[0] - r[3]) <= 2, 'the three buttons are one height, that of the bar’s other controls', r);
  await page.click('#blassoClose'); await idle(); await page.waitForTimeout(100);
  ok(await at(250, 150) === 255 && await at(150, 250) === 0 && await page.evaluate(() => document.getElementById('lassoPlacing').hidden), 'Close shape fills what was outlined');

  // ---------------- straight lines with the brush
  await reset(); await tool('brush');
  await click(100, 420); await click(400, 420);
  ok(await at(250, 420) === 0, 'two clicks of the brush are two dabs');
  await page.click('#bStraight'); await click(400, 120);
  r = [await at(400, 270), await page.evaluate(() => document.getElementById('bStraight').classList.contains('on') && document.getElementById('bInpStraight').classList.contains('on'))];
  ok(r[0] === 255 && r[1], 'with Straight lines on, a click joins to where the last stroke ended; the inpaint brush’s button shows the same state', r);
  await page.click('#bStraight'); await click(100, 120);
  ok(await at(250, 120) === 0, 'and off again, a click is a dab');

  // ---------------- SAM: points collected, then Run
  await reset(); await tool('sam');
  await page.click('#bSamCollect'); await click(200.5, 300.5); await click(380.5, 300.5);
  r = await page.evaluate(() => ({ pend: Datasetup.doc.samPend.length, pill: !document.getElementById('bSamRun').hidden && !document.getElementById('bSamPendClear').hidden, n: document.getElementById('bSamRun').textContent, tips: !!document.getElementById('bSamRun').title && !!document.getElementById('bSamCollect').title }));
  ok(r.pend === 2 && r.pill && r.n === 'Run (2)' && r.tips && await count() === 0 && await rows() === 40, 'with Collect points on, clicks place points and nothing is asked of SAM; Run comes up beside the toggle, and the bar keeps one row', r);
  r = await page.evaluate(() => ['bSamText', 'bSamCollect', 'bSamRun', 'bSamPendClear'].map(i => document.getElementById(i).getBoundingClientRect().height));
  ok(new Set(r).size === 1, 'Run and its neighbours on the bar are one height', r);
  await page.click('#bSamRun'); await idle(); await page.waitForTimeout(100);
  r = { left: await at(120, 300), right: await at(460, 300), pend: await page.evaluate(() => Datasetup.doc.samPend.length), pill: await page.evaluate(() => document.getElementById('bSamRun').hidden) };
  ok(r.left === 255 && r.right === 255 && r.pend === 0 && r.pill, 'Run asks once with every point: the result covers both, and the points are used up', r);
  await click(500.5, 100.5, { button: 'right' }); r = await page.evaluate(() => Datasetup.doc.samPend.map(p => p.l).join(''));
  await page.click('#bSamRun'); await page.waitForTimeout(200);
  ok(r === '0' && /at least one point/.test(await page.evaluate(() => document.getElementById('toast').textContent)), 'a right click places a “not this” point, and Run wants at least one “this”', r);
  await page.click('#bSamPendClear'); r = await page.evaluate(() => [Datasetup.doc.samPend.length, document.getElementById('bSamRun').hidden]);
  ok(r[0] === 0 && r[1], 'the ✕ takes the points away', r);
  await page.click('#bSamCollect'); await reset(); const before = await count(); await click(300.5, 300.5);
  ok(await count() > before, 'with Collect points off, a click asks SAM at once, as before');
  ok(await page.evaluate(() => document.getElementById('bSamText').textContent === 'Detect' && /Detect from words/.test(document.getElementById('bSamText').title)), 'the Detect button says the rest in its description');

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
