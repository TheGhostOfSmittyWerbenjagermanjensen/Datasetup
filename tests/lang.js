// SPDX-License-Identifier: MIT
// The interface in other languages: the list of texts to translate is in step with the page, every language file
// covers it and keeps the markup, and the page changes language, back and forth, without disturbing what the
// program itself has written.   node lang.js --write   rewrites src/lang/keys.json from the page as it is.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { collect } = require('./lang_msgs.js');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const L = path.join(__dirname, '..', 'src', 'lang'), CODES = ['es', 'ja', 'zh'];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'en-US' }), page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => window.Datasetup && Datasetup.doc && Datasetup.doc.bmp);
  const keys = await page.evaluate(() => Datasetup.langKeys()); const code = collect(path.join(__dirname, '..', 'src', 'js')); keys.msgs = code.msgs.filter(s => !keys.text.includes(s));
  if (process.argv.includes('--write')) { fs.writeFileSync(path.join(L, 'keys.json'), JSON.stringify(keys, null, 1) + '\n'); console.log('Wrote src/lang/keys.json:', keys.text.length, 'texts,', Object.keys(keys.tips).length, 'descriptions,', keys.msgs.length, 'texts made in code.'); await browser.close(); process.exit(0); }
  const kept = JSON.parse(fs.readFileSync(path.join(L, 'keys.json'), 'utf8'));
  const gone = kept.text.filter(s => !keys.text.includes(s)), fresh = keys.text.filter(s => !kept.text.includes(s)), tipsOff = Object.keys(keys.tips).filter(k => kept.tips[k] !== keys.tips[k]).concat(Object.keys(kept.tips).filter(k => !(k in keys.tips)));
  const msgsOff = keys.msgs.filter(s => !(kept.msgs || []).includes(s)).concat((kept.msgs || []).filter(s => !keys.msgs.includes(s)));
  ok(!code.bad.length, 'every text made in code is given to lt, ltf, ltn or ltx as a plain literal, so that it can be collected', code.bad.slice(0, 5));
  ok(!msgsOff.length, 'and src/lang/keys.json lists those too', msgsOff.slice(0, 5));
  ok(!gone.length && !fresh.length && !tipsOff.length, 'src/lang/keys.json lists the page’s texts as they are now (else: node lang.js --write, then translate what is new)', { gone: gone.slice(0, 5), fresh: fresh.slice(0, 5), tips: tipsOff.slice(0, 8) });

  // ---------------- every language file
  const marks = (s) => (s.match(/<\/?[a-z]+>|&(?:lt|gt);|\{[a-z]+\}/g) || []).sort().join(' '), codes = (s) => (s.match(/<code>.*?<\/code>/g) || []).join(' ');
  for (const code of CODES) {
    const j = JSON.parse(fs.readFileSync(path.join(L, code + '.json'), 'utf8'));
    const noText = keys.text.filter(s => !j.text[s]), noTip = Object.keys(keys.tips).filter(k => !j.tips[k]), extra = Object.keys(j.text).filter(s => !keys.text.includes(s)).concat(Object.keys(j.tips).filter(k => !(k in keys.tips)));
    ok(j.code === code && !noText.length && !noTip.length, `${code}: every text and every description has a translation`, { text: noText.slice(0, 5), tips: noTip.slice(0, 8), n: noText.length + noTip.length });
    ok(!extra.length, `${code}: and nothing is left over from texts that are gone`, extra.slice(0, 5));
    const broken = keys.text.filter(s => j.text[s] && (marks(s) !== marks(j.text[s]) || codes(s) !== codes(j.text[s]))).concat(Object.keys(keys.tips).filter(k => j.tips[k] && marks(keys.tips[k]) !== marks(j.tips[k])));
    ok(!broken.length, `${code}: the markup, the code and the placeholders in a text are kept as they are`, broken.slice(0, 4));
    const M = j.msgs || {}, noMsg = keys.msgs.filter(s => !M[s] && !j.text[s]), lost = keys.msgs.filter(s => M[s] && (marks(s) !== marks(M[s]) || (s.match(/\{\w+\}/g) || []).sort().join() !== (M[s].match(/\{\w+\}/g) || []).sort().join())), over = Object.keys(M).filter(s => !keys.msgs.includes(s));
    ok(!noMsg.length, `${code}: every text made in code has a translation`, { n: noMsg.length, first: noMsg.slice(0, 4) });
    ok(!lost.length && !over.length, `${code}: with its places to fill and its markup kept, and nothing left over`, lost.slice(0, 3).concat(over.slice(0, 3)));
  }

  // ---------------- the page changes language
  const snap = () => page.evaluate(() => ({ save: document.querySelector('#bSave .lbl').textContent, tip: document.getElementById('bSave').title, hint: document.getElementById('fText').placeholder, head: [...document.querySelectorAll('#setBody h3')].map(h => h.textContent).join('|'),
    opt: document.querySelector('[data-k="filtMatch"]').options[0].textContent, lang: document.documentElement.lang, code: Datasetup.I18N.code, sam: document.getElementById('samState').textContent, all: Datasetup.I18N.nodes.map(n => n.attr ? n.el.getAttribute(n.attr) : n.html ? n.el.innerHTML : n.node.nodeValue).join('\u0001') }));
  const to = async (code) => { await page.evaluate((c) => Datasetup.setSetting('lang', c), code); await page.waitForFunction((c) => Datasetup.I18N.code === c, code === 'auto' ? 'en' : code); await page.waitForTimeout(150); return snap(); };
  const en = await snap(), enInfo = await page.evaluate(() => document.getElementById('tagInfo').textContent);
  ok(en.code === 'en' && en.save === 'Save' && en.lang === 'en', 'a browser set to English gets the page in English');
  await page.evaluate(() => { document.getElementById('samState').textContent = 'Something the program wrote'; });
  const seen = {};
  for (const code of CODES) {
    const s = seen[code] = await to(code), j = JSON.parse(fs.readFileSync(path.join(L, code + '.json'), 'utf8'));
    ok(s.save === j.text.Save && s.save !== 'Save' && s.hint === j.text['Filter by name'] && s.opt === j.text['Whole tags'] && s.head !== en.head && s.lang.startsWith(code), `${code}: labels, hints, choices and headings are in the language`, [s.save, s.hint, s.opt]);
    ok(s.tip.startsWith(j.tips.bSave) && /\(Ctrl\+S\)$/.test(s.tip) && s.tip !== en.tip, `${code}: so are the descriptions, which keep their key`, s.tip.slice(-24));
    ok(s.sam === 'Something the program wrote', `${code}: what the program has written itself is left alone`);
    const dyn = await page.evaluate(() => ({ info: document.getElementById('tagInfo').textContent, errors: Datasetup.I18N.errors || [], count: document.getElementById('sCount') ? document.getElementById('sCount').textContent : '' }));
    ok(dyn.info !== enInfo && dyn.info.includes((j.msgs || {})['no file yet'] || '\u0000') && !dyn.errors.length, `${code}: what the program writes as it goes is in the language too, and redrawing it raised no error`, [dyn.info, dyn.errors]);
    const r = await page.evaluate(() => { const h = document.querySelector('header'); return { rows: h.offsetHeight < 50 ? 1 : 2, wide: document.documentElement.scrollWidth > innerWidth }; });
    ok(r.rows === 1 && !r.wide, `${code}: the top bar is still one row at 1920 wide`, r);
    await page.click('#bSettings'); const out = [];
    for (const sec of ['general', 'display', 'files', 'masks', 'text', 'help', 'ai']) { await page.evaluate(s => Datasetup.secShow(s), sec); const o = await page.evaluate(() => { const p = document.getElementById('popSettings'), pr = p.getBoundingClientRect(), bad = []; for (const el of p.querySelectorAll('span, button, input, select, label, div, h3')) { if (!el.offsetParent) continue; const b = el.getBoundingClientRect(); if (b.right > pr.right - 1) bad.push(el.id || el.textContent.slice(0, 24)); } return bad; }); out.push(...o); }
    await page.keyboard.press('Escape'); ok(!out.length, `${code}: nothing in Settings runs past its edge`, out.slice(0, 5));
  }
  ok(seen.es.save !== seen.ja.save && seen.ja.hint !== seen.zh.hint && seen.ja.head !== seen.zh.head, 'going straight from one language to another works');
  const back = await to('en');
  ok(back.all === en.all.replace('Not checked', back.sam) || (back.save === en.save && back.head === en.head && back.hint === en.hint && back.tip === en.tip), 'back in English, the texts are as they were', [back.save, back.hint]);
  ok(back.save === 'Save' && back.tip === en.tip && back.opt === en.opt, 'and so are the descriptions and choices');
  await page.click('#bPmBulk'); await page.click('#bScopeAll'); await page.click('#bInTags'); await page.fill('#bulkAdd', 'trigger'); await page.click('#bBulkAdd'); await page.waitForTimeout(400);
  if (!(await page.evaluate(() => document.getElementById('dlg').hidden))) await page.locator('#dlgBtns button').first().click(); await page.waitForTimeout(300);
  const said = await page.evaluate(() => document.getElementById('toast').textContent); await to('ja'); await page.click('#bUndo'); await page.waitForTimeout(300);
  const undone = await page.evaluate(() => document.getElementById('toast').textContent);
  ok(/Add “trigger”/.test(said) && /「trigger」/.test(undone) && !/Add|“/.test(undone), 'a step taken in one language is named in the language chosen since when it is undone, with that language’s quotation marks', [said, undone]);
  await to('en'); await page.click('#bPmImage');
  await to('es'); await page.waitForTimeout(700); await page.reload(); await page.waitForFunction(() => window.Datasetup && Datasetup.doc && Datasetup.doc.bmp && Datasetup.I18N.code === 'es');
  ok((await snap()).save === seen.es.save, 'the language chosen is the one the page opens in the next time');
  await to('auto'); ok((await snap()).save === 'Save', 'Automatic follows the browser');
  await page.waitForTimeout(700);
  const ctx2 = await browser.newContext({ viewport: { width: 1366, height: 768 }, locale: 'ja-JP' }), p2 = await ctx2.newPage();
  await p2.goto('http://127.0.0.1:8765/'); await p2.waitForFunction(() => window.Datasetup && Datasetup.doc && Datasetup.doc.bmp && Datasetup.I18N.code === 'ja');
  await p2.evaluate(() => Datasetup.setSetting('lowTab', 'tags')); await p2.waitForTimeout(300);
  const j2 = await p2.evaluate(() => [document.querySelector('[data-k="lang"]').value, document.documentElement.lang, document.documentElement.scrollWidth, innerWidth]);
  ok(j2[0] === 'auto' && j2[1] === 'ja' && j2[2] <= j2[3], 'a browser set to Japanese gets Japanese without being asked, and the page still fits 1366 wide', j2);
  ok(await page.evaluate(() => { const el = document.querySelector('[data-k="lang"]'); return [...el.options].map(o => o.textContent).join('|') === 'Automatic (the browser’s language)|English|Español|日本語|简体中文' && !!el.closest('.c').title; }), 'the choice of language names each in its own words, and has a description');

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
