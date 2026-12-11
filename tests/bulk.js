// SPDX-License-Identifier: MIT
// The Selected and Bulk panels, the dataset's tags as chips, the top bar's icons, and the system colour picker.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/', read = (n) => fs.existsSync(D + n) ? fs.readFileSync(D + n, 'utf8') : null;
(async () => {
  fs.writeFileSync(D + '01_jagged.txt', 'mychar, red dress, long hair, hat'); fs.writeFileSync(D + '01_jagged.caption', 'A woman in a red dress wears a hat.');
  fs.writeFileSync(D + '02_same_shape.txt', 'mychar, red_dress, short hair'); fs.writeFileSync(D + '02_same_shape.caption', 'She stands on a city street, smiling.');
  fs.writeFileSync(D + '03_bigger.txt', 'mychar, Blue Dress, that thing'); fs.writeFileSync(D + '03_bigger.caption', 'A portrait, indoors.');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1700, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  await page.setViewportSize({ width: 2100, height: 950 }); await page.waitForTimeout(250);
  const waitShown = (n) => page.waitForFunction(n => Datasetup.doc && Datasetup.doc.entry.rel.startsWith(n) && Datasetup.doc.bmp, n);
  const row = (n) => page.locator('#list .row').nth(n - 1);
  const tagsOf = (n) => page.evaluate(n => { const e = Datasetup.state.entries.find(e => e.rel.startsWith(n)), t = Datasetup.texts.get(e.rel); return t ? t.tags.text : null; }, n);
  const capOf = (n) => page.evaluate(n => { const e = Datasetup.state.entries.find(e => e.rel.startsWith(n)), t = Datasetup.texts.get(e.rel); return t ? t.caption.text : null; }, n);
  const settle = () => page.waitForTimeout(160);
  const chips = (id) => page.evaluate(i => [...document.querySelectorAll('#' + i + ' .chip')].map(c => c.textContent), id);
  const chip = (id, label) => page.locator('#' + id + ' .chip').filter({ hasText: label }).first();
  const act = (id, label) => page.locator('#' + id + ' button').filter({ hasText: label }).first();
  const yes = async () => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); await page.click('#dlgBtns .primary'); await settle(); return t; };
  let r;

  // ---------------- the top bar: words beside icons while they fit
  const bar = () => page.evaluate(() => { const h = document.querySelector('header'), k = [...h.children].filter(c => c.offsetParent); return { tight: h.classList.contains('tight'), rows: h.offsetHeight < 50 ? 1 : 2, word: getComputedStyle(document.querySelector('#bSettings .lbl')).display !== 'none', icons: ['bOpen', 'bSave', 'bSaveAll', 'bFit', 'bKeys', 'bSettings', 'bWsMasks', 'bWsTags'].every(i => document.querySelector('#' + i + ' svg')), w: document.getElementById('bSettings').offsetWidth }; });
  r = await bar(); ok(!r.tight && r.word && r.icons && r.rows === 1 && await page.evaluate(() => getComputedStyle(document.querySelector('header kbd')).display) !== 'none', 'on a wide window every top bar button shows its icon, its word and its key', r);
  const wide = r.w; await page.setViewportSize({ width: 1760, height: 950 }); await page.waitForTimeout(250); r = await bar();
  ok(!r.tight && r.word && r.rows === 1 && await page.evaluate(() => getComputedStyle(document.querySelector('header kbd')).display) === 'none', 'when they would wrap, the key hints go first and the words stay', r);
  await page.setViewportSize({ width: 1150, height: 950 }); await page.waitForTimeout(250); r = await bar();
  ok(r.tight && !r.word && r.rows === 1 && r.w < wide, 'narrower still, the words go too and the icons stay on one row', r);
  ok(await page.evaluate(() => !!document.getElementById('bSettings').title && !!document.getElementById('bOpen').title), 'the buttons keep their descriptions');
  await page.setViewportSize({ width: 2100, height: 950 }); await page.waitForTimeout(250); r = await bar(); ok(!r.tight && r.word, 'and the words return when there is room again', r);
  await page.setViewportSize({ width: 1700, height: 950 }); await page.waitForTimeout(250);

  await page.setViewportSize({ width: 1920, height: 950 }); await page.waitForTimeout(250);
  r = await page.evaluate(() => { const h = document.querySelector('header'); return [h.classList.contains('snug'), h.offsetHeight < 50]; });
  ok(!r[0] && r[1], 'at 1920 pixels wide the Masks bar still shows every word and key on one row', r);
  await page.setViewportSize({ width: 1700, height: 950 }); await page.waitForTimeout(250);
  for (const [btn, pop, sec] of [...['general', 'display', 'files', 'masks', 'text', 'help', 'ai'].map(s => ['bSettings', 'popSettings', s]), ['bKeys', 'popKeys']]) {
    await page.click('#' + btn); if (sec) await page.evaluate(s => Datasetup.secShow(s), sec);
    r = await page.evaluate(id => { const p = document.getElementById(id), pr = p.getBoundingClientRect(), out = []; for (const el of p.querySelectorAll('span, button, input, select, label, div, small, kbd, h3')) { if (!el.offsetParent) continue; const b = el.getBoundingClientRect(); if (b.right > pr.right - 1 || el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow === 'visible' && el.tagName !== 'SELECT' && el.tagName !== 'INPUT') out.push((el.id || el.tagName) + ':' + el.textContent.slice(0, 30)); } return { wide: p.scrollWidth > p.clientWidth, out }; }, pop);
    ok(!r.wide && r.out.length === 0, `nothing in ${pop === 'popSettings' ? 'Settings (' + sec + ')' : 'Keys'} runs past its edge`, r);
    await page.keyboard.press('Escape');
  }
  for (const [first, btn, pop, name] of [['bSettings', 'bSamSetup', 'popSam', 'Set up SAM'], ['bKeys', 'bWheelEdit', 'popWheel', 'the wheel’s editor']]) {
    await page.click('#' + first); if (first === 'bSettings') await page.evaluate(b => Datasetup.secReveal(b), btn); await page.click('#' + btn); await page.waitForTimeout(300);
    r = await page.evaluate(id => { const p = document.getElementById(id), pr = p.getBoundingClientRect(), out = []; for (const el of p.querySelectorAll('span, button, input, select, label, div, small, kbd, h3')) { if (!el.offsetParent) continue; const b = el.getBoundingClientRect(); if (b.right > pr.right - 1 || el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow === 'visible' && el.tagName !== 'SELECT' && el.tagName !== 'INPUT') out.push((el.id || el.tagName) + ':' + el.textContent.slice(0, 30)); } return { wide: p.scrollWidth > p.clientWidth, shown: pr.width > 0, out }; }, pop);
    ok(r.shown && !r.wide && r.out.length === 0, `nothing in ${name} runs past its edge`, r);
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  }

  // ---------------- the system colour picker, by choice and as a fallback
  await page.evaluate(() => { HTMLInputElement.prototype.showPicker = function () { window.__opened = (window.__opened || 0) + 1; }; });      // the real one would open a window of the operating system
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('sysPicker')); await page.locator('[data-k="sysPicker"]').check(); await page.evaluate(() => Datasetup.secReveal('viewColor')); await page.locator('[data-color="viewColor"]').click();
  r = await page.evaluate(() => { const n = document.getElementById('cpNative'); return { own: document.getElementById('cp').hidden, native: !!n && n.type === 'color', val: n && n.value, opened: window.__opened }; });
  ok(r.own && r.native && r.val === '#ff3b6b' && r.opened === 1, 'with the option on, a swatch opens the operating system’s picker instead', r);
  await page.evaluate(() => { const n = document.getElementById('cpNative'); n.value = '#00aa55'; n.dispatchEvent(new Event('input', { bubbles: true })); });
  ok(await page.evaluate(() => Datasetup.S.viewColor) === '#00aa55', 'and its choice is applied');
  await page.keyboard.press('Escape'); await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('sysPicker')); await page.locator('[data-k="sysPicker"]').uncheck();
  const st = await page.addStyleTag({ content: '#cp{display:none !important}' });
  await page.evaluate(() => Datasetup.secReveal('selColor')); await page.locator('[data-color="selColor"]').click();
  r = await page.evaluate(() => { const n = document.getElementById('cpNative'); n.value = '#112233'; n.dispatchEvent(new Event('input', { bubbles: true })); return [Datasetup.S.selColor, window.__opened]; });
  ok(r[0] === '#112233' && r[1] === 2, 'if Datasetup’s own picker cannot be shown, the system one is used by itself', r);
  await st.evaluate(n => n.remove()); await page.keyboard.press('Escape');
  await page.evaluate(() => { Datasetup.setSetting('viewColor', '#ff3b6b'); Datasetup.setSetting('selColor', '#28d2ff'); });

  // ---------------- Selected
  await page.click('#bWsTags'); await row(1).click(); await waitShown('01'); await settle();
  r = await page.evaluate(() => [Datasetup.panelMode, document.getElementById('bPmSel').disabled, document.getElementById('pmImage').hidden]);
  ok(r[0] === 'image' && r[1] && !r[2], 'with one image the panel shows its text boxes, and “Selected” is not available', r);
  await page.keyboard.down('Shift'); await row(3).click(); await page.keyboard.up('Shift'); await waitShown('03'); await page.waitForFunction(() => /type here/.test(document.getElementById('allInfo').textContent));
  r = await page.evaluate(() => ({ mode: Datasetup.panelMode, sel: !document.getElementById('pmSel').hidden, img: document.getElementById('pmImage').hidden, all: document.getElementById('allText').value }));
  ok(r.mode === 'selected' && r.sel && r.img && r.all === 'mychar', 'with several selected the panel turns to “Selected”, and “Tags in all” lists what they share', r);
  r = await chips('someChips');
  ok(r.length === 6 && r[0] === 'red dress2/3' && r.includes('hat1/3') && r.includes('Blue Dress1/3'), '“Tags in some” shows the rest as chips with their counts; red dress and red_dress count as one', r);
  const before = [await tagsOf('01'), await tagsOf('02'), await tagsOf('03')];
  const size0 = await chip('someChips', 'hat').boundingBox(); await chip('someChips', 'hat').hover(); const size1 = await chip('someChips', 'hat').boundingBox();
  await chip('someChips', 'hat').click(); await settle(); const size2 = await chip('someChips', 'hat').boundingBox();
  ok(size0.width === size1.width && size1.width === size2.width && size0.height === size2.height && size0.x === size2.x, 'a chip does not change size when hovered or chosen', [size0.width, size1.width, size2.width]);
  ok([await tagsOf('01'), await tagsOf('02'), await tagsOf('03')].join('|') === before.join('|') && await page.evaluate(() => !document.getElementById('someAct').hidden), 'clicking a chip only chooses it: nothing changes, and its buttons appear');
  r = await page.evaluate(() => { const bs = [...document.querySelectorAll('#someAct .actrow button')], q = bs.map(b => b.getBoundingClientRect()); return { labels: bs.map(b => b.textContent).join('|'), oneRow: new Set(q.map(x => Math.round(x.top))).size === 1, equal: Math.max(...q.map(x => x.width)) - Math.min(...q.map(x => x.width)) < 2, fill: Math.abs(q[q.length - 1].right - document.querySelector('#someAct .actrow').getBoundingClientRect().right) < 2 }; });
  ok(r.labels === 'Add to 2|Remove from 1|Rename…|Filter by' && r.oneRow && r.equal && r.fill, 'its buttons say how many images each would change, in one even row across the bar', r);
  await page.keyboard.down('Control'); await chip('someChips', 'long hair').click(); await page.keyboard.up('Control'); await settle();
  r = await page.evaluate(() => ({ head: document.querySelector('#someAct .acthead b').textContent, labels: [...document.querySelectorAll('#someAct .actrow button')].map(b => b.textContent).join('|'), on: document.querySelectorAll('#someChips .chip.on').length }));
  ok(r.head === '2 tags' && r.labels === 'Add to 2|Remove from 1|Filter by' && r.on === 2, 'Ctrl-click chooses a second chip: the buttons then act on both, and Rename is not offered', r);
  await act('someAct', 'Add to 2').click(); await settle();
  ok(await tagsOf('02') === 'mychar, red_dress, short hair, long hair, hat' && await tagsOf('03') === 'mychar, Blue Dress, that thing, long hair, hat' && await tagsOf('01') === before[0], 'adding several tags gives each image the ones it lacks, as one action', [await tagsOf('02'), await tagsOf('03')]);
  await page.click('#bUndo'); await settle(); ok([await tagsOf('01'), await tagsOf('02'), await tagsOf('03')].join('|') === before.join('|'), 'which Undo takes back whole');
  await chip('someChips', 'hat').click(); await settle(); await page.keyboard.down('Control'); await chip('someChips', 'red dress').click(); await page.keyboard.up('Control'); await settle();
  await page.locator('#someAct .acthead button').click(); await settle(); ok(await page.evaluate(() => document.getElementById('someAct').hidden && !document.querySelector('#someChips .chip.on')), 'the cross in the bar chooses none');
  await chip('someChips', 'hat').click(); await settle();
  await act('someAct', 'Add to 2').click(); await settle();
  ok(await tagsOf('02') === 'mychar, red_dress, short hair, hat' && await tagsOf('03') === 'mychar, Blue Dress, that thing, hat' && await tagsOf('01') === before[0], '“Add to the other 2” adds the tag at the end of the two that lacked it', [await tagsOf('02'), await tagsOf('03')]);
  ok(await page.evaluate(() => document.getElementById('allText').value) === 'mychar, hat' && !(await chips('someChips')).some(c => c.startsWith('hat')), 'and the tag moves to “Tags in all”');
  ok(read('02_same_shape.txt') === 'mychar, red_dress, short hair' && await page.evaluate(() => [...Datasetup.state.entries[1].row.querySelectorAll('.tag')].map(t => t.textContent).join()) === '• tags,caption', 'nothing is written: the images are marked unsaved');
  await page.click('#bUndo'); await settle();
  ok([await tagsOf('01'), await tagsOf('02'), await tagsOf('03')].join('|') === before.join('|'), 'Undo takes the whole action back in one step');
  await page.click('#bRedo'); await settle(); ok(await tagsOf('03') === 'mychar, Blue Dress, that thing, hat', 'and Redo does it again');
  await chip('someChips', 'red dress').click(); await settle(); await act('someAct', 'Remove from 2').click(); await settle();
  ok(await tagsOf('01') === 'mychar, long hair, hat' && await tagsOf('02') === 'mychar, short hair, hat', '“Remove from 2” removes the tag whatever its spelling', [await tagsOf('01'), await tagsOf('02')]);
  const typeAnswer = async (text) => { await page.waitForFunction(() => !document.getElementById('dlg').hidden && !document.getElementById('dlgInput').hidden); const had = await page.evaluate(() => [document.getElementById('dlgInput').value, document.activeElement.id]); await page.keyboard.type(text); await page.keyboard.press('Enter'); await settle(); return had; };
  await chip('someChips', 'that thing').click(); await settle(); await act('someAct', 'Rename').click(); r = await typeAnswer('thing, object');
  ok(r[0] === 'that thing' && r[1] === 'dlgInput', 'Rename asks in Datasetup’s own box, with the present name ready to be typed over', r);
  ok(await tagsOf('03') === 'mychar, Blue Dress, thing, object, hat', 'Rename can turn one tag into several, in its place', await tagsOf('03'));

  // ---------------- typing in "Tags in all"
  await page.click('#allText'); await page.keyboard.press('Control+End'); await page.keyboard.type(', outdoors, mychar'); await page.keyboard.press('Enter'); await settle();
  ok(await tagsOf('01') === 'mychar, long hair, hat, outdoors' && await tagsOf('03') === 'mychar, Blue Dress, thing, object, hat, outdoors', 'a tag typed into “Tags in all” is added to every selected image on Enter, once', [await tagsOf('01'), await tagsOf('03')]);
  await page.fill('#allText', 'mychar, cap, outdoors'); await page.keyboard.press('Enter'); await settle();
  ok(await tagsOf('01') === 'mychar, long hair, cap, outdoors' && await tagsOf('02') === 'mychar, short hair, cap, outdoors', 'changing one tag there renames it in place in every image', [await tagsOf('01'), await tagsOf('02')]);
  await page.fill('#allText', 'mychar'); await page.keyboard.press('Escape'); await settle();
  ok(await tagsOf('01') === 'mychar, long hair, cap, outdoors' && await page.evaluate(() => document.getElementById('allText').value) === 'mychar, cap, outdoors', 'Esc abandons an edit there');
  await page.fill('#allText', 'mychar, cap'); await page.locator('#stage').click({ position: { x: 300, y: 500 } }); await settle();
  ok(await tagsOf('02') === 'mychar, short hair, cap', 'deleting a tag there removes it from every image; clicking away applies it too', await tagsOf('02'));

  // ---------------- Bulk
  await page.click('#bPmBulk'); await settle();
  r = await page.evaluate(() => ['bScopeSelected', 'bScopeFiltered', 'bScopeAll'].map(i => document.getElementById(i).textContent).join('|'));
  ok(r === 'Selected (3)|Filtered (4)|All (4)', 'Bulk says how many images each choice covers', r);
  await page.click('#bScopeAll'); await page.fill('#bulkAdd', 'trigger, mychar'); await page.selectOption('#bulkPos', 'start'); await page.click('#bBulkAdd');
  r = await yes(); ok(/change 4 images/.test(r), 'an action on more than one image first says how many it will change', r);
  ok(await tagsOf('04') === 'trigger, mychar' && await tagsOf('01') === 'trigger, mychar, long hair, cap', 'Add at the start: only what an image lacks is added, an image with no tags included', [await tagsOf('04'), await tagsOf('01')]);
  await page.fill('#bulkAdd', 'smile'); await page.selectOption('#bulkPos', 'after'); await page.fill('#bulkAnchor', 'long hair'); await page.click('#bBulkAdd'); await settle();
  ok(await tagsOf('01') === 'trigger, mychar, long hair, smile, cap' && await tagsOf('02') === 'trigger, mychar, short hair, cap', '“after the tag” adds only where that tag is, straight after it (one image, so no question)', await tagsOf('01'));
  await page.fill('#bulkRemove', 'cap, object'); await page.click('#bBulkRemove'); await yes();
  await page.fill('#bulkFrom', 'blue_dress'); await page.fill('#bulkTo', 'dress, blue'); await page.click('#bBulkReplace'); await settle();
  ok(await tagsOf('03') === 'trigger, mychar, dress, blue, thing' && await tagsOf('02') === 'trigger, mychar, short hair', 'Remove and Replace work across the chosen images', await tagsOf('03'));
  await page.fill('#bulkFront', 'mychar'); await page.click('#bBulkFront'); await yes();
  ok(await tagsOf('04') === 'mychar, trigger' && await tagsOf('03') === 'mychar, trigger, dress, blue, thing', '“To front” moves a tag to the front of every image that has it');
  await page.click('#bBulkFront'); await settle(); ok(await page.evaluate(() => /Nothing to change/.test(document.getElementById('toast').textContent)), 'an action with nothing to do says so and changes nothing');
  r = await page.evaluate(() => [Datasetup.tagFns.dedupe()('a, B, a, b , c'), Datasetup.tagFns.dedupe()('a,  b'), Datasetup.capFns.remove('a hat')('She wears a hat, smiling.'), Datasetup.capFns.add('In daylight.', 'end')('A street.')]);
  ok(r[0] === 'a, B, c' && r[1] === 'a,  b' && r[2] === 'She wears, smiling.' && r[3] === 'A street. In daylight.', 'duplicates are removed in any spelling; a file with nothing to fix is left exactly as it is', r);
  await page.click('#bInCap'); await settle(); await page.fill('#bulkFrom', 'RED dress'); await page.fill('#bulkTo', 'gown'); await page.click('#bBulkReplace'); await settle();
  ok(await capOf('01') === 'A woman in a gown wears a hat.' && await page.evaluate(() => document.getElementById('bulkFront').offsetParent === null), 'in captions, words are replaced whole in any letter case; the tag-only rows are hidden', await capOf('01'));
  await page.click('#bInTags'); await page.click('#bScopeSelected');
  for (let i = 0; i < 6; i++) { await page.click('#bUndo'); await settle(); }
  ok(await tagsOf('04') === '' && await tagsOf('01') === 'mychar, long hair, cap' && await capOf('01') === 'A woman in a red dress wears a hat.', 'each bulk action is one Undo step, captions included', [await tagsOf('04'), await tagsOf('01')]);

  // ---------------- the dataset's tags
  await page.click('#bLowTags'); await settle();
  r = await chips('dataChips');
  ok(r[0] === 'cap3' && r[1] === 'mychar3' && r.includes('Blue Dress1') && /across 4 images/.test(await page.evaluate(() => document.getElementById('dataInfo').title)), '“Dataset tags” lists every tag with the number of images it is on, most used first', r);
  await page.fill('#dataFind', 'hair'); await settle(); r = await chips('dataChips'); ok(r.join() === 'long hair1,short hair1', 'its search narrows the chips', r);
  await page.fill('#dataFind', ''); await page.selectOption('#dataSort', 'name'); await settle(); ok((await chips('dataChips'))[0].startsWith('Blue Dress'), 'and they can be put in A to Z order');
  await chip('dataChips', 'long hair').click(); await settle(); await act('dataAct', 'Add to selected (3)').click(); await settle();
  ok(await tagsOf('02') === 'mychar, short hair, cap, long hair', 'a tag of the dataset can be added to the selected images', await tagsOf('02'));
  await chip('dataChips', 'cap').click(); await settle(); await act('dataAct', 'Remove').click(); r = await yes();
  ok(/change 3 images/.test(r) && await tagsOf('01') === 'mychar, long hair' && !(await chips('dataChips')).some(c => c.startsWith('cap')), 'removing a tag everywhere asks first, then removes it', r);
  await chip('dataChips', 'mychar').click(); await settle(); await act('dataAct', 'Rename').click(); await typeAnswer('character'); await yes();
  ok(await tagsOf('03') === 'character, Blue Dress, thing, object, long hair', 'and so does renaming one everywhere', await tagsOf('03'));
  await chip('dataChips', 'short hair').click(); await settle(); await act('dataAct', 'Filter by').click(); await settle();
  ok(await page.evaluate(() => document.getElementById('tFilter').value) === 'short hair' && await page.evaluate(() => Datasetup.state.entries.filter(e => !e.hide).length) === 1, '“Filter by” puts the tag in the list’s filter');
  await page.fill('#tFilter', ''); await settle();

  // ---------------- "This image" while several are selected; saving
  await page.click('#bPmImage'); await settle();
  ok(await page.evaluate(() => Datasetup.panelMode === 'image' && !document.getElementById('pmImage').hidden && document.getElementById('tagText').value.startsWith('character')), '“This image” shows the boxes of the image on screen even with several selected');
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(400); ok(await page.evaluate(() => Datasetup.panelMode) === 'image', 'and stays while stepping through them');
  await page.keyboard.press('Escape'); await settle(); await page.keyboard.down('Control'); await row(1).click(); await page.keyboard.up('Control'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => Datasetup.panelMode) === 'selected', 'a new selection of several turns the panel to “Selected” again');
  await page.keyboard.press('Control+Shift+s'); await page.waitForFunction(() => document.getElementById('busy').style.display === 'none'); await settle();
  ok(read('01_jagged.txt') === 'character, long hair' && read('03_bigger.txt') === 'character, Blue Dress, thing, object, long hair' && read('04_wide.txt') === null && read('backups/01_jagged.txt') === 'mychar, red dress, long hair, hat', 'Save all writes the changed files, with the originals kept in the backups folder', [read('01_jagged.txt'), read('03_bigger.txt')]);
  r = await page.evaluate(() => { const missing = []; document.querySelectorAll('button, [data-k], #fText, #fKind').forEach(el => { if (el.closest('#keyList, #dlg') || !el.offsetParent) return; const t = el.title || (el.closest('.c') || {}).title; if (!t) missing.push(el.id || el.dataset.k || el.textContent); }); return missing; });
  ok(r.length === 0, 'every control shown has a description', r);

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
