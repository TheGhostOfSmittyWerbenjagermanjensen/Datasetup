// SPDX-License-Identifier: MIT
// Tag autocomplete: suggestions from the dataset and from a tag list, taking one with a key, the boxes it works in,
// and fetching or choosing a list. The server "downloads" lists from tests/taglists (DATASETUP_TEST_TAGLISTS).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/', read = (n) => fs.existsSync(D + n) ? fs.readFileSync(D + n, 'utf8') : null;
fs.mkdirSync('taglists', { recursive: true });
fs.writeFileSync('taglists/danbooru.csv', '1girl,0,8483124,"sole_female,1girls"\nlong_hair,0,6263710,"/lh,longhair"\nlooking_at_viewer,0,4000000,\nlong_sleeves,0,2000000,\nlongcat,4,900,\n"say_""hi""",3,500,\n^_^,0,400,\nhatsune_miku,4,300000,miku\nlow_twintails,0,90000,\n');
fs.writeFileSync('taglists/e621.csv', 'anthro,0,4489564,"anthromorph"\nlong_ears,0,700000,\nlongma,5,3000,\nlore_thing,8,10,\n');
const own = path.join(__dirname, 'taglists', 'mine.txt'); fs.writeFileSync(own, 'zebra stripes\nzeppelin\n');
(async () => {
  fs.writeFileSync(D + '01_jagged.txt', 'mychar, red dress'); fs.writeFileSync(D + '02_same_shape.txt', 'mychar, long coat, lonely road'); fs.writeFileSync(D + '03_bigger.txt', 'mychar, long coat');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1700, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const settle = () => page.waitForTimeout(220), idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const set = (k, v) => page.evaluate(([k, v]) => Datasetup.setSetting(k, v), [k, v]).then(() => page.waitForTimeout(350));
  const rows = () => page.evaluate(() => document.getElementById('tc').hidden ? null : [...document.querySelectorAll('#tc .tcrow')].map(r => r.textContent));
  const val = (id) => page.evaluate(i => document.getElementById(i).value, id);
  const yes = async () => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); await page.click('#dlgBtns .primary'); await settle(); return t; };
  const tagsEnd = async (t) => { await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type(t, { delay: 15 }); await settle(); };
  let r;
  await page.evaluate(() => Datasetup.setWorkspace('tags')); await settle(); await page.evaluate(() => Datasetup.loadAllTexts()); await settle();

  // ---------------- the dataset's own tags, with no list yet
  ok(await page.evaluate(() => Datasetup.S.tcList === 'danbooru' && Datasetup.S.tcKey === 'Tab|Enter' && Datasetup.S.tcOn === true), 'autocomplete is on, wants Danbooru’s list and takes suggestions with Tab or Enter');
  await tagsEnd(', l'); ok(await rows() === null, 'one letter is not enough to suggest anything');
  await page.keyboard.type('o', { delay: 15 }); await settle(); r = await rows();
  ok(r && r.length === 2 && r[0] === 'long coatin 2 here' && r[1] === 'lonely roadin 1 here', 'from two letters on, the tags the dataset already uses are suggested, the most used first', r);
  ok(await val('tagText') === 'mychar, red dress, lo', 'and nothing is filled in by itself');
  r = await page.evaluate(() => { const b = document.getElementById('tc').getBoundingClientRect(), t = document.getElementById('tagBox').getBoundingClientRect(); return b.top > t.top && b.top < t.bottom + 10 && b.left >= t.left; }); ok(r, 'the list appears by the tag being typed');
  await page.keyboard.press('Tab'); await settle();
  ok(await val('tagText') === 'mychar, red dress, long coat, ' && await rows() === null && await page.evaluate(() => document.activeElement.id === 'tagText' && document.activeElement.selectionStart === 30), 'Tab takes the first suggestion, adds a comma and leaves the caret ready for the next tag', await val('tagText'));
  await page.keyboard.press('Control+z'); await settle(); ok(await val('tagText') === 'mychar, red dress, lo', 'taking a suggestion is one step for Undo', await val('tagText'));
  await page.keyboard.type('n', { delay: 15 }); await settle(); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Tab'); await settle();
  ok(await val('tagText') === 'mychar, red dress, lonely road, ', 'the arrow keys choose another suggestion', await val('tagText'));
  await page.keyboard.type('lo', { delay: 15 }); await settle(); await page.keyboard.press('Escape'); await settle();
  ok(await rows() === null && await val('tagText') === 'mychar, red dress, lonely road, lo' && await page.evaluate(() => document.activeElement.id === 'tagText'), 'Esc puts the list away and leaves the text and the box alone');
  await page.keyboard.type('n', { delay: 15 }); await settle(); await page.locator('#tc .tcrow').first().click(); await settle();
  ok(await val('tagText') === 'mychar, red dress, lonely road, long coat, ' && await page.evaluate(() => document.activeElement.id === 'tagText'), 'a suggestion can also be clicked', await val('tagText'));
  await page.keyboard.press('Control+a'); await page.keyboard.type('mychar, re', { delay: 15 }); await settle(); r = await rows();
  ok(r && r[0].startsWith('red dress'), 'a tag is suggested wherever it is being typed', r);
  await page.keyboard.press('Escape'); await page.keyboard.press('Control+a'); await page.keyboard.type('lon, mychar', { delay: 15 }); for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowLeft'); await page.keyboard.type('e', { delay: 15 }); await settle();
  await page.keyboard.press('Tab'); await settle(); ok(await val('tagText') === 'lonely road, mychar', 'in the middle of the list a suggestion replaces only that tag, and adds no comma', await val('tagText'));
  await page.keyboard.press('Control+a'); await page.keyboard.type('mychar, red dress', { delay: 15 }); await page.keyboard.press('Escape'); await page.keyboard.press('Control+s'); await idle(); await settle();

  // ---------------- a general list
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('tcOn')); await settle();
  ok(/Not downloaded yet/.test(await page.evaluate(() => document.getElementById('tcState').textContent)) && /Download the list \(5\.6 MB\)/.test(await page.evaluate(() => document.getElementById('bTcGet').textContent)), 'Settings says the list is not downloaded yet, and offers it with its size');
  await page.click('#bTcGet'); r = await yes(); await idle(); await settle();
  ok(/DraconicDragon/.test(r) && /public domain/.test(r) && /gathered from Danbooru/.test(r) && /adult terms/.test(r) && fs.existsSync('samdata/tag_lists/danbooru.csv'), 'downloading asks first and says where the list comes from and what it is', r.slice(0, 90));
  ok(/In use: 9 tags\./.test(await page.evaluate(() => document.getElementById('tcState').textContent)) && await page.evaluate(() => document.getElementById('bTcGet').style.display === 'none'), 'after which it is in use', await page.evaluate(() => document.getElementById('tcState').textContent));
  await page.keyboard.press('Escape'); await settle(); await tagsEnd(', lo'); r = await rows();
  ok(JSON.stringify(r) === JSON.stringify(['long coatin 2 here', 'lonely roadin 1 here', 'long hair6.3M', 'looking at viewer4.0M', 'long sleeves2.0M', 'low twintails90k', 'longcatcharacter · 900']), 'the dataset’s tags come first, then the list’s, the most common first, with spaces and their kind', r);
  await page.keyboard.type('ngh', { delay: 15 }); await settle(); r = await rows();
  ok(r && r.length === 1 && r[0] === 'long hair← longhair6.3M', 'a tag is found by its other names too', r);
  await page.keyboard.press('Tab'); await settle(); ok(await val('tagText') === 'mychar, red dress, long hair, ', 'and it is the tag itself that is written', await val('tagText'));
  await page.keyboard.type('say', { delay: 15 }); await settle(); r = await rows(); ok(r && r[0].startsWith('say "hi"'), 'names with quotes in the list are read correctly', r);
  await page.keyboard.press('Escape'); await page.keyboard.press('Control+a'); await page.keyboard.type('^_', { delay: 15 }); await settle(); await page.keyboard.press('Tab'); await settle();
  ok(await val('tagText') === '^_^, ', 'faces keep their underscores', await val('tagText'));
  await set('tcSpaces', false); await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type('long_h', { delay: 15 }); await settle(); await page.keyboard.press('Tab'); await settle();
  ok(await val('tagText') === '^_^, long_hair, ', 'and with spaces unticked every tag does', await val('tagText'));
  await set('tcSpaces', true);

  // ---------------- a tag typed in front of another
  await page.click('#tagText'); await page.keyboard.press('Control+a'); await page.keyboard.type('mychar, smile', { delay: 10 }); await page.keyboard.press('Escape');
  await page.keyboard.press('Home'); for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.type('long h', { delay: 15 }); await settle(); r = await rows();
  ok(r && r[0].startsWith('long hair') && await val('tagText') === 'mychar, long hsmile', 'a tag typed from its first letter in front of another one gets suggestions too', [r, await val('tagText')]);
  await page.keyboard.press('Tab'); await settle();
  ok(await val('tagText') === 'mychar, long hair, smile' && await page.evaluate(() => document.getElementById('tagText').selectionStart) === 19, 'taking one puts it there with a comma after it, and the caret after that', await val('tagText'));
  await page.keyboard.press('Home'); for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight'); await page.keyboard.type('ha', { delay: 15 }); await settle(); r = await rows();
  ok(r === null && await val('tagText') === 'mychahar, long hair, smile', 'typing inside a tag that is already there suggests nothing, as before', [r, await val('tagText')]);
  await page.keyboard.press('Home'); await page.keyboard.type('re', { delay: 15 }); await settle(); r = await rows(); await page.keyboard.press('Tab'); await settle();
  ok(r && /^[^,]+, mychahar, long hair, smile$/.test(await val('tagText')), 'at the very start of the box too', [r && r[0], await val('tagText')]);
  await page.keyboard.press('Control+a'); await page.keyboard.type('^_^, long_hair, ', { delay: 5 }); await page.keyboard.press('Escape'); await set('tcSpaces', false); await set('tcSpaces', true);

  // ---------------- the key
  await set('tcKey', 'Enter'); await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type('hat', { delay: 15 }); await settle(); await page.keyboard.press('Tab'); await settle();
  ok(await val('tagText') === '^_^, long_hair, hat', 'with Enter chosen, Tab no longer takes a suggestion', await val('tagText'));
  await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type('s', { delay: 15 }); await settle(); await page.keyboard.press('Enter'); await settle();
  ok(await val('tagText') === '^_^, long_hair, hatsune miku, ', 'and Enter does', await val('tagText'));
  await set('tcKey', 'Tab');

  // ---------------- the other boxes
  await page.click('#bPmBulk'); await settle(); await page.click('#bulkAdd'); await page.keyboard.type('myc', { delay: 15 }); await settle(); r = await rows();
  ok(r && r[0] === 'mycharin 3 here', 'Bulk’s boxes suggest too', r); await page.keyboard.press('Tab'); await settle();
  ok(await val('bulkAdd') === 'mychar, ' && await page.evaluate(() => document.activeElement.id === 'bulkAdd'), 'Add takes several tags, so a comma follows', await val('bulkAdd'));
  await page.click('#bulkFrom'); await page.keyboard.type('red', { delay: 15 }); await settle(); await page.keyboard.press('Tab'); await settle();
  ok(await val('bulkFrom') === 'red dress', 'Replace’s first box takes one tag, so no comma is added', await val('bulkFrom'));
  for (const id of ['bulkRemove', 'bulkTo', 'bulkFront']) { await page.click('#' + id); await page.keyboard.type('lone', { delay: 15 }); await settle(); r = await rows(); await page.keyboard.press('Tab'); await settle(); ok(r && await val(id) === 'lonely road, ', `${id} suggests and completes`, await val(id)); }
  await page.click('#bInCap'); await settle(); await page.fill('#bulkAdd', ''); await page.click('#bulkAdd'); await page.keyboard.type('long', { delay: 15 }); await settle();
  ok(await rows() === null, 'for captions the Bulk boxes suggest nothing: those are words, not tags'); await page.click('#bInTags'); await settle();
  await page.locator('#list .row').nth(1).click(); await page.locator('#list .row').nth(2).click({ modifiers: ['Control'] }); await page.waitForTimeout(500);
  await page.click('#bPmSel'); await page.waitForTimeout(500); await page.click('#allText'); await page.keyboard.press('Control+End'); await page.keyboard.type(', lone', { delay: 15 }); await settle(); r = await rows(); await page.keyboard.press('Tab'); await settle();
  ok(r && /lonely road, $/.test(await val('allText')), '“Tags in all” suggests and completes', await val('allText'));
  await page.keyboard.press('Escape'); await settle();

  // ---------------- both lists, e621 alone, a file of one's own, none, off
  await page.locator('#list .row').nth(0).click(); await settle(); await page.click('#bPmImage'); await settle();
  await page.click('#tagText'); await page.keyboard.press('Control+a'); await page.keyboard.type('mychar, red dress', { delay: 15 }); await page.keyboard.press('Escape'); await settle();
  await set('tcList', 'both'); await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('tcOn')); await settle();
  ok(/Download the list \(3\.8 MB\)/.test(await page.evaluate(() => document.getElementById('bTcGet').textContent)), 'choosing both lists asks only for the one still missing');
  await page.click('#bTcGet'); r = await yes(); await idle(); await settle(); ok(/e621/.test(r) && /In use: 9 tags \(danbooru\), 4 tags \(e621\)/.test(await page.evaluate(() => document.getElementById('tcState').textContent)), 'and both are then in use', await page.evaluate(() => document.getElementById('tcState').textContent));
  await page.keyboard.press('Escape'); await settle();
  const sugg = (q) => page.evaluate(q => Datasetup.tcFind(q, 8).map(o => o.write + '|' + o.kind), q);
  r = await sugg('long'); ok(r.join() === 'long coat|here,long hair|,long sleeves|,long ears|,longma|species,longcat|character', 'with both lists the tags are merged by how common they are, each with its own site’s kinds', r);
  await set('tcList', 'e621'); r = await sugg('lo'); ok(r.join() === 'long coat|here,lonely road|here,long ears|,longma|species,lore thing|lore', 'e621’s list can be used alone', r);
  await set('tcList', 'file'); await page.evaluate(p => Datasetup.setSetting('tcFile', p), own); await page.waitForTimeout(500); r = await sugg('ze');
  ok(r.join() === 'zebra stripes|,zeppelin|', 'a file of one’s own, one tag a line, works as a list', r);
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('tcOn')); await settle(); ok(await page.evaluate(() => document.getElementById('tcFileRow').offsetParent !== null && /Your list is in use: 2 tags/.test(document.getElementById('tcState').textContent)), 'and Settings shows where it is');
  r = await page.evaluate(() => [...document.querySelectorAll('#popSettings [data-k^=tc], #bTcGet, #bTcFile')].filter(el => !(el.title || (el.closest('label') || el.closest('.c') || el).title)).map(el => el.dataset.k || el.id)); ok(r.length === 0, 'every control has a description', r);
  await page.keyboard.press('Escape'); await set('tcList', 'none'); r = await sugg('lo'); ok(r.join() === 'long coat|here,lonely road|here', '“my dataset only” uses no list', r);
  await set('tcOn', false); await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type(', long', { delay: 15 }); await settle(); ok(await rows() === null, 'and with suggestions switched off nothing appears');
  r = await page.evaluate(async () => (await fetch('/api/taglist?path=' + encodeURIComponent('C:/secret.json'), { headers: { 'X-MS-Token': MS_SERVER.token } })).status); ok(r === 400, 'the server reads only .csv and .txt files as tag lists', r);

  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  await browser.close(); process.exit(fails ? 1 : 0);
})();
