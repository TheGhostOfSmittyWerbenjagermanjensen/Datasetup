// SPDX-License-Identifier: MIT
// The menu a right-click opens on a tag: out of this image, out of many, never suggested; and the list in Settings.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/';
(async () => {
  fs.writeFileSync(D + '01_jagged.txt', 'mychar, smile, dress, red dress'); fs.writeFileSync(D + '02_same_shape.txt', 'mychar, smile'); fs.writeFileSync(D + '03_bigger.txt', 'smile, tree'); fs.writeFileSync(D + '04_wide.txt', 'tree');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1700, height: 950 }, permissions: ['clipboard-read', 'clipboard-write'] })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await page.waitForTimeout(400);
  const menu = () => page.evaluate(() => { const m = document.getElementById('ctx'); return m.hidden ? null : { heads: [...m.querySelectorAll('.note')].map(x => x.textContent), items: [...m.querySelectorAll('button')].map(b => b.textContent), lines: m.querySelectorAll('hr').length }; });
  const rightOn = async (tag) => { const r = await page.evaluate((tag) => { const t = Datasetup.tagRects2().find(x => x.text === tag); const q = t.rects[0]; return [(q.left + q.right) / 2, (q.top + q.bottom) / 2]; }, tag); await page.mouse.click(r[0], r[1], { button: 'right' }); await page.waitForTimeout(150); return menu(); };
  const pick = async (label) => { await page.locator('#ctx button', { hasText: label }).first().click(); await page.waitForTimeout(250); };
  const yes = async () => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); await page.click('#dlgBtns .primary'); await page.waitForTimeout(300); return t; };
  const tagsOf = () => page.evaluate(async () => { const out = {}; for (const e of Datasetup.state.entries) { const t = Datasetup.texts.get(e.rel); out[e.rel.slice(0, 2)] = t && t.tags.loaded ? t.tags.text : null; } return out; });
  const box = () => page.evaluate(() => document.getElementById('tagText').value);
  let m, r;

  // ---------------- a plain tag
  m = await rightOn('smile');
  ok(m && m.heads.join('|') === '“smile”' && m.items.join('|') === 'Remove from this image|Remove from all 4 images in the folder|Never suggest “smile”|Cut|Copy|Paste' && m.lines === 2, 'a right-click on any tag offers to take it out of this image or of all, and never to suggest it', m);
  await pick('Remove from this image');
  ok(await box() === 'mychar, dress, red dress' && (await menu()) === null, 'out of this image', await box());
  await page.keyboard.press('Control+z'); ok(await box() === 'mychar, smile, dress, red dress', 'and Undo puts it back', await box());
  // ---------------- cut, copy and paste, which the browser's own menu would have offered
  const clipText = () => page.evaluate(() => navigator.clipboard.readText());
  await rightOn('smile'); await pick('Copy'); ok(await clipText() === 'smile' && await box() === 'mychar, smile, dress, red dress', 'Copy, with nothing selected, copies the tag the menu was opened on', await clipText());
  await page.evaluate(() => { const t = document.getElementById('tagText'); t.focus(); t.setSelectionRange(0, 6); }); await rightOn('mychar'); await pick('Copy'); ok(await clipText() === 'mychar', 'and with text selected it copies that', await clipText());
  await page.evaluate(() => { const t = document.getElementById('tagText'); t.focus(); t.setSelectionRange(0, 0); }); await rightOn('smile'); await pick('Cut'); await page.waitForTimeout(200);
  ok(await clipText() === 'smile' && await box() === 'mychar, dress, red dress', 'Cut takes the tag out and keeps it on the clipboard', [await clipText(), await box()]);
  await page.evaluate(() => navigator.clipboard.writeText('XX')); await rightOn('dress'); await pick('Paste'); await page.waitForTimeout(300);
  r = await box(); ok(r.includes('XX') && r.replace('XX', '') === 'mychar, dress, red dress', 'Paste puts the clipboard’s text in where the box was clicked', r);
  await page.evaluate(() => Datasetup.setTagText('mychar, smile, dress, red dress')); await page.waitForTimeout(200);

  // ---------------- out of all the images, as one step
  await rightOn('smile'); await pick('Remove from all 4 images'); r = await yes();
  ok(/3 images/.test(r), 'taking it out of all asks first, with the number of images that have it', r);
  r = await tagsOf(); ok(r['01'] === 'mychar, dress, red dress' && r['02'] === 'mychar' && r['03'] === 'tree' && r['04'] === 'tree', 'and takes it out of each', r);
  const tip = async (id) => { await page.hover('#' + id); return page.evaluate((id) => document.getElementById(id).title, id); };
  r = await tip('bUndo'); ok(/^Undo “Remove “smile”” in every image it changed\. \(/.test(r), 'the Undo button then says what it would take back, and that it is in every image', r);
  await page.click('#tagText'); await page.keyboard.press('Control+z'); await page.waitForTimeout(250);
  r = await tagsOf(); ok(r['01'] === 'mychar, smile, dress, red dress' && r['02'] === 'mychar, smile' && r['03'] === 'smile, tree', 'Undo on This image takes the whole action back, not this image’s part alone', r);
  r = await tip('bRedo'); ok(/^Redo “Remove “smile”” in every image it changed\./.test(r), 'and once undone the Redo button says the same of doing it again', r);
  await page.keyboard.press('Control+y'); await page.waitForTimeout(250); r = await tagsOf(); ok(r['02'] === 'mychar', 'and Redo does it again', r);
  await page.keyboard.press('Control+z'); await page.waitForTimeout(250);

  // ---------------- an underlined tag keeps its own choices, with the new ones under a line
  m = await rightOn('dress');
  ok(m && m.heads.length === 2 && /already said/.test(m.heads[0]) && m.heads[1] === '“dress”' && m.items.slice(0, 4).join('|') === 'Remove “dress”|Remove “red dress”|Both are right in this image|Never underline this pair, in any image' && m.items.slice(4).join('|') === 'Remove from all 4 images in the folder|Never suggest “dress”|Cut|Copy|Paste' && m.lines === 3,
    'an underlined tag keeps its four choices; the new ones follow, without a second “this image”', m);
  await page.keyboard.press('Escape'); ok((await menu()) === null, 'Esc closes the menu');

  // ---------------- selected and listed images
  await page.click('#list .row >> nth=0'); await page.click('#list .row >> nth=1', { modifiers: ['Control'] }); await page.click('#bPmImage'); await page.waitForTimeout(200);
  await page.fill('#fText', '0'); await page.waitForTimeout(200); await page.fill('#tFilter', 'smile'); await page.waitForFunction(() => !/Reading/.test(document.getElementById('tfCount').textContent)); await page.waitForTimeout(200);
  m = await rightOn('smile');
  ok(m && m.items.join('|') === 'Remove from this image|Remove from the 2 selected images|Remove from the 3 listed images|Remove from all 4 images in the folder|Never suggest “smile”|Cut|Copy|Paste', 'with several selected and a filter on, those two groups are offered too', m);
  await pick('Remove from the 2 selected images'); await yes(); r = await tagsOf();
  ok(r['01'] === 'mychar, dress, red dress' && r['02'] === 'mychar' && r['03'] === 'smile, tree', 'the selected ones only', r);
  await page.fill('#tFilter', ''); await page.fill('#fText', ''); await page.waitForTimeout(300); await page.click('#list .row >> nth=0'); await page.waitForTimeout(200); await page.click('#tagText'); await page.keyboard.press('Control+z'); await page.waitForTimeout(250);

  // ---------------- never suggest
  r = await page.evaluate(() => Datasetup.tcFind('smi', 8).map(o => o.name)); ok(r.includes('smile'), 'a tag of the dataset is suggested while typing', r);
  await rightOn('smile'); await pick('Never suggest “smile”');
  r = await page.evaluate(() => [Datasetup.S.atSkip, Datasetup.tcFind('smi', 8).map(o => o.name), document.getElementById('tagText').value]);
  ok(r[0] === 'smile' && !r[1].includes('smile') && /smile/.test(r[2]), 'Never suggest puts it on the list, out of the suggestions, and leaves the image’s tags alone', r);
  m = await rightOn('smile'); ok(m && m.items[m.items.length - 4] === 'Suggest “smile” again', 'the menu then offers to suggest it again', m && m.items);
  await page.keyboard.press('Escape');

  // ---------------- the list in Settings, under Tag help
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('atSkipList')); await page.waitForTimeout(200);
  r = await page.evaluate(() => ({ sec: document.getElementById('atSkipList').closest('section').dataset.sec, value: document.getElementById('atSkipList').value, count: document.getElementById('atSkipCount').textContent, clear: !document.getElementById('bAtSkipClear').disabled, tip: !!document.getElementById('bAtSkipClear').title }));
  ok(r.sec === 'help' && r.value === 'smile' && r.count === '1 tag' && r.clear && r.tip, 'the list is under Settings → Tag help, with its count and a button to empty it', r);
  await page.fill('#atSkipList', 'smile, tree\nhat'); await page.locator('#atSkipList').blur(); await page.waitForTimeout(300);
  r = await page.evaluate(() => [Datasetup.S.atSkip, document.getElementById('atSkipCount').textContent]); ok(r[0] === 'smile, tree, hat' && r[1] === '3 tags', 'it can be added to and edited there', r);
  await page.click('#bAtSkipClear'); r = await yes();
  ok(/3 tags/.test(r) && await page.evaluate(() => Datasetup.S.atSkip === '' && document.getElementById('atSkipCount').textContent === '0 tags' && document.getElementById('bAtSkipClear').disabled), 'and emptied, after a question', r);
  await page.keyboard.press('Escape');

  // ---------------- the chips of Selected and Dataset tags
  await page.click('#list .row >> nth=0'); await page.click('#list .row >> nth=2', { modifiers: ['Shift'] }); await page.click('#bPmSel'); await page.waitForTimeout(300);
  await page.locator('#someChips .chip', { hasText: 'tree' }).first().click({ button: 'right' }); await page.waitForTimeout(150); m = await menu();
  ok(m && m.heads.join() === '“tree”' && m.items.join('|') === 'Remove from the 3 selected images|Remove from all 4 images in the folder|Never suggest “tree”|Copy', 'a chip on Selected opens the same menu, without “this image”', m);
  ok(await page.evaluate(() => !document.querySelector('#someChips .chip.on')), 'a right-click does not choose the chip');
  await pick('Remove from all 4 images'); await yes(); r = await tagsOf(); ok(r['03'] === 'smile' && r['04'] === '', 'and acts on the images named', r);
  await page.keyboard.press('Control+z'); await page.waitForTimeout(250); r = await tagsOf(); ok(r['04'] === 'tree', 'with Undo as for any action on many', r);

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
