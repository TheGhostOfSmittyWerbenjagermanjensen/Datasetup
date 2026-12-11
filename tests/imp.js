// SPDX-License-Identifier: MIT
// Tag implications: fetching a list (the server "downloads" from tests/taglists), the dotted mark and its menu,
// chains, Bulk's two buttons, the missing ones under the Tags box, a list of one's own, and the switches.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), zlib = require('zlib');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/', read = (n) => fs.readFileSync(D + n, 'utf8');
fs.mkdirSync('taglists', { recursive: true });
fs.writeFileSync('taglists/imp-danbooru.csv', 'id,reason,creator_id,antecedent_name,consequent_name,status,forum_topic_id,created_at,updated_at,approver_id,forum_post_id\n1,,2,cat_ears,animal_ears,active,,1,1,3,\n2,,2,fox_ears,animal_ears,active,,1,1,3,\n3,,2,kitsune,fox_ears,active,,1,1,3,\n4,,2,tail,body_part,deleted,,1,1,3,\n5,,2,mychar,my_series,active,,1,1,3,\n');
fs.writeFileSync('taglists/imp-e621.csv.gz', zlib.gzipSync('id,antecedent_name,consequent_name,created_at,status\n4,tail,appendage,,active\n5,tail,old_thing,,pending\n'));
const own = path.join(__dirname, 'taglists', 'mine_imp.txt'); fs.writeFileSync(own, '# mine\nlong hair -> hair\ncat ears => kemonomimi\n');
(async () => {
  fs.writeFileSync(D + '01_jagged.txt', 'mychar, cat ears, animal ears, long hair'); fs.writeFileSync(D + '02_same_shape.txt', 'cat ears, tail');
  fs.writeFileSync(D + '03_bigger.txt', 'kitsune, animal_ears, fox ears'); fs.writeFileSync(D + '04_wide.txt', 'dress, red dress');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp && !document.getElementById('tagText').readOnly);
  const dlg = async (label) => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); if (label) { await page.locator('#dlgBtns button', { hasText: label }).first().click(); await page.waitForFunction(() => document.getElementById('dlg').hidden); } return t; };
  const settle = () => page.waitForTimeout(250);
  const go = async (n) => { await page.evaluate(async (n) => { await Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.rel.startsWith(n))); }, n); await page.waitForFunction(n => Datasetup.doc && Datasetup.doc.entry.rel.startsWith(n) && !document.getElementById('tagText').readOnly, n); await settle(); };
  const marks = () => page.evaluate(() => [...document.querySelectorAll('#tagBox .tback .rd')].map(s => s.textContent + ':' + [...s.classList].filter(c => c !== 'rd').join('')).join('|'));
  const tags = () => page.inputValue('#tagText');
  const state = () => page.evaluate(() => document.getElementById('impState').textContent);
  const set = (k, v) => page.evaluate(([k, v]) => Datasetup.setSetting(k, v), [k, v]);
  const menuOn = async (word) => { const box = await page.evaluate((w) => { const s = [...document.querySelectorAll('#tagBox .tback .rd')].find(x => x.textContent === w).getBoundingClientRect(); return [s.left + s.width / 2, s.top + s.height / 2]; }, word); await page.mouse.click(box[0], box[1], { button: 'right' }); await page.waitForFunction(() => !document.getElementById('ctx').hidden); return page.evaluate(() => document.getElementById('ctx').textContent); };
  let r;

  // ---------------- before a list is there
  ok(await marks() === '', 'without a list nothing is marked as implied', await marks());
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('bImpGet')); await settle();
  r = await page.evaluate(() => [document.getElementById('impState').textContent, document.getElementById('bImpGet').textContent, document.getElementById('bImpGet').style.display, document.getElementById('impFileRow').style.display, document.querySelector('[data-k="impList"]').value]);
  ok(/not on this computer yet/.test(r[0]) && r[1] === 'Download the list (2.5 MB)' && r[2] === '' && r[3] === 'none' && r[4] === 'danbooru', 'Settings says the list is not here yet and offers to fetch it', r);
  await page.click('#bImpGet'); r = await dlg('Download'); await page.waitForFunction(() => /In use/.test(document.getElementById('impState').textContent));
  ok(/Danbooru’s list/.test(r) && /Nothing about your images is sent/.test(r) && await state() === 'In use: 4 tags imply others.', 'it asks first, fetches, and then says how much it knows; an implication that is not active is left out', await state());
  await page.keyboard.press('Escape');

  // ---------------- the mark and its menu
  ok(await marks() === 'animal ears:implied', 'an implied tag beside the tag that implies it is underlined with dots', await marks());
  r = await menuOn('animal ears');
  ok(/“animal ears” is implied by “cat ears”/.test(r) && /Remove “animal ears”/.test(r) && /Both are right in this image/.test(r), 'a right-click says which tag implies it and what can be done', r.slice(0, 60));
  await page.locator('#ctx button', { hasText: 'Remove “animal ears”' }).click(); await settle();
  ok(await tags() === 'mychar, cat ears, long hair' && await marks() === '', 'Remove takes it out');
  await page.click('#tagText'); await page.keyboard.press('Control+z'); await settle(); ok(await marks() === 'animal ears:implied', 'and Undo brings it back');
  await menuOn('animal ears'); await page.locator('#ctx button', { hasText: 'Both are right in this image' }).click(); await settle();
  ok(await marks() === '', 'said to be right in this image, it is no longer marked');
  await go('03'); ok(await marks() === 'animal_ears:implied|fox ears:implied', 'implications are followed along a chain, and an underscore is a space', await marks());
  await go('04'); ok(await marks() === 'dress:sure', 'the mark for redundant tags is as it was', await marks());

  // ---------------- Bulk
  await page.click('#bPmBulk'); await settle();
  await page.click('#bScopeAll');
  ok(await page.evaluate(() => !document.getElementById('bBulkImplied').disabled && !!document.getElementById('bBulkImplied').title && !!document.getElementById('bBulkImplyAdd').title), 'Bulk has buttons to remove implied tags and to add them');
  await page.click('#bBulkImplied'); await page.waitForTimeout(400); if (!(await page.evaluate(() => document.getElementById('dlg').hidden))) await dlg('Do it'); await settle();
  r = await page.evaluate(() => Datasetup.state.entries.map(e => Datasetup.texts.get(e.rel).tags.text).join(' / '));
  ok(r === 'mychar, cat ears, animal ears, long hair / cat ears, tail / kitsune / dress, red dress', 'Remove implied tags takes them out everywhere, except the pair said to be right in one image; redundant tags are not its business', r);
  await page.click('#bUndo'); await settle(); await page.click('#bBulkImplyAdd'); await page.waitForTimeout(400); if (!(await page.evaluate(() => document.getElementById('dlg').hidden))) await dlg('Do it'); await settle();
  r = await page.evaluate(() => Datasetup.state.entries.map(e => Datasetup.texts.get(e.rel).tags.text).join(' / '));
  ok(r === 'mychar, cat ears, animal ears, long hair, my series / cat ears, tail, animal ears / kitsune, animal_ears, fox ears / dress, red dress', 'Add implied tags writes out the missing ones at the end', r);
  await page.click('#bUndo'); await settle();
  ok(read('02_same_shape.txt') === 'cat ears, tail', 'nothing was written to the files');

  // ---------------- the missing ones under the Tags box
  await page.click('#bPmImage'); await go('02');
  ok(await page.evaluate(() => document.getElementById('impMissBox').hidden), 'the missing implied tags are not listed unless asked for');
  await set('impMiss', true); await settle();
  r = await page.evaluate(() => [document.getElementById('impMissBox').hidden, document.getElementById('impMissBox').textContent]);
  ok(!r[0] && r[1] === 'Implied, not here:+ animal ears', 'asked for, they stand under the Tags box', r[1]);
  await set('impList', 'both'); await page.waitForFunction(() => /One of the two/.test(document.getElementById('impState').textContent));
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('bImpGet')); await page.click('#bImpGet'); r = await dlg('Download'); await page.waitForFunction(() => /In use: 5/.test(document.getElementById('impState').textContent)); await page.keyboard.press('Escape'); await settle();
  r = await page.evaluate(() => document.getElementById('impMissBox').textContent);
  ok(r === 'Implied, not here:+ animal ears+ appendage', 'with e621’s list too (packed, and only its active rows), more is known', r);
  await page.locator('#impMissBox button', { hasText: 'appendage' }).click(); await settle();
  ok(await tags() === 'cat ears, tail, appendage' && await page.evaluate(() => document.getElementById('impMissBox').textContent) === 'Implied, not here:+ animal ears', 'a click adds one');
  await set('impMiss', false);

  // ---------------- a list of one's own, and the switches
  await set('impFile', own); await set('impList', 'file'); await page.waitForFunction(() => /Your list is in use: 2/.test(document.getElementById('impState').textContent)); await go('01');
  r = await page.evaluate(() => Datasetup.texts.get(Datasetup.doc.entry.rel).tags.text); await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type(', hair, kemonomimi'); await settle();
  ok(await marks() === 'hair:sure|kemonomimi:implied', 'a file of one’s own, with “->” or “=>”, is used the same way; a tag that is redundant anyway keeps that mark', await marks());
  await set('redunMark', false); await go('04'); const none = await marks(); await go('01');
  ok(none === '' && await marks() === 'hair:implied|kemonomimi:implied', 'with the underlining of redundant tags off, implied tags are still marked');
  await set('redunMark', true); await set('impList', 'off'); await settle();
  ok(await marks() === 'hair:sure' && /not marked/.test(await state()) && await page.evaluate(() => document.getElementById('bBulkImplied').disabled), 'switched off, nothing is marked as implied and Bulk’s buttons are out of use', await marks());
  r = await page.evaluate(() => ['impList', 'impFile', 'impMiss'].filter(k => { const el = document.querySelector(`[data-k="${k}"]`); return !(el.title || el.closest('.c').title); })); ok(r.length === 0, 'the settings have descriptions', r);

  await browser.close(); fs.rmSync('taglists', { recursive: true, force: true });
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
