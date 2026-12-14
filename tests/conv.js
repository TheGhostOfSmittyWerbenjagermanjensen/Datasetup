// SPDX-License-Identifier: MIT
// Converting tag names between Danbooru's and e621's: fetching the lists (the server "downloads" from
// tests/taglists), the table of what would change, sure ones and guesses, one's own pairs, and undo.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/';
fs.mkdirSync('taglists', { recursive: true });
fs.writeFileSync('taglists/danbooru.csv', '1girl,0,900,"sole_female"\nthighhighs,0,800,"thigh_highs,stockings"\nlarge_breasts,0,700,\nlong_hair,0,600,"longhair"\nfurry,0,500,"anthro"\nsmile,0,400,\nhighres,5,300,"hi_res"\nold_name_d,0,5,\ncat_ears,0,200,"nekomimi"\n');
fs.writeFileSync('taglists/e621.csv', 'female,0,900,"girl"\nthigh_highs,0,800,"thighhighs"\nbig_breasts,0,700,"large_breasts,huge_boobs"\nlong_hair,0,600,\nanthro,0,500,\nsmile,0,400,\nhi_res,7,300,"highres"\nstockings,0,100,\nnekomimi,0,50,\n');
(async () => {
  fs.writeFileSync(D + '01_jagged.txt', '1girl, thighhighs, large breasts, long hair, smile'); fs.writeFileSync(D + '02_same_shape.txt', 'thighhighs, furry, cat ears, mystery tag');
  fs.writeFileSync(D + '03_bigger.txt', 'large_breasts, big breasts, highres'); fs.writeFileSync(D + '04_wide.txt', 'smile');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp && !document.getElementById('tagText').readOnly);
  const dlg = async (label) => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); if (label) { await page.locator('#dlgBtns button', { hasText: label }).first().click(); await page.waitForFunction(() => document.getElementById('dlg').hidden); } return t; };
  const settle = () => page.waitForTimeout(250);
  const rows = () => page.evaluate(() => [...document.querySelectorAll('#convRows tr')].map(tr => (tr.querySelector('input').checked ? '+' : '-') + tr.children[1].textContent + '>' + tr.children[2].textContent + ':' + tr.children[3].textContent).join('|'));
  const all = () => page.evaluate(() => Datasetup.state.entries.map(e => Datasetup.texts.get(e.rel).tags.text).join(' / '));
  let r;

  await page.click('#bPmBulk'); await page.click('#bScopeAll'); await settle();
  ok(await page.evaluate(() => !!document.getElementById('bBulkConvert').title), 'Bulk has “Convert tag names…”');
  await page.click('#bBulkConvert'); r = await dlg('Download'); await page.waitForFunction(() => !document.getElementById('popConvert').hidden);
  ok(/Danbooru’s and e621’s tag lists/.test(r) && /Neither is on this computer/.test(r) && /Nothing about your images is sent/.test(r), 'it needs the two tag lists and asks before fetching them', r.slice(0, 60));
  r = await rows();
  ok(r === '+large breasts>big breasts:2|+thighhighs>thigh highs:2|+1girl>female (your list):1|-cat ears>nekomimi (a guess):1|-furry>anthro (a guess):1|+highres>hi res:1', 'the table lists every tag that would change, most used first; sure ones ticked, guesses not', r);
  r = await page.evaluate(() => document.getElementById('convNote').textContent);
  ok(/^4 of 6 tags will be renamed in all images \(4\)/.test(r) && /Guesses are not ticked/.test(r) && /1 other tag is not known on the other site and stays as it is/.test(r), 'the line under it counts them and the tags that stay', r);
  await page.fill('#convFind', 'breast'); ok(await rows() === '+large breasts>big breasts:2', 'the box finds a tag in the table'); await page.fill('#convFind', '');
  await page.click('#bConvNone'); ok(await page.evaluate(() => document.getElementById('bConvGo').disabled) && !(await rows()).includes('+'), 'Select none');
  await page.click('#bConvAll'); await page.locator('#convRows tr', { hasText: 'cat ears' }).locator('input').uncheck();
  ok(await page.evaluate(() => document.getElementById('bConvGo').textContent) === 'Convert 5 tags', 'the button says how many');
  await page.click('#bConvGo'); await settle();
  r = await all();
  ok(r === 'female, thigh highs, big breasts, long hair, smile / thigh highs, anthro, cat ears, mystery tag / big breasts, hi res / smile', 'the ticked tags are renamed everywhere; one that becomes a tag already there is not written twice; the rest stay', r);
  ok(fs.readFileSync(D + '01_jagged.txt', 'utf8').startsWith('1girl') && await page.evaluate(() => document.getElementById('popConvert').hidden), 'nothing is written to the files');
  await page.click('#bUndo'); await settle(); ok((await all()).startsWith('1girl, thighhighs, large breasts'), 'Undo takes it all back');

  // ---------------- the other way, one's own pairs, the scope
  await page.click('#bBulkConvert'); await page.waitForFunction(() => !document.getElementById('popConvert').hidden); await page.selectOption('#convDir', 'e2d'); r = await rows();
  ok(r === '-big breasts>large breasts (a guess):1', 'the other way round, what has an e621 name gets Danbooru’s, as a guess where only e621 says so; a pair written with “>” is not turned round', r);
  await page.click('#bConvCancel');
  await page.evaluate(() => Datasetup.setSetting('convMine', '1girl > female, solo\nsmile = grin\n# a note\nmystery tag > known thing')); await page.click('#bScopeSelected'); await settle();
  await page.click('#bBulkConvert'); await page.waitForFunction(() => !document.getElementById('popConvert').hidden); await page.selectOption('#convDir', 'd2e'); r = await rows();
  ok(r === '+1girl>female, solo (your list):1|+large breasts>big breasts:1|+smile>grin (your list):1|+thighhighs>thigh highs:1', 'pairs of one’s own come first and may give several tags; only the images Bulk applies to are counted', r);
  await page.click('#bConvGo'); await settle();
  ok(await page.inputValue('#tagText') === 'female, solo, thigh highs, big breasts, long hair, grin' || (await all()).startsWith('female, solo, thigh highs, big breasts, long hair, grin'), 'and are applied', (await all()).slice(0, 60));
  await page.click('#bUndo'); await settle();
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('convMine')); await settle();
  ok(await page.evaluate(() => { const el = document.querySelector('[data-k="convMine"]'); return el.offsetParent !== null && /smile = grin/.test(el.value) && !!el.title; }), 'the pairs are a setting under Tag help, with a description');

  await browser.close(); fs.rmSync('taglists', { recursive: true, force: true });
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
