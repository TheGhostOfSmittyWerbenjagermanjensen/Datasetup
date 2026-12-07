// SPDX-License-Identifier: MIT
// Auto-tagging: setting the tagger up, running it, the thresholds and options, the comparison with the tag file,
// and writing its tags to one image or many.
// The server runs with --test-sam: no onnxruntime is needed, the worker answers with fixed tags, and the "own
// set-up" only goes through the motions. Its files live in tests/samdata (MASK_STUDIO_DATA).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/', read = (n) => fs.existsSync(D + n) ? fs.readFileSync(D + n, 'utf8') : null;
const DATA = path.join(__dirname, 'samdata');
const mk = (...p) => { const d = path.join(DATA, ...p); fs.mkdirSync(d, { recursive: true }); return d; };
const py = require('child_process').execSync('python3 -c "import sys; print(sys.executable)"').toString().trim();
const prog = mk('Prog'); mk('Prog', 'venv', 'bin'); fs.symlinkSync(py, path.join(prog, 'venv', 'bin', 'python'));
const model = mk('wd-test'); fs.writeFileSync(path.join(model, 'model.onnx'), ''); fs.writeFileSync(path.join(model, 'selected_tags.csv'), '');
const noCsv = mk('no-csv'); fs.writeFileSync(path.join(noCsv, 'thing.onnx'), '');
const loose = mk('loose'); fs.writeFileSync(path.join(loose, 'my-tagger.onnx'), ''); fs.writeFileSync(path.join(loose, 'my-tagger.csv'), '');
(async () => {
  fs.writeFileSync(D + '01_jagged.txt', 'mychar, red dress, long hair, hat');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1800, height: 1000 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  let calls = 0; page.on('request', q => { if (q.url().includes('/api/tag?')) calls++; });
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp);
  const settle = () => page.waitForTimeout(180);
  const idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const chips = (id) => page.evaluate(i => [...document.querySelectorAll('#' + i + ' .chip')].map(c => c.textContent), id);
  const chip = (id, label) => page.locator('#' + id + ' .chip').filter({ hasText: label }).first();
  const act = (id, label) => page.locator('#' + id + ' button').filter({ hasText: label }).first();
  const text = (id) => page.evaluate(i => document.getElementById(i).textContent, id);
  const tagsOf = (n) => page.evaluate(n => { const e = MaskStudio.state.entries.find(e => e.rel.startsWith(n)), t = MaskStudio.texts.get(e.rel); return t ? t.tags.text : null; }, n);
  const yes = async () => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); await page.click('#dlgBtns .primary'); await settle(); return t; };
  const set = (k, v) => page.evaluate(([k, v]) => { const el = document.querySelector(`#pmAuto input[type=number][data-k="${k}"], #pmAuto input[type=checkbox][data-k="${k}"], #pmAuto input[type=text][data-k="${k}"]`); if (el.type === 'checkbox') { if (el.checked !== v) el.click(); } else { el.value = v; el.dispatchEvent(new Event(el.type === 'text' ? 'change' : 'input', { bubbles: true })); } }, [k, v]).then(settle);
  const panel = () => page.evaluate(() => ({ open: !document.getElementById('popTag').hidden, state: document.getElementById('tgState').textContent, ok: !!document.querySelector('#tgState .dot.ok'),
    problems: document.getElementById('tgProblems').textContent, own: document.getElementById('bTgOwn').textContent, remove: document.getElementById('bTgRemove').style.display !== 'none' }));
  const use = async (folder, m) => { await page.fill('#tgFolder', folder); await page.fill('#tgModel', m || ''); await page.click('#bTgUse'); await idle(); await page.waitForTimeout(200); return panel(); };
  const done = () => page.waitForFunction(() => !document.getElementById('bAtRun').hidden && document.getElementById('busy').style.display === 'none');
  let r, p;

  // ---------------- nothing set up yet
  ok(await page.evaluate(() => window.MS_SERVER.tagger) === false, 'a fresh server says the tagger is not set up');
  r = await page.evaluate(async () => { const q = await fetch('/api/tag?floor=0.05', { method: 'POST', headers: { 'X-MS-Token': MS_SERVER.token }, body: 'x' }); return [q.status, await q.text()]; });
  ok(r[0] === 503 && /not set up/.test(r[1]), 'asking for tags then is refused with the reason', r);
  calls = 0;
  r = await page.evaluate(async () => (await fetch('/api/tagger')).status); ok(r === 403, 'the tagger’s settings are not given to a page without the token', r);
  await page.evaluate(() => MaskStudio.setWorkspace('tags')); await settle();
  await page.click('#bPmAuto'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => MaskStudio.panelMode === 'auto' && !document.getElementById('pmAuto').hidden && document.getElementById('pmImage').hidden), 'Auto-tag is a fourth face of the right panel');
  ok(/not set up/.test(await text('atState')), 'which says the tagger is not set up', await text('atState'));
  ok(/Run the tagger to see/.test(await text('suggChips')), 'and that there is nothing to show before it has run');
  await page.click('#bAtRun'); await page.waitForTimeout(500); p = await panel();
  ok(p.open && calls === 0, 'pressing Run before that opens the set-up panel instead', p.state);
  const words = await text('popTag');
  ok(/onnxruntime/.test(words) && /Apache License 2\.0/.test(words) && /MIT License/.test(words) && /NVIDIA's own licence/.test(words) && /1\.26 GB/.test(words), 'the panel names what would be fetched and under which licences');
  r = await page.evaluate(() => { const p = document.getElementById('popTag'), pr = p.getBoundingClientRect(), out = []; for (const el of p.querySelectorAll('button, input, div, h3')) { if (!el.offsetParent) continue; const b = el.getBoundingClientRect(); if (b.right > pr.right + 1 || el.scrollWidth > el.clientWidth + 1) out.push(el.id || el.textContent.slice(0, 30)); } return out; });
  ok(r.length === 0, 'nothing in the panel overflows it', r);

  // ---------------- naming a Python and a model
  p = await use(path.join(DATA, 'nowhere'), model); ok(!p.ok && /does not exist/.test(p.problems), 'a folder that does not exist is reported', p.problems);
  p = await use(path.join(DATA, 'loose'), model); ok(!p.ok && /No Python was found/.test(p.problems), 'a folder without a Python is reported', p.problems);
  p = await use(prog, noCsv); ok(!p.ok && /list of tags was not found/.test(p.problems), 'a model without its list of tags is reported', p.problems);
  p = await use(prog, path.join(DATA, 'Prog')); ok(!p.ok && /No model file was found/.test(p.problems), 'a folder without a model is reported', p.problems);
  p = await use(prog, ''); ok(!p.ok && /No tagging model has been chosen/.test(p.problems), 'a Python alone is not enough', p.problems);
  p = await use(prog, path.join(loose, 'my-tagger.onnx')); ok(p.ok && /Ready/.test(p.state) && /my-tagger\.onnx/.test(p.state), 'an .onnx file with a list of tags named like it is accepted', p.state);
  p = await use(prog, model); ok(p.ok && /Ready/.test(p.state), 'and so is a folder holding model.onnx and selected_tags.csv', p.state);
  ok(JSON.parse(fs.readFileSync(path.join(DATA, 'local_tagger.json'), 'utf8')).model === model, 'the choice is kept beside the server');
  ok(await page.evaluate(() => window.MS_SERVER.tagger) === true && /wd-test/.test(await text('atState')), 'the Auto-tag face now names the model', await text('atState'));

  // ---------------- Mask Studio's own set-up
  await page.click('#bTgOwn'); r = await yes();
  ok(/onnxruntime/.test(r) && /MIT License/.test(r) && !/Apache/.test(r), 'with a model already named, only the Python environment is offered', r.slice(0, 160));
  await page.waitForFunction(() => /finished|Done/.test(document.getElementById('tgJob').textContent), null, { timeout: 15000 }); await page.waitForTimeout(400); p = await panel();
  ok(p.ok && /Mask Studio’s own/.test(p.state) && fs.existsSync(path.join(DATA, 'tag_env', 'ready.txt')) && !fs.existsSync(path.join(DATA, 'models', 'wd-eva02-large-tagger-v3')), 'it makes the environment, keeps the named model and downloads none', p.state);
  p = await use('', ''); ok(!p.ok && /No tagging model/.test(p.problems) && p.own === 'Download the model', 'without a model the own set-up offers to download one', [p.problems, p.own]);
  await page.click('#bTgOwn'); r = await yes(); ok(/Apache License 2\.0/.test(r) && /Danbooru/.test(r) && /1\.26 GB/.test(r), 'and says whose model it is and under which licence before fetching it', r.slice(0, 200));
  await page.waitForFunction(() => /Done/.test(document.getElementById('tgJob').textContent), null, { timeout: 15000 }); await page.waitForTimeout(400); p = await panel();
  ok(p.ok && fs.existsSync(path.join(DATA, 'models', 'wd-eva02-large-tagger-v3', 'model.onnx')) && p.remove, 'after which the tagger runs entirely from Mask Studio’s own set-up', p.state);
  await page.keyboard.press('Escape'); await settle(); ok(!(await panel()).open, 'Esc closes the panel');

  // ---------------- one image
  await page.click('#bAtRun'); await done(); await settle();
  ok(calls === 1, 'Run sends the image on screen to the tagger once', calls);
  r = await chips('suggChips');
  ok(JSON.stringify(r) === JSON.stringify(['test character (mask studio)92%', '1girl99%', 'solo95%', 'wide image80%', '^_^55%', 'outdoors40%']), 'the tags it is sure enough of and the file lacks are listed, characters first, with how sure it is', r);
  ok(/5|6 new · 1 already in the file/.test(await text('suggInfo')), 'with a count of those the file already has', await text('suggInfo'));
  r = await chips('onlyChips'); ok(JSON.stringify(r) === JSON.stringify(['mychar–', 'red dress–', 'hat–']), 'tags of the file that the tagger does not suggest are listed apart', r);
  ok(await tagsOf('01_') === 'mychar, red dress, long hair, hat' && read('01_jagged.txt') === 'mychar, red dress, long hair, hat', 'running changes neither the text nor the file');
  ok(/stand-in|wd-eva02/.test(await text('atState')), 'the state line says what the tagger runs on', await text('atState'));

  // thresholds and options re-sort without running again
  await set('atGen', 0.25); r = await chips('suggChips'); ok(r.includes('smile30%') && calls === 1, 'a lower General threshold brings in less certain tags without running again', r);
  await set('atGen', 0.9); r = await chips('suggChips'); ok(!r.some(c => /wide image|outdoors/.test(c)) && r.includes('solo95%'), 'a higher one leaves only the surest', r);
  r = await chips('onlyChips'); ok(r.some(c => c === 'long hair62%'), 'a tag of the file that fell under the threshold shows how sure the tagger is of it', r);
  await set('atGen', 0.35);
  await set('atChar', 0.5); r = await chips('suggChips'); ok(r[0].startsWith('test character') && r[1] === 'other character50%', 'the Character threshold is separate', r);
  await set('atChars', false); r = await chips('suggChips'); ok(!r.some(c => /character/.test(c)), 'characters can be left out altogether', r);
  await set('atChars', true); await set('atChar', 0.85);
  await set('atRating', true); r = await chips('suggChips'); ok(r[r.length - 1] === 'rating:general91%', 'the rating can be included, and comes last', r);
  await set('atRating', false);
  await set('atSpaces', false); r = await chips('suggChips'); ok(r.includes('wide_image80%') && !r.some(c => /long.hair/.test(c)), 'underscores can be kept, and still match a tag written with spaces in the file', r);
  await set('atEscape', true); r = await chips('suggChips'); ok(r[0] === 'test_character_\\(mask_studio\\)92%', 'brackets can be written with backslashes', r[0]);
  await set('atSpaces', true); await set('atEscape', false);
  await set('atSkip', 'wide_image, 1girl'); r = await chips('suggChips'); ok(!r.some(c => /wide image|1girl/.test(c)) && r.includes('solo95%'), 'tags in Leave out are never suggested, underscores or spaces alike', r);
  await set('atSkip', '');

  // acting on chosen chips
  await chip('suggChips', 'solo').click(); await settle(); const size = await chip('suggChips', 'solo').boundingBox();
  ok(await tagsOf('01_') === 'mychar, red dress, long hair, hat' && /solo/.test(await text('suggAct')), 'a click on a chip only chooses it');
  await chip('suggChips', '1girl').click({ modifiers: ['Control'] }); await settle(); r = await chip('suggChips', 'solo').boundingBox();
  ok(r.width === size.width && r.height === size.height && /2 tags/.test(await text('suggAct')), 'Ctrl-click chooses several, and a chip never changes size');
  await act('suggAct', 'Add to this image').click(); await settle();
  ok(await tagsOf('01_') === 'mychar, red dress, long hair, hat, 1girl, solo', 'Add to this image puts them at the end of the tags', await tagsOf('01_'));
  r = await chips('suggChips'); ok(!r.some(c => /solo|1girl/.test(c)) && /3 already/.test(await text('suggInfo')), 'and they leave the list of new ones', r);
  await chip('onlyChips', 'hat').click(); await settle(); await act('onlyAct', 'Remove from this image').click(); await settle();
  ok(await tagsOf('01_') === 'mychar, red dress, long hair, 1girl, solo', 'a tag the tagger does not suggest can be removed from here', await tagsOf('01_'));
  await page.keyboard.press('Control+z'); await settle(); await page.keyboard.press('Control+z'); await settle();
  ok(await tagsOf('01_') === 'mychar, red dress, long hair, hat', 'Undo takes each of those back', await tagsOf('01_'));
  await chip('suggChips', 'outdoors').click(); await settle(); await act('suggAct', 'Never suggest').click(); await settle();
  ok(await page.evaluate(() => MaskStudio.S.atSkip) === 'outdoors' && !(await chips('suggChips')).some(c => /outdoors/.test(c)), 'Never suggest puts a tag in Leave out', await page.evaluate(() => MaskStudio.S.atSkip));
  await set('atSkip', '');

  // whole-image apply
  await page.click('#bAtAdd'); await settle();
  ok(await tagsOf('01_') === 'mychar, red dress, long hair, hat, test character (mask studio), 1girl, solo, wide image, ^_^, outdoors', 'Add new tags adds every suggestion the image lacks, in the tagger’s order', await tagsOf('01_'));
  ok(/already has every tag/.test(await text('suggChips')), 'after which nothing new is left to suggest');
  await page.click('#bAtReplace'); await settle();
  ok(await tagsOf('01_') === 'test character (mask studio), 1girl, solo, wide image, long hair, ^_^, outdoors', 'Replace tags leaves exactly the tagger’s tags', await tagsOf('01_'));
  await page.keyboard.press('Control+z'); await settle(); await page.keyboard.press('Control+z'); await settle();
  ok(await tagsOf('01_') === 'mychar, red dress, long hair, hat' && read('01_jagged.txt') === 'mychar, red dress, long hair, hat', 'both are undone as single steps, and nothing was written');

  // ---------------- many images
  const N = await page.evaluate(() => MaskStudio.state.entries.length);
  await page.click('#bAtAll'); await settle();
  ok(await text('bAtRun') === `Run the tagger (${N - 1})` && new RegExp(`1 of ${N} have results`).test(await text('atProg')), 'with All chosen, Run counts the images that have no results yet', [await text('bAtRun'), await text('atProg')]);
  await page.route('**/api/tag?*', async (route) => { await new Promise(f => setTimeout(f, 120)); route.continue(); });
  await page.click('#bAtRun'); await page.waitForFunction(() => !document.getElementById('bAtStop').hidden && document.querySelector('#atProg progress'));
  ok(await page.evaluate(() => document.getElementById('bAtRun').hidden && document.getElementById('bAtAdd').disabled), 'while it runs there is a progress bar and a Stop button, and Apply waits');
  await page.waitForFunction(() => /^[1-9]\d* of /.test(document.getElementById('atProg').textContent)); await page.click('#bAtStop'); await done(); await settle();
  r = await page.evaluate(() => MaskStudio.sugg.size); ok(r > 1 && r < N && /Stopped/.test(await text('toast')), 'Stop ends the run after the image in hand and keeps the results so far', [r, N]);
  await page.unroute('**/api/tag?*');
  const before = calls; await page.click('#bAtRun'); await done(); await settle();
  ok(await page.evaluate(() => MaskStudio.sugg.size) === N && calls - before === N - r, 'running again only looks at the images still without results', [calls - before, N - r]);
  ok(await text('bAtRun') === `Run it again (${N})` && await text('bAtAdd') === `Add new tags (${N} images)`, 'then the buttons speak for all of them', [await text('bAtRun'), await text('bAtAdd')]);
  await page.click('#bAtAdd'); r = await yes();
  ok(new RegExp(`change ${N} images`).test(r), 'adding to many asks first, with the number of images', r);
  const tall = await page.evaluate(() => MaskStudio.state.entries.find(e => e.rel.startsWith('02_')).rel);
  ok((await tagsOf(tall)) === 'test character (mask studio), 1girl, solo, wide image, long hair, ^_^, outdoors', 'an image with no tag file gets all of the tagger’s tags', await tagsOf(tall));
  ok(await tagsOf('01_') === 'mychar, red dress, long hair, hat, test character (mask studio), 1girl, solo, wide image, ^_^, outdoors', 'and an image with tags keeps them, with the new ones after');
  ok(await page.evaluate(() => document.querySelectorAll('#list .row .dirty, #list .row.dirty').length) >= 0 && read(tall.replace(/\.\w+$/, '.txt')) === null, 'nothing is written until Save');
  await page.keyboard.press('Control+z'); await settle();
  ok(await tagsOf('01_') === 'mychar, red dress, long hair, hat' && (await tagsOf(tall)) === '', 'one Undo takes the whole action back', await tagsOf(tall));
  await page.click('#bAtAdd'); await yes(); await page.keyboard.press('Control+Shift+s'); await page.waitForTimeout(700);
  ok(read(tall.replace(/\.\w+$/, '.txt')) === 'test character (mask studio), 1girl, solo, wide image, long hair, ^_^, outdoors', 'Save all writes the tag files', read(tall.replace(/\.\w+$/, '.txt')));

  // a picture the tagger's Python cannot read is sent again as the browser shows it
  let seen = []; await page.route('**/api/tag?*', async (route) => { const b = route.request().postDataBuffer(); seen.push(b.slice(1, 4).toString()); if (seen.length === 1) return route.fulfill({ status: 415, body: 'That picture could not be read.' }); route.continue(); });
  await page.click('#bAtImage'); await settle(); await page.click('#bAtRun'); await done(); await settle(); await page.unroute('**/api/tag?*');
  ok(seen.length === 2 && seen[1] === 'PNG' && !/could not/.test(await text('toast')), 'a picture the tagger cannot read is sent again as a plain PNG', seen);

  // ---------------- descriptions, and the end of the own set-up
  r = await page.evaluate(() => ['bPmAuto', 'bAtRun', 'bAtAdd', 'bAtReplace', 'bAtSetup', 'bAtAll'].filter(id => !document.getElementById(id).title).concat([...document.querySelectorAll('#pmAuto [data-k]')].filter(el => !(el.title || (el.closest('label') || el.closest('.brow')).title)).map(el => el.dataset.k)));
  ok(r.length === 0, 'every control of the face has a description', r);
  r = await page.evaluate(() => { const p = document.getElementById('tpanel'), pr = p.getBoundingClientRect(); return [...document.querySelectorAll('#pmAuto button, #pmAuto input, #pmAuto label')].filter(el => el.offsetParent && el.getBoundingClientRect().right > pr.right + 1).map(el => el.id || el.textContent); });
  ok(r.length === 0, 'nothing of the face is cut off at the panel’s usual width', r);
  await page.evaluate(() => MaskStudio.setSetting('tpanelW', 320)); await page.waitForTimeout(300);
  r = await page.evaluate(() => { const p = document.getElementById('tpanel'), pr = p.getBoundingClientRect(); return [...document.querySelectorAll('#pmAuto button, #pmAuto input, #pmAuto label')].filter(el => el.offsetParent && el.getBoundingClientRect().right > pr.right + 1).map(el => el.id || el.textContent); });
  ok(r.length === 0, 'nor at its narrowest', r);
  await page.evaluate(() => MaskStudio.setSetting('tpanelW', 480)); await page.waitForTimeout(300);
  await page.click('#bAtSetup'); await page.waitForTimeout(400); await page.click('#bTgRemove'); r = await yes(); await idle(); await page.waitForTimeout(300); p = await panel();
  ok(/stop working/.test(r) && !p.ok && !fs.existsSync(path.join(DATA, 'tag_env')) && !fs.existsSync(path.join(DATA, 'models', 'wd-eva02-large-tagger-v3')), 'removing the own set-up deletes its environment and model, and says the tagger will stop', p.state);
  await page.keyboard.press('Escape'); await settle(); await page.click('#bAtRun'); await page.waitForTimeout(500);
  ok((await panel()).open, 'and Run leads back to the set-up panel');

  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  await browser.close(); process.exit(fails ? 1 : 0);
})();
