// SPDX-License-Identifier: MIT
// The optional features: the checklist that shows what is on this computer and sets up what is ticked, and the hints
// where a feature is used before its download. The server "downloads" from tests/taglists (DATASETUP_TEST_TAGLISTS).
const { chromium } = require('playwright');
const fs = require('fs'), zlib = require('zlib');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
fs.mkdirSync('taglists', { recursive: true });
fs.writeFileSync('taglists/danbooru.csv', '1girl,0,8483124,\nlong_hair,0,6263710,"longhair"\nlong_sleeves,0,2000000,\n');
fs.writeFileSync('taglists/e621.csv', 'anthro,0,4489564,\nlong_ears,0,700000,\n');
fs.writeFileSync('taglists/imp-danbooru.csv', 'id,reason,creator_id,antecedent_name,consequent_name,status,forum_topic_id,created_at,updated_at,approver_id,forum_post_id\n1,,1,cat_ears,animal_ears,active,,,,,\n');
fs.writeFileSync('taglists/imp-e621.csv.gz', zlib.gzipSync('id,antecedent_name,consequent_name,created_at,status\n4,tail,appendage,2020,active\n'));
(async () => {
  fs.writeFileSync('data2/01_jagged.txt', 'mychar, smile');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  // DATASETUP_TEST_FONT=<a font's name> draws everything in that font, as fit.js does: text is wider on some computers
  if (process.env.DATASETUP_TEST_FONT) await page.addInitScript((f) => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = `*{font-family:"${f}"!important}`; document.head.append(s); }), process.env.DATASETUP_TEST_FONT);
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  const load = async (q) => { await page.goto('http://127.0.0.1:8765/?ws=tags' + (q || '')); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await page.waitForTimeout(700); };
  const st = () => page.evaluate(() => { const o = {}; for (const r of document.querySelectorAll('#popOpt .oi:not(.manual)')) { const c = r.querySelector('input'); o[c.id.slice(3)] = [r.querySelector('.ochip').textContent, c.checked, c.style.visibility !== 'hidden']; } return { open: !document.getElementById('popOpt').hidden, rows: o, total: document.getElementById('optTotal').textContent, go: !document.getElementById('bOptGo').disabled, model: document.getElementById('optTagModel').value, models: document.getElementById('optTagModel').options.length }; });
  const idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none' && !document.getElementById('bOptGo').disabled || document.getElementById('optTotal').textContent === 'Nothing is selected.');
  let r;

  // ---------------- it does not open by itself in the checks, and does when asked to behave as at a first start
  await load(); r = await st();
  ok(!r.open, 'under the automated checks the list stays shut at the start', r.open);
  await load('&optional=1'); r = await st();
  ok(r.open, 'at a start with something missing, the list opens by itself', r.open);
  ok(r.rows.dan[0] === 'Not installed' && r.rows.dan[1] && r.rows.e6[1] && r.rows.imp[1] && !r.rows.ja[1] && !r.rows.t5[1] && !r.rows.tag[1] && !r.rows.sam[1] && /^3 selected · 12\.9 MB/.test(r.total) && r.go, 'nothing is there yet: the two tag lists and implied tags are ticked, the rest are not, and the total says how much', [r.rows, r.total]);
  await page.setViewportSize({ width: 1366, height: 768 }); await page.waitForTimeout(200);
  { const q = await page.evaluate(() => { const e = document.getElementById('popOpt'); return [e.scrollHeight, e.clientHeight, e.getBoundingClientRect().bottom, innerHeight]; });
    ok(q[0] <= q[1] && q[2] <= q[3], 'in a window of 1366 by 768 the whole list shows without scrolling', q); }
  await page.setViewportSize({ width: 1920, height: 1080 }); await page.waitForTimeout(200);
  ok(r.model === 'wd-eva02-large-tagger-v3' && r.models >= 10, 'the tagger’s row has a list of its models, with wd-eva02-large-tagger-v3 chosen', [r.model, r.models]);
  ok(await page.evaluate(() => [...document.querySelectorAll('#popOpt button, #popOpt select, #popOpt [data-k]')].every(e => e.title || (e.closest('label') && e.closest('label').title))), 'every control in it has a description');
  await page.check('#oc_tag'); r = await st(); const withTag = r.total;
  await page.selectOption('#optTagModel', 'wd-vit-tagger-v3'); r = await st();
  ok(/2\.3 GB/.test(withTag) && /1\.4 GB/.test(r.total), 'ticking the tagger adds its model and its environment to the total, and the total follows the model chosen', [withTag, r.total]);
  await page.uncheck('#oc_tag');

  await page.click('#bOptClose'); await page.waitForTimeout(200); ok(await page.evaluate(() => document.getElementById('popOpt').hidden && !!document.getElementById('bOptClose').title), 'the cross in the corner closes the list'); await page.evaluate(() => document.getElementById('bSettings').click()); await page.waitForTimeout(200); await page.evaluate(() => document.getElementById('bOptOpen').click()); await page.waitForTimeout(600);
  // ---------------- one question, then the ticked items one after another
  await page.click('#bOptGo'); await page.waitForFunction(() => !document.getElementById('dlg').hidden);
  r = await page.evaluate(() => document.getElementById('dlgText').textContent);
  ok(/these 3 items/.test(r) && /Danbooru tag list: public domain/.test(r) && /e621 tag list/.test(r) && /Implied tags/.test(r) && !/SAM/.test(r), 'the button asks once, naming each ticked item with its licence and nothing else', r.slice(0, 120));
  await page.click('#dlgBtns .primary'); await page.waitForFunction(() => /set up\.$/.test(document.getElementById('toast').textContent), null, { timeout: 20000 }); await page.waitForTimeout(300); r = await st();
  ok(r.open && r.rows.dan[0] === 'Installed' && !r.rows.dan[2] && r.rows.e6[0] === 'Installed' && r.rows.imp[0] === 'Installed' && r.rows.ja[0] === 'Not installed' && r.total === 'Nothing is selected.' && !r.go, 'afterwards those three say Installed and have no tick box; the others are as they were', [r.rows, r.total]);
  ok(fs.existsSync('samdata/tag_lists/danbooru.csv') && fs.existsSync('samdata/tag_lists/e621.csv') && fs.existsSync('samdata/tag_lists/imp-danbooru.csv'), 'the files are where their own panels keep them');
  await page.keyboard.press('Escape'); await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type(', long', { delay: 15 }); await page.waitForTimeout(350);
  r = await page.evaluate(() => document.getElementById('tc').hidden ? null : [...document.querySelectorAll('#tc .tcrow')].map(x => x.textContent));
  ok(r && r.some(x => x.startsWith('long hair')), 'and the tag list is in use at once: typing a tag suggests from it', r);
  await page.keyboard.press('Escape'); await page.keyboard.press('Control+z');

  // ---------------- the state is read again each time, and the box keeps it shut
  await load('&optional=1'); r = await st();
  ok(r.open && r.rows.dan[0] === 'Installed' && !r.rows.dan[1] && r.rows.ja[0] === 'Not installed', 'at the next start it opens again while something is missing, showing what is there now', r.rows);
  // one box ticks every item still to fetch, and clears them
  const all = () => page.evaluate(() => { const a = document.getElementById('optAll'), on = [...document.querySelectorAll('#popOpt .oi input[type=checkbox]')].filter(b => b.checked).map(b => b.id.slice(3));
    return { can: [...document.querySelectorAll('#popOpt .oi input[type=checkbox]')].filter(b => b.style.visibility !== 'hidden').map(b => b.id.slice(3)), checked: a.checked, some: a.indeterminate, label: [...document.querySelectorAll('#optAllRow span')].filter(x => !x.hidden).map(x => x.textContent).join('|'), on }; });
  r = await all(); ok(!r.checked && !r.some && r.label === 'Select all' && !r.on.length, 'the box for all of them starts clear and reads “Select all”', r);
  await page.click('#optAll'); r = await all();
  ok(r.checked && r.label === 'Deselect all' && r.on.length > 3 && r.on.join() === r.can.join() && !r.on.includes('dan'), 'ticking it ticks every item that is not installed, and it reads “Deselect all”', r);
  await page.click('#oc_sam'); r = await all(); ok(!r.checked && r.some && r.label === 'Select all' && r.on.length === r.can.length - 1, 'with one cleared by hand it shows a dash', r);
  await page.click('#optAll'); r = await all(); ok(r.checked && r.on.length === r.can.length, 'a click on the dash ticks them all again', r);
  await page.click('#optAll'); r = await all(); ok(!r.checked && !r.some && !r.on.length && r.label === 'Select all', 'and another clears every tick', r);
  await page.locator('#popOpt [data-k=optHide]').check(); await page.waitForTimeout(700); await load('&optional=1'); r = await st();
  ok(!r.open, 'with “Do not show this when Datasetup starts” ticked, it stays shut', r.open);
  await page.evaluate(() => document.getElementById('bSettings').click()); await page.waitForTimeout(200);
  await page.evaluate(() => { for (const n of document.querySelectorAll('#setNav button')) { n.click(); if (document.getElementById('bOptOpen').offsetParent) break; } document.getElementById('bOptOpen').click(); }); await page.waitForTimeout(600); r = await st();
  ok(r.open && /Settings → General → Optional features/.test(await page.evaluate(() => document.getElementById('popOpt').textContent)), 'Settings → General → Optional features opens it again, and the list itself says so', r.open);
  await page.locator('#popOpt [data-k=optHide]').uncheck(); await page.keyboard.press('Escape');

  // ---------------- hints
  fs.rmSync('samdata/tag_lists/danbooru.csv'); await load();
  const hint = (id) => page.evaluate((id) => { const h = document.getElementById(id); return h.hidden ? null : { text: h.querySelector('.t').textContent, buttons: [...h.querySelectorAll('button')].map(b => b.textContent), tips: [...h.querySelectorAll('button')].every(b => b.title) }; }, id);
  ok(await hint('hintTags') === null, 'no hint is shown before the feature is used');
  await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type(', lo', { delay: 15 }); await page.waitForTimeout(350); r = await hint('hintTags');
  ok(r && /this dataset’s own tags only/.test(r.text) && r.buttons.join('|') === 'Download the list|Not now|Do not show again' && r.tips, 'typing a tag with no tag list shows one line under the Tags box, with a button for the download', r);
  await page.locator('#hintTags button').nth(1).click(); ok(await hint('hintTags') === null, 'Not now puts it away');
  await page.keyboard.press('Control+z'); await load(); await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type(', lo', { delay: 15 }); await page.waitForTimeout(350);
  ok(await hint('hintTags') !== null, 'until Datasetup is started again');
  await page.locator('#hintTags button').first().click(); await page.waitForFunction(() => !document.getElementById('dlg').hidden);
  r = await page.evaluate(() => document.getElementById('dlgText').textContent); await page.click('#dlgBtns .primary'); await page.waitForFunction(() => /tag list is ready/.test(document.getElementById('toast').textContent), null, { timeout: 20000 }); await page.waitForTimeout(300);
  ok(/Download the Danbooru tag list/.test(r) && fs.existsSync('samdata/tag_lists/danbooru.csv') && await hint('hintTags') === null, 'its button leads straight to that download, after the list’s own question, and the hint goes when the list is there', r.slice(0, 60));
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.evaluate(() => Datasetup.setSetting('tokKind', 't5')); await page.waitForTimeout(700); r = await hint('hintTags');
  ok(r && /T5/.test(r.text) && /0\.8 MB/.test(r.buttons[0]), 'choosing T5 counts without its vocabulary shows a hint for that', r);
  await page.locator('#hintTags button').last().click(); await page.waitForTimeout(600); await load(); await page.waitForTimeout(500);
  ok(await hint('hintTags') === null && await page.evaluate(() => Datasetup.S.hintOff.t5 === true), 'Do not show again keeps it away for good');
  await page.evaluate(() => { document.getElementById('bHintsBack').click(); }); await page.waitForTimeout(600);
  ok(await hint('hintTags') !== null && await page.evaluate(() => !Datasetup.S.hintOff.t5), 'until Show hints again, under Settings → General');
  await page.evaluate(() => Datasetup.setSetting('tokKind', 'clip')); await page.waitForTimeout(300);
  await page.click('#bPmAuto'); await page.waitForTimeout(700); r = await hint('hintAuto');
  ok(r && /tagging model/.test(r.text) && r.buttons.join('|') === 'Set up|Choose a model|Not now|Do not show again', 'the Auto-tag tab, with no tagger, has a hint with a button to set one up', r);
  await page.locator('#hintAuto button').first().click(); await page.waitForFunction(() => !document.getElementById('dlg').hidden); await page.waitForTimeout(200);
  r = { q: await page.evaluate(() => document.getElementById('dlgText').textContent), s: await st() };
  ok(/this 1 item/.test(r.q) && /wd-eva02-large-tagger-v3/.test(r.q) && /Apache License 2\.0/.test(r.q) && r.s.open && r.s.rows.tag[1] && !r.s.rows.ja[1], 'it opens the list with the tagger alone ticked and asks at once, naming the model and its licence', r.q.slice(0, 80));
  await page.click('#dlgBtns button:not(.primary)'); await page.waitForTimeout(200);

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
