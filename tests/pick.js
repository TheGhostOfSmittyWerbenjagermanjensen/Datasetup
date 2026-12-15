// SPDX-License-Identifier: MIT
// The image list as a list or a grid, choosing several images, and the filter by tags and words.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/';
(async () => {
  fs.writeFileSync(D + '01_jagged.txt', 'mychar, red dress, long hair, hat'); fs.writeFileSync(D + '01_jagged.caption', 'A woman in a red dress wears a hat.');
  fs.writeFileSync(D + '02_same_shape.txt', 'mychar, red_dress, short hair'); fs.writeFileSync(D + '02_same_shape.caption', 'She stands on a city street, smiling.');
  fs.writeFileSync(D + '03_bigger.txt', 'mychar, Blue Dress, that thing'); fs.writeFileSync(D + '03_bigger.caption', 'A portrait, indoors.');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const shown = () => page.evaluate(() => Datasetup.doc && Datasetup.doc.entry.rel.slice(0, 2));
  const waitShown = (n) => page.waitForFunction(n => Datasetup.doc && Datasetup.doc.entry.rel.startsWith(n) && Datasetup.doc.bmp, n);
  const vis = () => page.evaluate(() => Datasetup.state.entries.filter(e => e.row.style.display !== 'none').map(e => e.rel.slice(0, 2)).join());
  const pk = () => page.evaluate(() => Datasetup.state.entries.filter(e => Datasetup.picked.has(e.rel)).map(e => e.rel.slice(0, 2)).join());
  const row = (n) => page.locator('#list .row').nth(n - 1);
  const filt = async (text) => { await page.fill('#tFilter', text); await page.waitForFunction(() => !/Reading/.test(document.getElementById('tfCount').textContent)); await page.waitForTimeout(60); return vis(); };
  let r;

  // ---------------- list and grid (either workspace)
  r = await page.evaluate(() => { const l = document.getElementById('list'); return [l.classList.contains('grid'), l.querySelector('canvas').width, getComputedStyle(document.getElementById('gridSize')).visibility]; });
  ok(!r[0] && r[1] === 40 && r[2] === 'hidden', 'the images start as a list, with no size slider', r);
  await page.click('#bGrid');
  r = await page.evaluate(() => { const l = document.getElementById('list'), t = l.querySelector('.row').getBoundingClientRect(), f = document.getElementById('files').getBoundingClientRect(); return { grid: l.classList.contains('grid'), w: Math.round(t.width), h: Math.round(t.height), px: l.querySelector('canvas').width, inside: t.right <= f.right, cols: getComputedStyle(l).gridTemplateColumns.split(' ').length, slider: getComputedStyle(document.getElementById('gridSize')).visibility }; });
  ok(r.grid && r.w === r.h && r.w >= 96 && r.px >= 96 && r.inside && r.cols === 2 && r.slider === 'visible', 'the grid button shows square thumbnails inside the left column', r);
  await page.evaluate(() => Datasetup.setSetting('gridSize', 60)); await page.waitForTimeout(400);
  r = await page.evaluate(() => getComputedStyle(document.getElementById('list')).gridTemplateColumns.split(' ').length); ok(r === 3, 'the slider changes the thumbnail size: smaller thumbnails, more columns', r);
  const fw = await page.evaluate(() => document.getElementById('files').offsetWidth);
  let b = await page.locator('#fgripW').boundingBox(); await page.mouse.move(b.x + 3, b.y + 300); await page.mouse.down(); await page.mouse.move(b.x + 203, b.y + 300, { steps: 5 }); await page.mouse.up();
  r = await page.evaluate(() => [document.getElementById('files').offsetWidth, document.getElementById('list').classList.contains('grid'), getComputedStyle(document.getElementById('list')).gridTemplateColumns.split(' ').length]);
  ok(r[0] === fw + 200 && r[1] && r[2] > 3, 'dragging the column’s edge makes it wider and fits more thumbnails', r);
  await page.click('#bList');
  r = await page.evaluate(() => [document.getElementById('files').offsetWidth, document.getElementById('list').classList.contains('grid')]);
  ok(r[0] === fw + 200 && !r[1], 'a wide column stays a list until the grid button is pressed', r);
  await page.keyboard.down('Control'); await row(3).click(); await page.keyboard.up('Control'); await waitShown('03');
  ok(await page.evaluate(() => document.getElementById('selBar').hidden) && await pk() === '03', 'in the Masks workspace Ctrl-click simply opens the image');
  await page.click('#bGrid'); await page.evaluate(() => Datasetup.setSetting('gridSize', 110)); await page.waitForTimeout(400);

  // ---------------- choosing several (Tags & captions)
  await page.click('#bWsTags'); await row(1).click(); await waitShown('01');
  await page.keyboard.down('Control'); await row(3).click(); await page.keyboard.up('Control'); await waitShown('03');
  r = await page.evaluate(() => ({ bar: !document.getElementById('selBar').hidden, count: document.getElementById('selCount').textContent, sel: [...document.querySelectorAll('#list .row.sel')].length, cur: [...document.querySelectorAll('#list .row.cur')].length }));
  ok(await pk() === '01,03' && r.bar && r.count === '2 of 2 selected' && r.sel === 2 && r.cur === 1, 'Ctrl-click adds an image to the selection and shows it', r);
  await page.keyboard.press('ArrowLeft'); await waitShown('01');
  ok(await page.evaluate(() => document.getElementById('selCount').textContent) === '1 of 2 selected', 'the arrow keys step through the selected images only (02 is skipped)');
  await page.click('#bSelNext'); await waitShown('03'); ok(await page.evaluate(() => document.getElementById('bSelNext').disabled), 'so do the arrows above the image, and they stop at the ends');
  await row(1).click(); await waitShown('01'); ok(await pk() === '01' && await page.evaluate(() => document.getElementById('selBar').hidden), 'a plain click chooses that image alone');
  await page.keyboard.down('Shift'); await row(3).click(); await page.keyboard.up('Shift'); await waitShown('03');
  ok(await pk() === '01,02,03', 'Shift-click selects the range', await pk());
  await page.keyboard.down('Control'); await row(3).click(); await page.keyboard.up('Control'); await page.waitForFunction(() => Datasetup.doc && !Datasetup.doc.entry.rel.startsWith('03') && Datasetup.doc.bmp);
  ok(await pk() === '01,02' && await shown() === '01', 'Ctrl-click on the image on screen takes it out of the selection and shows another', [await pk(), await shown()]);
  await page.locator('#stage').click({ position: { x: 300, y: 500 } }); await page.keyboard.press('Control+a');
  ok(await pk() === '01,02,03,04', 'Ctrl+A selects every image in the list');

  // ---------------- all the selected images side by side
  await page.click('#bShowAll'); await page.waitForTimeout(500);
  r = await page.evaluate(() => { const g = document.getElementById('selGrid'), t = [...g.querySelectorAll('.tile')], s = document.getElementById('stage').getBoundingClientRect(); const last = t[t.length - 1].getBoundingClientRect(); return { open: !g.hidden, n: t.length, fits: last.bottom <= s.bottom + 1, big: Math.round(t[0].getBoundingClientRect().width), drawn: t.every(x => { const c = x.querySelector('canvas'), d = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data; return d[3] > 0; }), count: document.getElementById('selCount').textContent }; });
  ok(r.open && r.n === 4 && r.fits && r.big > 250 && r.drawn && r.count === '4 selected', '“All selected” shows them together, as large as lets them all fit', r);
  await page.locator('#selGrid .tile').nth(1).click(); await waitShown('02');
  ok(await page.evaluate(() => document.getElementById('selGrid').hidden) && await pk() === '01,02,03,04' && await page.evaluate(() => document.getElementById('selCount').textContent) === '2 of 4 selected', 'clicking one opens it on its own, with the selection kept');
  await page.keyboard.press('Escape'); ok(await pk() === '02' && await page.evaluate(() => document.getElementById('selBar').hidden), 'Esc goes back to the one image on screen');

  // ---------------- the filter
  ok(await filt('red dress') === '01,02', 'a tag is found whatever its spacing: “red dress” finds red_dress too', await vis());
  ok(await page.evaluate(() => document.getElementById('tfCount').textContent) === '2/4', 'the count says how many are shown');

  // ---------------- the switches under "Filter by name": any number together
  {
    const was = { text: await page.inputValue('#tFilter'), name: await page.inputValue('#fText') };
    await page.fill('#tFilter', ''); await page.fill('#fText', ''); await page.waitForTimeout(200);
    const fs2 = require('fs'), D2 = 'data2/';
    const shown2 = () => page.evaluate(() => Datasetup.state.entries.filter(e => !e.hide).map(e => e.rel.slice(0, 2)).join());
    const chips = () => page.evaluate(() => ({ offered: [...document.querySelectorAll('#fChips .fc')].filter(b => !b.hidden).map(b => b.dataset.f).join(), on: [...document.querySelectorAll('#fChips .fc.on')].map(b => b.dataset.f).join(), sum: document.getElementById('fSumRow').hidden ? null : document.getElementById('fSum').textContent, count: document.getElementById('tfCount').textContent }));
    const has = await page.evaluate(() => Datasetup.state.entries.map(e => e.rel.slice(0, 2) + ':' + (e.has.tags ? 't' : '') + (e.has.caption ? 'c' : '')).join());
    let c = await chips();
    ok(c.offered === 'notags,nocap,dirty,long,dupes' && c.on === '' && c.sum === null && c.count === '4/4', 'Tags & captions offers five switches, none on at first and no summary line', c);
    await page.click('#fcNocap'); c = await chips(); const noCap = await shown2();
    ok(c.on === 'nocap' && c.sum === 'No caption' && noCap.split(',').every(n => new RegExp(n + ':t?(,|$)').test(has)) && c.count === noCap.split(',').length + '/4', 'one switch lists the images it holds for, lights up, and is named in a line under the row', [c, has]);
    await page.click('#fcNotags'); c = await chips(); const both = await shown2();
    ok(c.on === 'notags,nocap' && c.sum === 'No tags · No caption' && both.split(',').filter(Boolean).every(n => new RegExp(n + ':(,|$)').test(has)) && both.split(',').filter(Boolean).length <= noCap.split(',').length, 'a second switch narrows the list to the images that pass both, and the line names both in the row’s order', [c, both]);
    await page.click('#fcNocap'); c = await chips(); ok(c.on === 'notags' && c.sum === 'No tags', 'a click on a switch that is on turns it off again', c);
    await page.click('#fcDirty'); await page.click('#fcClear'); c = await chips();
    ok(c.on === '' && c.sum === null && c.count === '4/4' && await shown2() === '01,02,03,04', 'the × in the line switches them all off', c);
    ok(await page.evaluate(() => [...document.querySelectorAll('#fChips .fc, #fcClear')].every(b => !!b.title && b.getAttribute('aria-pressed') !== null || b.id === 'fcClear')) && await page.evaluate(() => { const r = document.getElementById('fChips'); return r.scrollWidth <= r.clientWidth; }), 'each switch has a description, and the row fits the panel at its narrowest');
    await page.click('#fcDirty'); await page.click('#bWsMasks'); c = await chips();
    ok(c.offered === 'mask,nomask,dirty' && c.on === 'dirty' && c.sum === 'Unsaved', 'the Masks workspace has its own three; one that both workspaces have stays on across the switch', c);
    await page.click('#fcDirty'); await page.click('#fcMask'); const withMask = await shown2(); await page.click('#fcNomask'); c = await chips();
    ok(c.on === 'nomask' && c.sum === 'No mask' && withMask === '01' && await shown2() === '02,03,04', '“with mask” and “no mask” replace each other, since together they would list nothing', [c, withMask]);
    await page.click('#fcClear'); await page.click('#bWsTags'); await page.waitForTimeout(200);
    await page.fill('#tFilter', was.text); await page.fill('#fText', was.name); await page.waitForTimeout(250);
  }
  ok(await filt('red dress, -hat') === '02', 'a minus in front means the term must be absent', await vis());
  ok(await filt('hat') === '01', 'by whole tags, “hat” finds the tag hat but not “that thing”', await vis());
  ok(await filt('street') === '02' && await filt('a city street') === '02', 'words and phrases of the caption are found as well as tags', await vis());
  ok(await filt('dress') === '01', 'by whole tags, a word that is only part of a tag finds captions alone', await vis());
  await page.selectOption('[data-k="filtMatch"]', 'word'); ok(await vis() === '01,02,03', 'by whole words, “dress” finds every tag with that word, in any letter case', await vis());
  await page.selectOption('[data-k="filtMatch"]', 'part'); ok(await filt('hat') === '01,03', 'by any part, “hat” also finds “that”', await vis());
  ok(await filt('"portrait, indoors"') === '03', 'double quotes keep a comma inside a term', await vis());
  await page.selectOption('[data-k="filtMatch"]', 'tag');
  ok(await filt('short hair, hat') === '', 'with All, every term must match');
  await page.click('#bFiltAny'); ok(await vis() === '01,02', 'with Any, one is enough', await vis());
  await page.click('#bFiltAll');
  ok(await filt('-mychar') === '04', 'a filter of absent terms alone shows the images without them, files or not', await vis());
  ok(await filt('some phrase nobody tagged') === '' && await page.evaluate(() => document.getElementById('tFilter').value) === 'some phrase nobody tagged', 'the box takes any words as typed; nothing is completed or replaced');
  await filt(''); await row(4).click(); await waitShown('04'); await page.waitForFunction(() => !document.getElementById('tagText').readOnly);
  await page.click('#tagText'); await page.keyboard.type('green coat');
  ok(await filt('green coat') === '04', 'unsaved text is searched too', await vis());
  ok(!fs.existsSync(D + '04_wide.txt'), 'and filtering writes nothing');
  await page.locator('#stage').click({ position: { x: 300, y: 500 } }); await page.keyboard.press('Control+a'); r = await pk();
  await filt(''); await page.locator('#stage').click({ position: { x: 300, y: 500 } }); await page.keyboard.press('Control+a'); ok(r === '04' && await pk() === '01,02,03,04', 'Ctrl+A selects only what the filter shows', [r, await pk()]);
  await page.keyboard.press('Escape');

  // ---------------- remembered, described
  await page.waitForTimeout(700); await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  r = await page.evaluate(() => [document.getElementById('list').classList.contains('grid'), Datasetup.S.gridSize, document.getElementById('files').offsetWidth]);
  ok(r[0] && r[1] === 110 && r[2] === fw + 200, 'the grid, its size and the column width are remembered', r);
  r = await page.evaluate(() => { const missing = []; document.querySelectorAll('button, [data-k], #fText, #fKind, #tFilter').forEach(el => { if (el.closest('#keyList, #dlg') || !el.offsetParent) return; const t = el.title || (el.closest('.c') || {}).title; if (!t) missing.push(el.id || el.dataset.k || el.textContent); }); return missing; });
  ok(r.length === 0, 'every control shown has a description', r);

  // ---------------- the filter's richer language
  await page.evaluate(() => Datasetup.setWorkspace('tags')); await page.waitForTimeout(200);
  await page.fill('#fText', ''); await page.evaluate(() => { Datasetup.setFilters([]); Datasetup.setSetting('filtMode', 'all'); Datasetup.setSetting('filtMatch', 'tag'); });
  ok(await filt('red dress | blue dress') === '01,02,03', '“|” between terms means either');
  ok(await filt('red dress OR blue dress, hat') === '01', 'so does OR, and a comma still adds a condition', await vis());
  ok(await filt('blue dress OR red dress AND short hair') === '02,03', 'AND joins terms within one alternative', await vis());
  ok(await filt('mychar, NOT hat') === '02,03' && await filt('mychar AND -red dress') === '03', 'NOT, like the minus, means absent', await vis());
  ok(await filt('* dress') === '01,02,03' && await filt('* hair') === '01,02' && await filt('sh*') === '02', '* stands for any run of characters in a tag', await vis());
  ok(await filt('?lue dress') === '03' && await filt('re? dress') === '01,02', '? stands for one character', await vis());
  ok(await filt('smil*') === '02' && await filt('port*') === '03', 'and both work on the words of a caption', await vis());
  ok(await filt('"*"') === '' && await filt('or') === '' && await filt('red dress or hat') === '', 'quotes take the signs as written, and the words count only in capitals', await vis());
  await page.evaluate(() => Datasetup.setSetting('filtMode', 'any'));
  ok(await filt('hat, short hair') === '01,02' && await filt('hat AND long hair, blue dress') === '01,03' && await filt('hat, short hair, -red dress') === '', 'with Any, the conditions between commas are alternatives, and an absent term still holds for all', await vis());
  await page.evaluate(() => Datasetup.setSetting('filtMode', 'all')); await filt('');
  ok(/OR/.test(await page.getAttribute('#tFilter', 'title')) && /\*/.test(await page.getAttribute('#tFilter', 'title')), 'the box’s description names them');

  // ---------------- the order of the list
  const order = () => page.evaluate(() => Datasetup.state.entries.map(e => e.rel.slice(0, 2)).join()), rowsNow = () => page.evaluate(() => [...document.querySelectorAll('#list .row')].map(r => r._entry.rel.slice(0, 2)).join());
  const sortTo = async (id) => { await page.click('#bSort'); await page.click(`#sortMenu [data-s="${id}"]`); await page.waitForTimeout(500); };
  await page.click('#bSort');
  r = await page.evaluate(() => ({ items: [...document.querySelectorAll('#sortMenu button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(), on: document.getElementById('bSort').classList.contains('on'), tip: document.getElementById('bSort').title, inside: document.getElementById('sortMenu').getBoundingClientRect().left >= 0 }));
  ok(r.items === 'Name*,Date changed,Image size,File size,Number of tags,Caption length,Reversed' && !r.on && /by name/.test(r.tip) && r.inside, 'the two arrows above the list open the orders to choose from', r.items);
  await page.keyboard.press('Escape'); ok(await page.evaluate(() => document.getElementById('sortMenu').hidden), 'Escape closes the menu');
  await page.evaluate(() => Datasetup.gotoIndex(1)); await page.waitForTimeout(300);
  await sortTo('pixels');
  ok(await order() === '04,01,02,03' && await rowsNow() === '04,01,02,03', 'by image size: fewest pixels first, equal ones by name', await order());
  r = await page.evaluate(() => [Datasetup.doc.entry.rel.slice(0, 2), Datasetup.state.cur, document.querySelector('#list .row.cur')._entry.rel.slice(0, 2), document.getElementById('bSort').classList.contains('on'), document.getElementById('bSort').title]);
  ok(r[0] === '02' && r[1] === 2 && r[2] === '02' && r[3] && /image size/.test(r[4]), 'the open image stays open, and the button shows that an order is chosen', r);
  await page.keyboard.press('d'); await page.waitForTimeout(400); ok(await page.evaluate(() => Datasetup.doc.entry.rel.slice(0, 2)) === '03', 'D goes to the next image in that order');
  await page.click('#bSort'); await page.click('#bSortRev'); await page.waitForTimeout(400);
  ok(await order() === '03,01,02,04' && await page.evaluate(() => document.getElementById('bSortRev').classList.contains('on')), 'reversed: the largest first', await order());
  await page.click('#bSort'); await page.click('#bSortRev'); await sortTo('tags');
  ok(await order() === '04,02,03,01', 'by number of tags: none first, then fewest', await order());
  await sortTo('cap'); ok(await order() === '04,03,01,02', 'by caption length', await order());
  await sortTo('bytes'); r = await page.evaluate(() => Datasetup.state.entries.map(e => Datasetup.ov.sizes.get(e.rel).bytes)); ok(r.every((v, i) => !i || r[i - 1] <= v) && r[0] > 0, 'by file size', r);
  fs.utimesSync(D + '03_bigger.jpg', new Date(2001, 0, 1), new Date(2001, 0, 1)); await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await page.waitForTimeout(600);
  ok((await order()).split(',').length === 4 && await page.evaluate(() => Datasetup.S.sortBy) === 'bytes', 'the order chosen is kept for the next time');
  await sortTo('date'); ok((await order()).startsWith('03'), 'by date changed: the oldest first', await order());
  await page.evaluate(() => Datasetup.setWorkspace('tags')); await page.waitForTimeout(200);
  await filt('red dress'); ok(await vis() === '01,02', 'the filter works in any order', await vis()); await filt('');
  await sortTo('name'); ok(await order() === '01,02,03,04' && !(await page.evaluate(() => document.getElementById('bSort').classList.contains('on'))), 'and by name again');

  // ---------------- a grid taller than its column, and thumbnails made once
  await page.evaluate(() => { Datasetup.setSetting('listMode', 'grid'); Datasetup.setSetting('gridSize', 320); }); await page.waitForTimeout(900);
  r = await page.evaluate(() => { const l = document.getElementById('list'); return { over: l.scrollHeight > l.clientHeight + 50, tiles: [...l.querySelectorAll('.row')].filter(x => x.style.display !== 'none').map(x => { const b = x.getBoundingClientRect(); return Math.round(b.width) + 'x' + Math.round(b.height); }), track: parseFloat(getComputedStyle(l).gridTemplateRows) }; });
  ok(r.over && r.tiles.length === 4 && r.tiles.every(t => t === r.tiles[0] && t.split('x')[0] === t.split('x')[1]) && Math.abs(r.track - parseInt(r.tiles[0])) < 2, 'thumbnails stay square when the grid is taller than its column and has to scroll', r);
  let reads = 0; page.on('request', q => { if (/\/api\/file\?/.test(q.url())) reads++; });
  await page.click('#bList'); await page.waitForTimeout(500); await page.click('#bGrid'); await page.waitForTimeout(700);
  r = await page.evaluate(() => [...document.querySelectorAll('#list .row canvas')].slice(0, 2).map(c => c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3]));
  ok(reads === 0 && r.every(a => a > 0), 'going to the list and back to the grid draws the thumbnails without reading the images again', { reads, r });
  await page.evaluate(() => { Datasetup.setSetting('gridSize', 96); Datasetup.setSetting('listMode', 'list'); }); await page.waitForTimeout(400);

  // ---------------- thumbnails out of sight are drawn ahead, up to a limit
  const alphas = () => page.evaluate(() => [...document.querySelectorAll('#list .row canvas')].map(c => c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3] > 0 ? 1 : 0).join(''));
  await page.setViewportSize({ width: 1600, height: 420 });
  await page.evaluate(() => { Datasetup.thumbCfg.ahead = 0; Datasetup.setSetting('gridSize', 320); Datasetup.setSetting('listMode', 'grid'); }); await page.waitForTimeout(1200);
  r = await alphas(); ok(r === '1000', 'with drawing ahead off, only the thumbnails in or near sight are drawn', r);
  await page.evaluate(() => { Datasetup.thumbCfg.ahead = 1; Datasetup.setSetting('listMode', 'list'); Datasetup.setSetting('listMode', 'grid'); }); await page.waitForTimeout(1200);
  r = await alphas(); ok(r === '1100', 'drawing ahead stops at its limit', r);
  await page.evaluate(() => { Datasetup.thumbCfg.ahead = 1000; Datasetup.setSetting('thumbAhead', false); Datasetup.setSetting('listMode', 'list'); Datasetup.setSetting('listMode', 'grid'); }); await page.waitForTimeout(1200);
  r = await alphas(); ok(r === '1000', 'and not at all with the setting switched off', r);
  await page.evaluate(() => Datasetup.setSetting('thumbAhead', true)); await page.waitForTimeout(1200);
  r = await alphas(); ok(r === '1111', 'otherwise the rest of the folder is drawn without scrolling to it', r);
  await page.setViewportSize({ width: 1600, height: 950 });
  await page.evaluate(() => { Datasetup.setSetting('gridSize', 96); Datasetup.setSetting('listMode', 'list'); }); await page.waitForTimeout(400);

  // ---------------- selecting without the keyboard: a tick box on each row, and buttons for all and none
  await page.goto('http://127.0.0.1:8765/?ws=tags'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await page.waitForTimeout(400);
  const ticks = () => page.evaluate(() => ({ picked: Datasetup.picked.size, ticked: document.querySelectorAll('#list .row .pk:checked').length, boxes: [...document.querySelectorAll('#list .row .pk')].filter(x => x.offsetParent).length, none: document.getElementById('bPickNone').disabled, bar: !document.getElementById('selBar').hidden }));
  let k = await ticks();
  ok(k.boxes >= 3 && k.picked === 1 && k.ticked === 1 && k.none, 'every file row has a tick box, and the open image’s is ticked', k);
  await page.locator('#list .row .pk').nth(2).click(); await page.waitForTimeout(300); k = await ticks();
  ok(k.picked === 2 && k.ticked === 2 && k.bar && !k.none, 'ticking another row selects it along with the open one', k);
  await page.locator('#list .row .pk').nth(2).click(); await page.waitForTimeout(300); k = await ticks();
  ok(k.picked === 1 && k.ticked === 1, 'and unticking it takes it out again', k);
  await page.click('#bPickAll'); await page.waitForTimeout(300); k = await ticks();
  ok(k.picked === k.boxes && k.ticked === k.boxes && !!(await page.getAttribute('#bPickAll', 'title')), 'a button selects every image in the list', k);
  await page.click('#bPickNone'); await page.waitForTimeout(300); k = await ticks();
  ok(k.picked === 1 && k.ticked === 1 && k.none, 'and another goes back to the one that is open', k);
  await page.click('#bGrid'); await page.waitForTimeout(300); await page.locator('#list .row .pk').nth(1).click(); await page.waitForTimeout(300); k = await ticks();
  ok(k.picked === 2 && k.ticked === 2, 'the tick boxes are on the thumbnails of the grid too', k);
  await page.click('#bPickNone'); await page.click('#bList'); await page.waitForTimeout(200);
  await page.evaluate(() => Datasetup.setWorkspace('masks')); await page.waitForTimeout(300);
  ok(await page.evaluate(() => [...document.querySelectorAll('#list .row .pk, #bPickAll, #bPickNone')].every(x => !x.offsetParent)), 'in the Masks workspace, where one image is worked on at a time, they are not shown');

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
