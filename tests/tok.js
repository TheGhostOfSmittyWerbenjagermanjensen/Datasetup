// SPDX-License-Identifier: MIT
// Token counts: CLIP's from the merge table that comes with the SAM engine, T5's from a vocabulary downloaded on
// request (the server "downloads" it from tests/taglists), the limit marker, and no count without the server.
// The expected CLIP numbers are what the transformers library gives for the same texts.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
// A small SentencePiece model file: each piece is a message with its text (field 1) and score (field 2).
const sp = (pieces) => Buffer.concat(pieces.map(([p, s, kind]) => { const t = Buffer.from(p, 'utf8'), f = Buffer.alloc(4); f.writeFloatLE(s); const body = Buffer.concat([Buffer.from([0x0a, t.length]), t, Buffer.from([0x15]), f, Buffer.from([0x18, kind || 1])]); return Buffer.concat([Buffer.from([0x0a, body.length]), body]); }));
fs.mkdirSync('taglists', { recursive: true });
fs.writeFileSync('taglists/t5_spiece.model', sp([['<unk>', 0, 2], ['</s>', 0, 3], ['▁', -2], ['▁long', -5], ['▁hair', -5], ['long', -6], ['hair', -6], [',', -3], ['▁red', -5], ['▁dress', -6], ['l', -7], ['o', -7], ['n', -7], ['g', -7], ['▁a', -4], ['s', -4]]));
const D = 'data2/', MANY = Array.from({ length: 80 }, () => 'red hat').join(', ');       // 239 CLIP tokens
(async () => {
  fs.writeFileSync(D + '02_same_shape.txt', MANY); fs.writeFileSync(D + '03_bigger.caption', Array.from({ length: 120 }, () => 'red hat').join(' ')); fs.writeFileSync(D + '03_bigger.txt', 'short, tags'); fs.writeFileSync(D + '04_wide.txt', 'red hat, blue coat');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1700, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp && !document.getElementById('tagText').readOnly);
  const set = (k, v) => page.evaluate(([k, v]) => Datasetup.setSetting(k, v), [k, v]).then(() => page.waitForTimeout(300));
  const info = (id) => page.evaluate(i => document.getElementById(i).textContent, id);
  const count = (t) => page.evaluate(t => Datasetup.tokCount(t), t);
  const type = async (id, t) => { await page.click('#' + id); await page.keyboard.press('Control+a'); await page.keyboard.type(t); await page.waitForTimeout(120); };
  let r;

  // ---------------- CLIP, which needs nothing fetched
  await page.waitForFunction(() => Datasetup.tokCount('a') !== null);
  ok(await page.evaluate(() => Datasetup.S.tokKind) === 'clip', 'tokens are counted for CLIP unless chosen otherwise');
  // ---------------- the list's filter for texts over the limit
  const shownRows = () => page.evaluate(() => Datasetup.state.entries.filter(e => !e.hide).map(e => e.rel + [...e.row.querySelectorAll('.tag.over')].map(x => ' [' + x.textContent + ']').join('')).join(' | '));
  ok(await page.evaluate(() => !document.getElementById('fcLong').hidden), 'the filters of Tags & captions offer “Over the token limit”');
  await page.evaluate(() => { if (!Datasetup.filt.has('long')) document.querySelector('#fChips [data-f="long"]').click(); }); await page.waitForFunction(() => Datasetup.state.entries.filter(e => !e.hide).length === 2);
  ok(await shownRows() === '02_same_shape.png [tags 239] | 03_bigger.jpg [caption 240]', 'it lists the images whose tags or caption are above the 225 of Settings, each with which text and its count', await shownRows());
  await set('tokMaxClip', 239); ok(await shownRows() === '03_bigger.jpg [caption 240]', 'the list follows the limit when it is changed', await shownRows());
  await set('tokMaxClip', 0); ok(await shownRows() === '', 'with a limit of 0 nothing is over'); await set('tokMaxClip', 225);
  await page.fill('#fText', 'bigger'); await page.waitForTimeout(200); ok(await shownRows() === '03_bigger.jpg [caption 240]', 'it works together with the name filter', await shownRows()); await page.fill('#fText', ''); await page.waitForTimeout(200);
  await page.locator('#list .row', { hasText: '02_same_shape' }).click(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel.startsWith('02') && !document.getElementById('tagText').readOnly && document.getElementById('tagText').value.length > 100);
  await page.click('#tagText'); await page.keyboard.press('Control+a'); await page.keyboard.type('red hat, blue coat'); await page.waitForTimeout(900);
  ok(await shownRows() === '03_bigger.jpg [caption 240]' && await page.evaluate(() => Datasetup.doc.entry.rel.startsWith('02')), 'an image trimmed to within the limit leaves the list a moment later, unsaved as it is, and stays open', await shownRows());
  await page.keyboard.press('Control+z'); await page.waitForTimeout(900);
  ok(await shownRows() === '02_same_shape.png [tags 239] | 03_bigger.jpg [caption 240]', 'and comes back when the edit is undone', await shownRows());
  await page.evaluate(() => Datasetup.setFilters([])); await page.waitForTimeout(200);
  ok(await page.evaluate(() => Datasetup.state.entries.every(e => !e.hide) && !document.querySelector('#list .tag.over')), 'another filter shows every image again, without the counts');
  await page.evaluate(() => Datasetup.gotoIndex(0)); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel.startsWith('01') && !document.getElementById('tagText').readOnly);
  const REF = [['1girl, solo, long hair, looking at viewer, blue eyes, very long hair, thighhighs, hair ornament', 24], ['A figure in a yellow coat stands in a meadow between two trees, with hills behind and the sun in a clear sky.', 25],
    ['mychar, red_dress, (masterpiece:1.2), best quality, absurdres, 8k, hatsune_miku_(vocaloid), :3, ^_^, >_<, o_o', 43], ['it\'s a dog\'s life; they\'ve said I\'m fine, we\'ll see. He\'d go, wouldn\'t he? \'quoted\' "double"', 32],
    ['Café au lait, naïve façade — über cool… 日本語のテキスト, 한국어, emoji 😀🎉, tab\tand\nnewline', 42], ['<|startoftext|> hello <|endoftext|>', 3], ['UPPER lower MiXeD', 3], ['supercalifragilisticexpialidocious antidisestablishmentarianism', 15], ['', 0], ['   ', 0]];
  r = []; for (const [t, n] of REF) { const got = await count(t); if (got !== n) r.push([t.slice(0, 30), got, n]); }
  ok(r.length === 0, 'CLIP counts equal the reference tokenizer’s for tags, sentences, signs, other scripts and long words', r);
  await type('tagText', REF[0][0]);
  ok(/· 8 tags · 24 tokens/.test(await info('tagInfo')), 'the Tags box shows the count beside the number of tags', await info('tagInfo'));
  await type('capText', REF[1][0]);
  ok(/· 23 words · 25 tokens/.test(await info('capInfo')), 'and the Caption box beside the number of words', await info('capInfo'));
  ok(await page.evaluate(() => !document.querySelector('#tagInfo .tok.over') && /CLIP tokens/.test(document.querySelector('#tagInfo .tok').title)), 'a count within the limit is not marked, and says which tokenizer it is');
  await set('tokMaxClip', 20);
  ok(/24 tokens \(over 20\)/.test(await info('tagInfo')) && await page.evaluate(() => !!document.querySelector('#tagInfo .tok.over') && !!document.querySelector('#capInfo .tok.over')), 'a count above the limit set is marked, with the limit', await info('tagInfo'));
  await set('tokMaxClip', 0); ok(await page.evaluate(() => !document.querySelector('#tagInfo .tok.over')), 'a limit of 0 never marks');
  await set('tokMaxClip', 225);
  // runs of 75: the count says how many, and the text shows where each new one begins
  ok(await page.evaluate(() => Datasetup.FACTORY.tokMaxClip) === 225 && await page.evaluate(() => document.querySelectorAll('.tback .trun').length) === 0, 'the limit starts at 225, three runs of 75; a text within one run has no marks');
  const LONG = Array.from({ length: 40 }, () => 'red hat').join(', ');        // 40 tags of 2 tokens and 39 commas: 119 tokens
  await type('tagText', LONG);
  r = await page.evaluate(() => { const back = document.querySelector('#tagBox .tback'), ta = document.getElementById('tagText'), marks = Datasetup.tokRuns(ta.value), i = back.querySelector('.trun');
    const r0 = document.createRange(); r0.selectNodeContents(back); const w0 = back.scrollHeight; i.remove(); const w1 = back.scrollHeight;
    return { n: Datasetup.tokCount(ta.value), marks, drawn: back.querySelectorAll('.trun').length + 1, same: back.textContent === ta.value, before: Datasetup.tokCount(ta.value.slice(0, marks[0])), next: ta.value.slice(marks[0], marks[0] + 4), layout: w0 === w1 }; });
  ok(r.n === 119 && r.marks.length === 1 && r.drawn === 1 && r.before === 75 && r.next === 'red ' && r.same && r.layout, 'past 75 tokens a mark is drawn where the second run begins, exactly 75 tokens in, without moving the text', r);
  ok(/· 40 tags · 119 tokens · 2 of 3 runs/.test(await info('tagInfo')), 'and the count says how many runs of the three it takes', await info('tagInfo'));
  await type('tagText', LONG + ', ' + LONG);
  ok(/239 tokens \(over 225\)/.test(await info('tagInfo')) && await page.evaluate(() => document.querySelectorAll('#tagBox .tback .trun').length) === 3, 'past the limit it says so, and every run’s start is still marked', await info('tagInfo'));
  await set('tokMaxClip', 0); ok(/239 tokens · 4 runs/.test(await info('tagInfo')), 'with no limit set it just counts the runs', await info('tagInfo')); await set('tokMaxClip', 225);
  await type('tagText', REF[0][0]);

  // ---------------- T5: fetched on request
  await type('tagText', LONG); await set('tokKind', 't5'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.querySelectorAll('.tback .trun').length) === 0, 'T5 has no runs, so no marks');
  ok(!/token/.test(await info('tagInfo')), 'with T5 chosen and its vocabulary not fetched, no count is shown', await info('tagInfo'));
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('tokKind'));
  r = await page.evaluate(() => ({ btn: document.getElementById('bTokGet').style.display !== 'none', note: document.getElementById('tokState').textContent, clip: document.getElementById('tokMaxClipRow').style.display, t5: document.getElementById('tokMaxT5Row').style.display }));
  ok(r.btn && /not on this computer yet/.test(r.note) && /Apache/.test(r.note) && r.clip === 'none' && r.t5 === '', 'Settings says what is missing and where it comes from, and offers to download it', r);
  await page.click('#bTokGet'); await page.waitForFunction(() => Datasetup.tokCount('a') !== null);
  r = await page.evaluate(() => ({ btn: document.getElementById('bTokGet').style.display, note: document.getElementById('tokState').style.display }));
  await page.keyboard.press('Escape');
  ok(r.btn === 'none' && r.note === 'none' && fs.existsSync('samdata/tokenizers/t5_spiece.model'), 'the download puts the file in the folder “tokenizers” and the offer goes away', r);
  // "▁long ▁hair , ▁long s ▁a" and so on: the best-scoring cut, and one token for a run of unknown characters
  r = [await count('long hair'), await count('long hair, long hairs'), await count('  long   hair  '), await count('long zzz hair'), await count('longlong'), await count('')];
  ok(r.join() === '2,6,2,4,2,0', 'T5 counts follow the best-scoring pieces; spaces are tidied first; unknown characters in a row count once', r);
  await type('tagText', 'long hair, red dress');
  ok(/· 2 tags · 5 tokens/.test(await info('tagInfo')) && await page.evaluate(() => /T5 tokens/.test(document.querySelector('#tagInfo .tok').title)), 'the boxes then show T5’s count', await info('tagInfo'));
  await set('tokMaxT5', 4); ok(/5 tokens \(over 4\)/.test(await info('tagInfo')), 'T5 has a limit of its own', await info('tagInfo')); await set('tokMaxT5', 512);
  await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp && Datasetup.tokCount('a') !== null);
  ok(await count('long hair') === 2, 'after a reload the choice and the downloaded vocabulary are still in use');

  // ---------------- off, and without the server
  await page.evaluate(() => { if (!Datasetup.filt.has('long')) document.querySelector('#fChips [data-f="long"]').click(); }); await page.waitForTimeout(400);
  ok(await page.evaluate(() => Datasetup.state.entries.filter(e => !e.hide).length) === 0 && await page.evaluate(() => Datasetup.filt.has('long') && document.getElementById('fcLong').classList.contains('on')), 'with T5 the same filter counts with T5 and its own limit: nothing here is over 512');
  await set('tokKind', 'off'); await type('tagText', 'long hair');
  ok(!/token/.test(await info('tagInfo')) && await count('long hair') === null, 'switched off, nothing is counted', await info('tagInfo'));
  ok(await page.evaluate(() => document.getElementById('fcLong').hidden && document.getElementById('fSumRow').hidden && Datasetup.state.entries.every(e => !e.hide)), 'and the filter is no longer offered; the list shows every image');
  await set('tokKind', 'clip'); await page.waitForTimeout(500);
  r = await page.evaluate(() => { const missing = []; document.getElementById('bSettings').click(); document.querySelectorAll('#popSettings button, #popSettings [data-k], #setQ').forEach(el => { const t = el.title || (el.closest('.c') || {}).title; if (!t) missing.push(el.id || el.dataset.k); }); return missing; });
  ok(r.length === 0, 'every control in Settings has a description, in every section', r); await page.keyboard.press('Escape');
  const p2 = await browser.newPage(); p2.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await p2.goto('file://' + path.resolve(__dirname, '..', 'datasetup.html'));
  r = await p2.evaluate(() => [Datasetup.tokCount('long hair'), document.getElementById('tokState').textContent]);
  ok(r[0] === null && /through Datasetup’s server/.test(r[1]), 'opened as a file, the page counts nothing and Settings says why', r);

  await p2.goto('file://' + path.resolve(__dirname, '..', 'datasetup.html') + '?ws=tags'); await p2.click('#bLowTags'); await p2.waitForTimeout(500);
  r = await p2.evaluate(() => [document.getElementById('toast').style.display, document.getElementById('toast').textContent, document.getElementById('bLowTags').classList.contains('on')]);
  ok(r[0] !== 'block' && r[2], 'with no folder open, Dataset tags shows no message about text files it could not read', r);
  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
