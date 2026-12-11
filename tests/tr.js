// SPDX-License-Identifier: MIT
// Translations: the dictionary (a small Parquet file standing in for the download), the tooltip and the suggestions,
// typing Japanese; and Bulk's Translate with a stand-in for the user's language model: tags and captions, as a
// second file, a second line, or in place.
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/', read = (n) => fs.existsSync(D + n) ? fs.readFileSync(D + n, 'utf8') : null;
fs.mkdirSync('taglists', { recursive: true }); fs.copyFileSync('fixtures/ja_small.parquet', 'taglists/ja.parquet');
fs.writeFileSync('taglists/danbooru.csv', 'cat_ears,0,900,\ncat_tail,0,800,\nlong_hair,0,700,\nsmile,0,600,\n');
const asked = [];
const model = http.createServer((req, res) => {
  if (req.method === 'GET') { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ object: 'list', data: [{ id: 'stand-in' }] })); }
  let body = ''; req.on('data', c => body += c); req.on('end', () => {
    const j = JSON.parse(body), sys = j.messages[0].content, user = j.messages[j.messages.length - 1].content; asked.push({ sys, user, pictures: typeof user !== 'string' });
    const lang = (sys.match(/into ([A-Z][A-Za-z ]+?)[.,]/) || [])[1] || '?', text = /^1\. /.test(user) ? user.split('\n').map(l => l.replace(/^(\d+)\. (.*)$/, (m, n, t) => `${n}. [${lang}:${t}]`)).join('\n') : `<think>hm</think>[${lang}] ${user}`;
    res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ model: 'stand-in', choices: [{ message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }));
  });
});
(async () => {
  await new Promise(r => model.listen(0, '127.0.0.1', r)); const port = model.address().port;
  for (const f of fs.readdirSync(D)) if (/\.(txt|caption)$/.test(f)) fs.rmSync(D + f);
  fs.writeFileSync(D + '01_jagged.txt', 'cat ears, long hair, mystery'); fs.writeFileSync(D + '01_jagged.caption', 'A girl with cat ears.');
  fs.writeFileSync(D + '02_same_shape.txt', 'smile, cat ears'); fs.writeFileSync(D + '02_same_shape.caption', 'She smiles.\nSecond line.');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp && !document.getElementById('tagText').readOnly);
  const dlg = async (label) => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); if (label) { await page.locator('#dlgBtns button', { hasText: label }).first().click(); await page.waitForFunction(() => document.getElementById('dlg').hidden); } return t; };
  const settle = () => page.waitForTimeout(250);
  const idle = async () => { await page.waitForFunction(() => document.getElementById('busy').style.display === 'none' && document.getElementById('popTr').hidden); await settle(); };
  const set = (k, v) => page.evaluate(([k, v]) => Datasetup.setSetting(k, v), [k, v]);
  const state = () => page.evaluate(() => document.getElementById('trState').textContent);
  const hover = async (word) => { const p = await page.evaluate((w) => { const ta = document.getElementById('tagText'), i = ta.value.indexOf(w), r = Datasetup.tagRects().find(t => t.start <= i && t.end >= i + w.length).rects[0]; return [r.left + r.width / 2, r.top + r.height / 2]; }, word); await page.mouse.move(p[0] - 3, p[1]); await page.mouse.move(p[0], p[1]); await page.waitForTimeout(80); return page.evaluate(() => document.getElementById('tagText').title); };
  let r;

  // ---------------- the dictionary
  ok(await hover('cat ears') === '', 'to begin with nothing is translated');
  await set('trFrom', 'ja'); await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('bTrGet')); await settle();
  r = await page.evaluate(() => [document.getElementById('trState').textContent, document.getElementById('bTrGet').style.display, document.getElementById('trLangRow').style.display]);
  ok(/not on this computer yet/.test(r[0]) && r[1] === '' && r[2] === 'none', 'the Japanese dictionary has to be fetched first', r[0]);
  await page.click('#bTrGet'); r = await dlg('Download'); await page.waitForFunction(() => /In use/.test(document.getElementById('trState').textContent));
  ok(/Hugging Face/.test(r) && /without review by a person/.test(r) && await state() === 'In use: Japanese names for 5 tags.', 'it says where it comes from and how it was made, and is read (a Parquet file) once fetched', await state());
  await page.keyboard.press('Escape');
  ok(await hover('cat ears') === 'cat ears · 猫耳, ネコミミ' && await hover('mystery') === '', 'resting the pointer on a tag shows its names; a tag it does not have shows nothing', await hover('cat ears'));
  await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type(', ca'); await page.waitForFunction(() => !document.getElementById('tc').hidden);
  r = await page.evaluate(() => [...document.querySelectorAll('#tc .tcrow')].map(x => x.querySelector('.tcname').textContent + '|' + ((x.querySelector('.tcvia') || {}).textContent || '')).join(' / '));
  ok(/cat ears\|猫耳/.test(r), 'the suggestions while typing show them too', r);
  await page.keyboard.press('Escape'); await page.keyboard.press('Backspace'); await page.keyboard.press('Backspace'); await page.keyboard.insertText('猫'); await page.waitForFunction(() => !document.getElementById('tc').hidden);
  r = await page.evaluate(() => [...document.querySelectorAll('#tc .tcrow')].map(x => x.querySelector('.tcname').textContent + '|' + ((x.querySelector('.tcvia') || {}).textContent || '')).join(' / '));
  ok(/^cat ears\|← 猫耳/.test(r) && /cat tail\|← 猫尻尾/.test(r), 'and typing Japanese finds the tag', r);
  await page.keyboard.press('Tab'); await settle(); ok(/, cat ears,? ?$/.test(await page.inputValue('#tagText')), 'which is written in its own name', await page.inputValue('#tagText'));
  await page.keyboard.press('Escape'); await page.evaluate(() => Datasetup.setTagText('cat ears, long hair, mystery')); await settle();

  // ---------------- one's own language model
  r = await page.evaluate(async (port) => (await (await fetch('/api/captioner/use', { method: 'POST', headers: { 'X-MS-Token': MS.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'server', url: `http://127.0.0.1:${port}/v1` }) })).json()), port);
  await page.click('#bPmBulk'); await page.click('#bScopeAll'); await page.click('#bInTags'); await settle();
  await page.click('#bBulkTr'); await page.waitForFunction(() => !document.getElementById('popTr').hidden); await page.fill('#trInto', 'Simplified Chinese');
  r = await page.evaluate(() => [document.getElementById('trWhat').textContent, document.getElementById('trEnd').value, document.querySelector('#trHow option[value="line"]').disabled, document.getElementById('trDictRow').style.display, document.getElementById('trNote').textContent]);
  ok(/The tags of 4 images/.test(r[0]) && r[1] === 'zh' && r[2] && r[3] === '' && /name\.zh\.txt/.test(r[4]) && /is not touched/.test(r[4]), 'Translate says what it will do: for tags a second file or in place, the ending from the language', r[4].slice(0, 70));
  await page.click('#bTrGo'); await idle();
  ok(read('01_jagged.zh.txt') === '猫耳, ロングヘアー, [Simplified Chinese:mystery]' && read('02_same_shape.zh.txt') === '笑顔, 猫耳' && read('01_jagged.txt') === 'cat ears, long hair, mystery' && !fs.existsSync(D + '03_bigger.zh.txt'), 'tags: a second file for each image that has tags, from the dictionary where it has them and the model for the rest; the tag files untouched', read('01_jagged.zh.txt'));
  ok(asked.length === 1 && !asked[0].pictures && /1\. mystery/.test(asked[0].user) && /Simplified Chinese/.test(asked[0].sys), 'the model was asked once, in words only, for the one tag the dictionary lacks', asked.map(a => a.user));
  await page.click('#bBulkTr'); await page.waitForFunction(() => !document.getElementById('popTr').hidden); await page.uncheck('#trDict'); await page.selectOption('#trHow', 'replace'); await page.click('#bTrGo'); await idle();
  r = await page.evaluate(() => Datasetup.state.entries.slice(0, 2).map(e => Datasetup.texts.get(e.rel).tags.text).join(' / '));
  ok(r === '[Simplified Chinese:cat ears], [Simplified Chinese:long hair], [Simplified Chinese:mystery] / [Simplified Chinese:smile], [Simplified Chinese:cat ears]' && asked.length === 2 && !/mystery/.test(asked[1].user), 'in place, without the dictionary: every tag by the model, and a tag it has translated before is not asked for again', r);
  ok(read('01_jagged.txt') === 'cat ears, long hair, mystery', 'which is unsaved until you save'); await page.click('#bUndo'); await settle();
  ok(await page.evaluate(() => Datasetup.texts.get(Datasetup.state.entries[0].rel).tags.text) === 'cat ears, long hair, mystery', 'and Undo takes it back');

  await page.click('#bInCap'); await settle(); await page.click('#bBulkTr'); await page.waitForFunction(() => !document.getElementById('popTr').hidden); await page.fill('#trInto', 'Spanish'); await page.selectOption('#trHow', 'line');
  ok(await page.evaluate(() => /second line/.test(document.getElementById('trNote').textContent) && document.getElementById('trDictRow').style.display === 'none'), 'captions can also get a second line'); const n0 = asked.length;
  await page.click('#bTrGo'); await idle();
  r = await page.evaluate(() => Datasetup.state.entries.slice(0, 2).map(e => Datasetup.texts.get(e.rel).caption.text));
  ok(r[0] === 'A girl with cat ears.\n[Spanish] A girl with cat ears.' && r[1] === 'She smiles.\n[Spanish] She smiles.' && asked.length === n0 + 2, 'the first line stays and its translation becomes the second; what the model thought aloud is left out', r);
  await page.click('#bUndo'); await settle();
  await page.click('#bBulkTr'); await page.waitForFunction(() => !document.getElementById('popTr').hidden); await page.selectOption('#trHow', 'file'); await page.fill('#trEnd', 'es'); await page.click('#bTrGo'); await idle();
  ok(read('01_jagged.es.caption') === '[Spanish] A girl with cat ears.' && read('01_jagged.caption') === 'A girl with cat ears.' && /Wrote 2 files ending in \.es\.caption/.test(await page.evaluate(() => document.getElementById('toast').textContent)), 'or a second file, name.es.caption', read('01_jagged.es.caption'));
  await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await settle();
  ok(await page.evaluate(() => Datasetup.state.entries.length) === 4, 'the second files are not taken for images or for the images’ own text');

  // ---------------- the model as the reading aid
  await page.evaluate(() => Datasetup.setWorkspace('tags')); await set('trLang', 'Simplified Chinese'); await set('trFrom', 'llm'); await page.click('#bPmImage'); await page.waitForFunction(() => !document.getElementById('tagText').readOnly); await settle();
  ok(await hover('cat ears') === 'cat ears · [Simplified Chinese:cat ears]', 'with one’s own model as the source, what it has translated is kept and shown, also after a reload', await hover('cat ears'));
  ok(await page.evaluate(() => ['trFrom', 'trLang'].every(k => { const el = document.querySelector(`[data-k="${k}"]`); return !!(el.title || el.closest('.c').title); }) && !!document.getElementById('bBulkTr').title), 'the settings and the button have descriptions');

  await browser.close(); model.close(); fs.rmSync('taglists', { recursive: true, force: true }); for (const f of fs.readdirSync(D)) if (/\.(zh|es)\./.test(f)) fs.rmSync(D + f);
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
