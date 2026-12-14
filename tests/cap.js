// SPDX-License-Identifier: MIT
// Auto-captioning: reaching a model through a server or as a GGUF file, the instructions and their {tags},
// what happens to images that already have a caption, review, and writing to many images.
// The server runs with --test-sam, so the GGUF way answers with a stand-in. The "program with a server" is the
// caption worker itself in --mock mode, started here: it answers in the OpenAI form and wants a key.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), cp = require('child_process');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/', read = (n) => fs.existsSync(D + n) ? fs.readFileSync(D + n, 'utf8') : null;
const DATA = path.join(__dirname, 'samdata');
const mk = (...p) => { const d = path.join(DATA, ...p); fs.mkdirSync(d, { recursive: true }); return d; };
const py = cp.execSync('python3 -c "import sys; print(sys.executable)"').toString().trim();
const prog = mk('Prog'); mk('Prog', 'venv', 'bin'); fs.symlinkSync(py, path.join(prog, 'venv', 'bin', 'python'));
const gguf = path.join(mk('llm'), 'qwen3-vl-test.gguf'), mmproj = path.join(DATA, 'llm', 'mmproj-test.gguf'); fs.writeFileSync(gguf, ''); fs.writeFileSync(mmproj, '');
(async () => {
  const fake = cp.spawn('python3', [path.join(__dirname, '..', 'datasetup_caption_worker.py'), '--mock'], { env: Object.assign({}, process.env, { DATASETUP_WORKER_TOKEN: 'sekret' }), stdio: ['ignore', 'pipe', 'ignore'] });
  const port = await new Promise(f => fake.stdout.once('data', d => f(String(d).trim().split(' ')[1])));
  const beat = setInterval(() => fetch(`http://127.0.0.1:${port}/info`, { headers: { 'X-Worker-Token': 'sekret' } }).catch(() => {}), 20000);
  fs.writeFileSync(D + '01_jagged.txt', 'mychar, red dress'); fs.writeFileSync(D + '02_same_shape.caption', 'Old caption.');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1800, height: 1100 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  let calls = 0; page.on('request', q => { if (q.url().endsWith('/api/caption')) calls++; });
  await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const settle = () => page.waitForTimeout(200);
  const idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const text = (id) => page.evaluate(i => document.getElementById(i).textContent, id);
  const capOf = (n) => page.evaluate(n => { const e = Datasetup.state.entries.find(e => e.rel.startsWith(n)), t = Datasetup.texts.get(e.rel); return t ? t.caption.text : null; }, n);
  const yes = async () => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); await page.click('#dlgBtns .primary'); await settle(); return t; };
  const set = (k, v) => page.evaluate(([k, v]) => Datasetup.setSetting(k, v), [k, v]).then(settle);
  const panel = () => page.evaluate(() => ({ open: !document.getElementById('popCap').hidden, state: document.getElementById('cnState').textContent, ok: !!document.querySelector('#cnState .dot.ok'), problems: document.getElementById('cnProblems').textContent }));
  const use = async (fields) => { for (const [id, v] of Object.entries(fields)) await page.fill('#' + id, String(v)); await page.click('#bCnUse'); await idle(); await page.waitForTimeout(250); return panel(); };
  const done = () => page.waitForFunction(() => !document.getElementById('bAcRun').hidden && document.getElementById('busy').style.display === 'none');
  const run = async () => { await page.click('#bAcRun'); await page.waitForTimeout(120); await done(); await settle(); };
  const goto = async (n) => { await page.locator('#list .row').nth(n - 1).click(); await page.waitForFunction(n => Datasetup.doc && Datasetup.doc.entry.rel.startsWith(n) && Datasetup.doc.bmp, ['01_', '02_', '03_'][n - 1]); await settle(); };
  const cfg = () => JSON.parse(fs.readFileSync(path.join(DATA, 'local_caption.json'), 'utf8'));
  const STAND = 'A stand-in caption. System: ';
  const ctx = () => page.evaluate(() => { const el = document.getElementById('acCtx'), w = document.getElementById('acCtxWarn'); return { shown: !document.getElementById('acCtxBox').hidden, value: el.value, fixed: el.readOnly, note: document.getElementById('acCtxNote').textContent, warn: w.hidden ? '' : w.textContent }; });
  let r, p;

  // ---------------- nothing reachable yet
  await page.evaluate(() => Datasetup.setWorkspace('tags')); await settle();
  await page.click('#bPmCap'); await page.waitForTimeout(600);
  ok(await page.evaluate(() => Datasetup.panelMode === 'caption' && !document.getElementById('pmCap').hidden && document.getElementById('pmAuto').hidden), 'Auto-caption is a fifth face of the right panel');
  ok(/could not be reached/.test(await text('acState')), 'with no model’s server running, the face says it cannot be reached', await text('acState'));
  await page.click('#bAcRun'); await page.waitForTimeout(500); p = await panel();
  ok(p.open && calls === 0 && /could not be reached/.test(p.problems), 'and Write a caption opens the set-up panel instead', p.problems);
  r = await page.evaluate(async () => (await fetch('/api/captioner')).status); ok(r === 403, 'the captioner’s settings are not given to a page without the token', r);
  r = await page.evaluate(() => { const p = document.getElementById('popCap'), pr = p.getBoundingClientRect(), out = []; for (const el of p.querySelectorAll('button, input, select, div, h3')) { if (!el.offsetParent) continue; const b = el.getBoundingClientRect(); if (b.right > pr.right + 1 || el.scrollWidth > el.clientWidth + 1) out.push(el.id || el.textContent.slice(0, 30)); } return out; });
  ok(r.length === 0, 'nothing in the panel overflows it', r);

  // ---------------- a program with a server
  p = await use({ cnUrl: `127.0.0.1:${port}/v1` });
  ok(!p.ok && /answered 403/.test(p.problems), 'a server that wants a key says so', p.problems);
  p = await use({ cnKey: 'sekret' });
  ok(p.ok && /stand-in at http:\/\/127\.0\.0\.1/.test(p.state) && /offers 1 model: stand-in/.test(p.problems), 'with the key it is ready, and the address may be given without http:// or with /v1', p.state);
  r = await page.evaluate(async () => { const j = await (await fetch('/api/captioner', { headers: { 'X-MS-Token': MS_SERVER.token } })).json(); return [j.has_key, JSON.stringify(j).includes('sekret'), document.getElementById('cnKey').value, !document.getElementById('bCnKeyClear').hidden]; });
  ok(cfg().key === 'sekret' && r[0] === true && r[1] === false && r[2] === '' && r[3], 'the key is kept beside the server and never sent back to the page', r);
  ok(await page.evaluate(() => !!document.querySelector('#cnModels option[value="stand-in"]')) && await page.evaluate(() => document.getElementById('cnRemote').hidden), 'the server’s models are offered for the Model box');
  await page.keyboard.press('Escape'); await settle(); ok(!(await panel()).open && /stand-in at/.test(await text('acState')), 'the face names the model and where it is', await text('acState'));
  r = await ctx(); ok(r.shown && r.value === '6144' && r.fixed && /as the server loaded/.test(r.note) && /Max tokens \(8192\) leaves no room in the context \(6144\)/.test(r.warn), 'a server that says what context its model was loaded with has it shown beside Max tokens, to read only, with a warning when Max tokens does not fit in it', r);
  await page.fill('[data-k=acMax]', '2048'); await settle(); r = await ctx(); ok(r.warn === '', 'the warning goes once Max tokens fits', r); await page.fill('[data-k=acMax]', '8192'); await settle();

  // ---------------- one image, straight into the caption
  await run(); r = await capOf('01_');
  ok(calls === 1 && r.startsWith(STAND) && !/think|pondering/.test(r), 'Write a caption puts the model’s words into the caption, without its thinking', r.slice(0, 60));
  // Stop does not wait for the caption being written
  await page.evaluate(() => Datasetup.setSetting('acSystem', 'take a minute')); await page.evaluate(() => Datasetup.setSetting('acHave', 'replace')); await settle();
  const t0 = Date.now(); await page.click('#bAcRun'); await page.waitForTimeout(700); await page.click('#bAcStop');
  await page.waitForFunction(() => !document.getElementById('bAcRun').hidden, null, { timeout: 8000 }).catch(() => {});
  ok(Date.now() - t0 < 3000 && /^Stopped\./.test(await text('toast')) && !await page.evaluate(() => document.getElementById('toast').classList.contains('err')), 'Stop ends a caption that is still being written, at once and without an error', [Date.now() - t0, await text('toast')]);
  await page.evaluate(() => { Datasetup.setSetting('acSystem', Datasetup.FACTORY.acSystem); Datasetup.setSetting('acHave', 'skip'); }); await page.waitForTimeout(6500);      // the stand-in is still busy with what was stopped
  // what the model is writing is shown as it comes (held for review, so that nothing else changes)
  await page.evaluate(() => { document.getElementById('acLiveBox').open = true; Datasetup.setSetting('acSystem', 'Write slowly.'); Datasetup.setSetting('acHave', 'replace'); Datasetup.setSetting('acReview', true); }); await settle();
  await page.click('#bAcLiveClear');
  await page.click('#bAcRun'); await page.waitForFunction(() => /Write slowly/.test(document.getElementById('acLive').value) && !document.getElementById('bAcStop').hidden, null, { timeout: 5000 }).catch(() => {});
  let lv = await page.evaluate(() => [document.getElementById('acLive').value, !document.getElementById('bAcStop').hidden]);
  ok(lv[1] && /Write slowly/.test(lv[0]) && !/pictures: 1$/.test(lv[0]), 'while a caption is being written, the box under the button shows what has come so far', lv[0].slice(0, 80));
  await done(); await page.waitForTimeout(700); lv = await page.evaluate(() => [document.getElementById('acLive').value, document.getElementById('acLiveNote').textContent]);
  ok(/^=== 01_jagged\.png ===\nWaiting for the model…\n\n— Thinking —\npondering\n\n— Caption —\nA stand-in caption\. System: Write slowly\./.test(lv[0]) && /pictures: 1\n\nFirst token after [\d.]+ s · About \d+ tokens in [\d.]+ s.* · finished$/.test(lv[0]) && /finished$/.test(lv[1]), 'when it is done the feed has the image’s name, what was waited for, the thinking and the caption apart, and how fast it went', [lv[0].slice(0, 70), lv[0].slice(-80), lv[1]]);
  await page.evaluate(() => Datasetup.capNew.clear()); await page.click('#bAcRun'); await done(); await page.waitForTimeout(700); lv = await page.evaluate(() => document.getElementById('acLive').value);
  ok((lv.match(/=== 01_jagged\.png ===/g) || []).length === 2 && (lv.match(/· finished/g) || []).length === 2, 'the next caption is written under it: nothing of the feed is taken away', lv.length);
  await page.click('#bAcLiveClear'); ok(await page.evaluate(() => document.getElementById('acLive').value) === '', 'until Clear empties it');
  await page.evaluate(() => { Datasetup.capNew.clear(); Datasetup.setSetting('acSystem', Datasetup.FACTORY.acSystem); Datasetup.setSetting('acHave', 'skip'); Datasetup.setSetting('acReview', false); document.getElementById('acLiveBox').open = false; }); await settle();
  ok(/agrees with them: mychar, red dress \| User: Write the caption for this image\. \| pictures: 1$/.test(r), 'the image’s tags stand where {tags} is in the instructions, and the picture is sent', r.slice(-90));
  ok(read('01_jagged.caption') === null && await page.evaluate(() => document.getElementById('capText').value) === r && r === await text('acNow'), 'nothing is written to disk; the caption box and “Caption now” show it');
  await page.keyboard.press('Control+z'); await settle(); ok(await capOf('01_') === '', 'and Undo takes it back');
  await page.fill('#acSystem', 'Be brief.'); await page.evaluate(() => document.getElementById('acSystem').dispatchEvent(new Event('change'))); await settle();
  await page.fill('#acUser', 'Caption {name}; it now says {caption}.'); await page.evaluate(() => document.getElementById('acUser').dispatchEvent(new Event('change'))); await settle();
  await run(); r = await capOf('01_');
  ok(r === STAND + 'Be brief. | User: Caption 01_jagged; it now says (none). | pictures: 1', 'instructions without {tags} give the model no tags; {name} and {caption} are filled in', r);
  await page.keyboard.press('Control+z'); await settle();

  // ---------------- the advanced settings
  await page.fill('#acSystem', 'echo settings'); await page.evaluate(() => document.getElementById('acSystem').dispatchEvent(new Event('change'))); await settle();
  const sent = async () => { await run(); const t = await capOf('01_'); await page.keyboard.press('Control+z'); await settle(); return [JSON.parse(t.split(' | settings: ')[1].split(' | think: ')[0]), t.split(' | think: ')[1]]; };
  r = await sent(); ok(JSON.stringify(r[0]) === JSON.stringify({ max_tokens: 8192, temperature: 0.6 }), 'with Advanced untouched only the length and variety are sent: the rest is left to the model', r[0]);
  await page.locator('#acAdv summary').click(); await settle();
  const adv = async (k, v) => { const el = page.locator(`#acAdv [data-k=${k}]`); if (await el.evaluate(e => e.tagName) === 'SELECT') await el.selectOption(v); else { await el.fill(v); await el.dispatchEvent('change'); } await settle(); };
  for (const [k, v] of [['acTopP', '0.9'], ['acTopK', '40'], ['acMinP', '0,05'], ['acTypP', '0.95'], ['acRepeat', '1.1'], ['acPresence', '0.2'], ['acFrequency', '0.1'], ['acSeed', '42'], ['acStop', 'END|\\n\\n']]) await adv(k, v);
  r = await sent();
  ok(JSON.stringify(r[0]) === JSON.stringify({ frequency_penalty: 0.1, max_tokens: 8192, min_p: 0.05, presence_penalty: 0.2, repeat_penalty: 1.1, seed: 42, stop: ['END', '\n\n'], temperature: 0.6, top_k: 40, top_p: 0.9, typical_p: 0.95 }), 'every sampling setting that is filled in reaches the model', r[0]);
  await adv('acMiro', '2'); await adv('acMiroTau', '4'); await adv('acMiroEta', '0.2'); r = await sent();
  ok(r[0].mirostat_mode === 2 && r[0].mirostat_tau === 4 && r[0].mirostat_eta === 0.2 && /12 set/.test(await text('acAdvN')), 'Mirostat and its two values too; the heading counts what is set', await page.evaluate(() => document.querySelector('#acAdv summary').textContent));
  r = await page.evaluate(() => ({ tip: document.getElementById('acAdvN').title, marked: [...document.querySelectorAll('#acAdv .isset')].map(e => e.dataset.k).sort().join() }));
  ok(/^Set here: Top P, Top K, /.test(r.tip) && /Mirostat tau/.test(r.tip) && /Stop at/.test(r.tip) && r.marked.split(',').length === 12 && /acMiro,/.test(r.marked) && /acStop/.test(r.marked) && !/acThink/.test(r.marked), 'the count’s tooltip names them, and each one that is set is outlined', r);
  await page.click('#bAcAdvReset'); await settle(); r = await sent();
  ok(await page.evaluate(() => document.getElementById('acAdvN').hidden && !document.querySelector('#acAdv .isset')), 'with none set there is no count and no outline');
  ok(Object.keys(r[0]).length === 2 && await page.evaluate(() => Datasetup.S.acAdvOpen === true && document.querySelector('#acAdv [data-k=acTopP]').value === ''), 'one button leaves them all to the model again', r[0]);
  await adv('acEffort', 'low'); await settle();
  ok(/1 set/.test(await text('acAdvN')) && /Reasoning effort/.test(await page.evaluate(() => document.getElementById('acAdvN').title)) && await page.evaluate(() => document.querySelector('#acAdv [data-k=acEffort]').classList.contains('isset')), 'a reasoning effort counts as set and is outlined');
  await page.click('#bAcAdvReset'); await settle();
  ok(await page.evaluate(() => Datasetup.S.acEffort === 'auto'), 'Reset all puts the effort back too');
  const haveWas = await page.evaluate(() => Datasetup.S.acHave), sysWas = await page.evaluate(() => Datasetup.S.acSystem), capWas = await capOf('01_');
  await page.evaluate(() => { Datasetup.setSetting('acHave', 'replace'); Datasetup.setSetting('acSystem', 'Write lines\n\nand more'); }); await settle(); await run(); r = await capOf('01_');
  ok(!/\n/.test(r) && /Write lines and more/.test(r), 'a caption is joined into one line unless that is switched off', r.slice(0, 80));
  await page.evaluate(() => { Datasetup.setSetting('acOneLine', false); }); await run(); r = await capOf('01_'); ok(/Write lines\n\nand more/.test(r), 'with the option off the line breaks are kept', r.slice(0, 80));
  await page.evaluate(([h, y]) => { Datasetup.setSetting('acOneLine', true); Datasetup.setSetting('acSystem', y); Datasetup.setSetting('acHave', h); }, [haveWas, sysWas]); await settle();
  await page.click('#bUndo'); await settle(); await page.click('#bUndo'); await settle();
  r = await page.evaluate(() => { const d = document.getElementById('acAdv'), was = d.open; d.open = true; const q = s => document.querySelector(s).getBoundingClientRect(); const g = q('#acAdv .agrid'), st = q('[data-k=acStop]'), bt = q('#bAcAdvReset'); d.open = was; return [st.top - g.bottom, bt.top - st.bottom, document.getElementById('bAcSysReset').textContent]; });
  ok(r[0] >= 4 && r[1] >= 4 && r[2] === 'Default', 'under Advanced, “Stop at” has room above and below it, and the instructions’ button is named Default', r);
  r = await page.evaluate(() => { const el = document.querySelector('[data-k=acMax]'), fits = () => el.scrollWidth <= el.clientWidth, w = () => el.getBoundingClientRect().width, out = [el.value, fits(), w()]; const was = el.value; el.value = '131072'; el.dispatchEvent(new Event('input')); out.push(fits(), w()); el.value = was; el.dispatchEvent(new Event('input')); out.push(w()); return out; });
  ok(r[0] === '8192' && r[1] && r[3] && r[4] === r[2], 'Max tokens starts at 8192, and its box is wide enough from the start for the longest number it takes', r);
  await page.click('#bAcSysReset'); await settle(); ok(/\{tags\}$/.test(await page.evaluate(() => document.getElementById('acSystem').value)) && await page.evaluate(() => Datasetup.S.acUser) === 'Write the caption for this image.', 'the usual instructions can be brought back');

  // ---------------- an image that already has a caption
  await goto(2); let before = calls; await page.click('#bAcRun'); await page.waitForTimeout(500);
  ok(calls === before && await capOf('02_') === 'Old caption.' && /already has a caption/.test(await text('toast')), 'an image with a caption is left alone and not sent', await text('toast'));
  await set('acHave', 'append'); await run(); r = await capOf('02_');
  ok(r.startsWith('Old caption. ' + STAND) && /\(none\)\n?| pictures/.test(r), '“Add after” puts the new caption behind the old one', r.slice(0, 50));
  await page.keyboard.press('Control+z'); await settle(); await set('acHave', 'replace'); await run();
  ok((await capOf('02_')).startsWith(STAND), '“Replace” puts it in its place'); await page.keyboard.press('Control+z'); await settle();
  ok(await capOf('02_') === 'Old caption.', 'each of them one step for Undo');

  // ---------------- review before applying
  await set('acReview', true); await goto(1); await run();
  r = await page.evaluate(() => [!document.getElementById('acNewSec').hidden, document.getElementById('acNew').value.slice(0, 20), document.getElementById('bAcUse').textContent, document.getElementById('bAcAdd').hidden, document.getElementById('acSaveBox').hidden]);
  ok(await capOf('01_') === '' && r[0] && r[1] === 'A stand-in caption. ' && r[2] === 'Use as caption' && r[3] && r[4], 'with Review ticked the caption is held in a box of its own and the image is unchanged', r);
  await page.fill('#acNew', 'A woman in a red dress.'); await page.click('#bAcUse'); await settle();
  ok(await capOf('01_') === 'A woman in a red dress.' && await page.evaluate(() => document.getElementById('acNewSec').hidden && Datasetup.capNew.size === 0), 'it can be edited there and then used');
  await run(); await page.click('#bAcAdd'); await settle(); r = await capOf('01_');
  ok(r.startsWith('A woman in a red dress. ' + STAND), 'or added to the caption the image has', r.slice(0, 50));
  await page.keyboard.press('Control+z'); await settle(); await run(); await page.click('#bAcDrop'); await settle();
  ok(await capOf('01_') === 'A woman in a red dress.' && await page.evaluate(() => Datasetup.capNew.size) === 0, 'or thrown away');

  // ---------------- many images
  const N = await page.evaluate(() => Datasetup.state.entries.length);
  await page.click('#bAcAll'); await settle(); ok(await text('bAcRun') === `Write captions (${N})`, 'with All chosen the button counts the images', await text('bAcRun'));
  await page.route('**/api/caption', async (route) => { await new Promise(f => setTimeout(f, 150)); route.continue(); });
  before = calls; await page.click('#bAcRun'); await page.waitForFunction(() => /^[1-9]\d* of /.test(document.getElementById('acProg').textContent));
  ok(await page.evaluate(() => !!document.querySelector('#acProg progress') && document.getElementById('bAcRun').hidden), 'a run shows its progress and a Stop button');
  await page.waitForFunction(() => Datasetup.capNew.size >= 1); await page.click('#bAcStop'); await done(); await settle(); r = await page.evaluate(() => Datasetup.capNew.size);
  ok(r >= 1 && r < N && /Stopped/.test(await text('toast')), 'Stop ends the run and keeps what was written', r);
  await page.unroute('**/api/caption'); before = calls; await run();
  ok(await page.evaluate(() => Datasetup.capNew.size) === N && calls - before === N - r, 'running again writes only for the images still without one', [calls - before, N - r]);
  ok(await text('bAcAllUse') === `Apply all ${N}` && await capOf('02_') === 'Old caption.', 'they wait until applied', await text('bAcAllUse'));
  await page.click('#bAcAllUse'); r = await yes();
  ok(new RegExp(`change ${N} images`).test(r) && (await capOf('02_')).startsWith(STAND) && (await capOf('03_')).startsWith(STAND) && await page.evaluate(() => Datasetup.capNew.size) === 0, 'Apply all asks first and then fills every image', r.slice(0, 80));
  await page.keyboard.press('Control+z'); await settle(); ok(await capOf('02_') === 'Old caption.' && await capOf('03_') === '', 'one Undo takes the whole run back');
  await set('acReview', false); await set('acSave', true); await set('acHave', 'skip'); before = calls; await run();
  ok(calls - before === N - 2 && read('03_bigger.caption').startsWith(STAND) && read('02_same_shape.caption') === 'Old caption.' && read('01_jagged.caption') === null, 'without Review, and with “Save each”, every caption is written to disk as it arrives; captioned images are passed over', calls - before);
  ok(/saved/.test(await text('toast')) && await page.evaluate(() => Datasetup.state.entries.filter(e => e.rel.startsWith('03_')).every(e => { const t = Datasetup.texts.get(e.rel).caption; return t.text === t.saved; })), 'and those images are no longer unsaved');
  await set('acSave', false);

  // ---------------- somewhere that is not this computer
  await page.click('#bAcSetup'); await page.waitForTimeout(400); p = await use({ cnUrl: 'http://captions.example.invalid:9' });
  ok(await page.evaluate(() => !document.getElementById('cnRemote').hidden) && /images, their tags and your instructions will be sent/.test(await text('cnRemote')), 'an address elsewhere is marked as such in the panel');
  await page.evaluate(() => { Datasetup.cnForce({ ready: true }); }); await page.keyboard.press('Escape'); await settle(); await page.click('#bAcImage'); await settle(); await set('acHave', 'replace');
  before = calls; await page.click('#bAcRun'); await page.waitForFunction(() => !document.getElementById('dlg').hidden); r = await text('dlgText');
  await page.locator('#dlgBtns button', { hasText: 'Cancel' }).click(); await settle();
  ok(/not this computer or your local network/.test(r) && /captions\.example\.invalid/.test(r) && calls === before, 'and the first run asks before anything is sent there', r.slice(0, 90));

  // ---------------- a GGUF model file
  await page.click('#bAcSetup'); await page.waitForTimeout(400); await page.click('#bCnLlama'); await settle();
  ok(await page.evaluate(() => document.getElementById('cnServer').hidden && !document.getElementById('cnLlama').hidden), 'the panel’s other half is for a model kept as files');
  p = await use({ cnFolder: '', cnGguf: '', cnMmproj: '' }); ok(!p.ok && /Give the folder/.test(p.problems) && /Give the model file/.test(p.problems) && /Give the projector/.test(p.problems), 'it says what is still needed', p.problems);
  p = await use({ cnFolder: path.join(DATA, 'llm'), cnGguf: gguf, cnMmproj: path.join(DATA, 'nope.gguf') }); ok(!p.ok && /No Python was found/.test(p.problems) && /projector \(mmproj\) file .* does not exist/.test(p.problems), 'and what is wrong with what was given', p.problems);
  p = await use({ cnFolder: prog, cnGguf: gguf, cnMmproj: mmproj, cnCtx: 4096 });
  r = await page.evaluate(() => [...document.getElementById('cnHandler').options].map(o => o.textContent));
  ok(p.ok && /qwen3-vl-test\.gguf/.test(p.state) && r.length === 3 && /^Automatic/.test(r[0]) && r.includes('Qwen3VLChatHandler') && cfg().mode === 'llama' && cfg().ctx === 4096 && cfg().key === 'sekret', 'a Python, a model and its projector make it ready; the chat handlers that Python has are offered', [p.state, r]);
  await page.selectOption('#cnHandler', 'Qwen3VLChatHandler'); await page.click('#bCnUse'); await idle(); await settle(); ok(cfg().handler === 'Qwen3VLChatHandler', 'and one can be chosen by name');
  r = await ctx(); ok(r.shown && r.value === '4096' && !r.fixed, 'for a GGUF file the context beside Max tokens is the one from the set-up, and can be changed there', r);
  await page.evaluate(() => { const el = document.getElementById('acCtx'); el.value = '20480'; el.dispatchEvent(new Event('change')); }); await idle(); await page.waitForTimeout(400);
  r = await ctx(); ok(cfg().ctx === 20480 && r.value === '20480' && r.warn === '' && await page.evaluate(() => document.getElementById('cnCtx').value) === '20480' && cfg().handler === 'Qwen3VLChatHandler', 'changing it there is kept with the set-up, which shows the same number, and nothing else of the set-up changes', [cfg().ctx, r]);
  await page.locator('#cnAdv summary').click(); await page.fill('#cnBatch', '1024'); await page.fill('#cnUbatch', '256'); await page.fill('#cnImgTok', '2048'); await page.fill('#cnCkpt', '0'); await page.selectOption('#cnSwa', 'on'); await page.selectOption('#cnVerbose', 'on'); await page.fill('#cnThreads', '6'); await page.selectOption('#cnFlash', 'on'); await page.selectOption('#cnMmap', 'off'); await page.selectOption('#cnMlock', 'on');
  await page.click('#bCnUse'); await idle(); await settle(); r = cfg();
  ok(r.batch === 1024 && r.threads === 6 && r.flash === 'on' && r.mmap === 'off' && r.mlock === true && r.kqv === true, 'how the model is loaded can be set under Advanced', r);
  await page.keyboard.press('Escape'); await settle(); await goto(3); await set('acThink', 'off'); await set('acSystem', 'echo settings'); before = calls; await run(); r = await capOf('03_');
  ok(calls - before === 1 && r.startsWith(STAND) && / \| think: off \| opts: .*"batch": 1024.*"checkpoints": 0.*"flash": "on".*"image_tokens": 2048.*"log": true.*"swa": "on".*"threads": 6.*"ubatch": 256/.test(r), 'captions then come from the helper that holds the model, started with those choices and with thinking off', r.slice(-160));
  await set('acThink', 'auto'); await set('acEffort', 'low'); await run(); r = await capOf('03_');
  ok(/ \| think: auto \| /.test(r) && / \| effort: low$/.test(r), 'a reasoning effort reaches the helper that holds the model', r.slice(-30));
  await set('acThink', 'off'); await run(); r = await capOf('03_');
  ok(/ \| think: off \| /.test(r) && / \| effort: auto$/.test(r), 'with Thinking off the effort is not passed on: off outranks it', r.slice(-30));
  await set('acEffort', 'auto');
  // letting go of the model without closing Datasetup
  await page.evaluate(() => heldRefresh()); await page.waitForTimeout(300);
  r = await page.evaluate(async () => ({ held: await (await fetch('/api/models', { headers: { 'X-MS-Token': MS_SERVER.token } })).json(), dim: document.getElementById('bAcEject').disabled, shown: !document.getElementById('bAcEject').hidden, tip: !!document.getElementById('bAcEject').title }));
  ok(r.held.captioner === true && !r.dim && r.shown && r.tip, 'while the helper holds the model, the tab’s unload button is lit', r);
  await page.click('#bAcEject'); await page.waitForTimeout(600);
  r = await page.evaluate(async () => ({ held: await (await fetch('/api/models', { headers: { 'X-MS-Token': MS_SERVER.token } })).json(), dim: document.getElementById('bAcEject').disabled, toast: document.getElementById('toast').textContent }));
  ok(r.held.captioner === false && r.dim && /unloaded/.test(r.toast), 'pressing it stops the helper, which frees the model, and the button dims', r);
  before = calls; await run(); r = await capOf('03_');
  ok(calls - before === 1 && r.startsWith(STAND) && await page.evaluate(async () => (await (await fetch('/api/models', { headers: { 'X-MS-Token': MS_SERVER.token } })).json()).captioner), 'the next caption loads the model again');
  r = await page.evaluate(async () => { const q = await fetch('/api/models/unload?which=nonsense', { method: 'POST', headers: { 'X-MS-Token': MS_SERVER.token } }); return q.status; });
  ok(r >= 400, 'a model that does not exist cannot be unloaded', r);
  await set('acThink', 'auto'); await page.keyboard.press('Control+z'); await settle(); await page.click('#bAcSysReset'); await settle();
  await page.click('#bAcSetup'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => !document.getElementById('bCnUnload').hidden), 'while the helper holds the model the panel offers to unload it');
  r = await page.evaluate(async () => (await (await fetch('/api/caption/live', { headers: { 'X-MS-Token': MS.token } })).json()).lines.length); await page.click('#bCnUse'); await idle(); await settle();
  ok(await page.evaluate(() => !document.getElementById('bCnUnload').hidden) && await page.evaluate(async () => (await (await fetch('/api/caption/live', { headers: { 'X-MS-Token': MS.token } })).json()).lines.length) === r, 'saving the set-up again with nothing changed leaves the model loaded', r);
  await page.click('#bCnUnload'); await page.waitForTimeout(500); ok(await page.evaluate(() => document.getElementById('bCnUnload').hidden) && /unloaded/.test(await text('toast')), 'which stops the helper', await text('toast'));
  // the same loading choices in the tab, in step with the set-up
  await page.keyboard.press('Escape'); await settle();
  r = await page.evaluate(() => ({ shown: !document.getElementById('acLoad').hidden, llama: !document.getElementById('acLoadLlama').hidden, hf: document.getElementById('acLoadHf').hidden, batch: document.getElementById('alBatch').value, flash: document.getElementById('alFlash').value, handler: document.getElementById('alHandler').value, ckpt: document.getElementById('alCkpt').value, log: document.getElementById('alVerbose').value, tip: !!document.getElementById('alBatch').title }));
  ok(r.shown && r.llama && r.hf && r.batch === '1024' && r.flash === 'on' && r.handler === 'Qwen3VLChatHandler' && r.ckpt === '0' && r.log === 'on' && r.tip, 'for a GGUF file the tab has the loading choices too, showing what the set-up holds', r);
  await page.evaluate(() => { document.getElementById('acLoad').open = true; }); await page.fill('#alBatch', '512'); await page.keyboard.press('Tab'); await page.selectOption('#alFlash', 'off'); await idle(); await page.waitForTimeout(400);
  ok(cfg().batch === 512 && cfg().flash === 'off' && cfg().handler === 'Qwen3VLChatHandler' && await page.evaluate(() => document.getElementById('cnBatch').value === '512' && document.getElementById('cnFlash').value === 'off'), 'a change in the tab is kept with the set-up, whose own boxes follow', [cfg().batch, cfg().flash]);
  r = await page.evaluate(() => { const h = (q) => [...new Set([...document.querySelectorAll('#acLoadLlama .agrid ' + q)].map(e => e.offsetHeight))]; const b = [...document.querySelectorAll('#acLoadLlama .agrid label')].map(l => [Math.round(l.getBoundingClientRect().top), Math.round(l.lastElementChild.getBoundingClientRect().bottom)]); return { sel: h('select'), num: h('input'), level: b.every(x => b.filter(y => y[0] === x[0]).every(y => y[1] === x[1])) }; });
  ok(r.sel.length === 1 && r.num.length === 1 && r.sel[0] < 30 && r.level, 'the boxes under Model loading are all one height and sit level across a row, however long the name above one is', r);
  r = await page.evaluate(() => ({ n: document.getElementById('acLoadN').textContent, tip: document.getElementById('acLoadN').title, marked: [...document.querySelectorAll('#acLoad .isset')].map(e => e.id).sort().join(), tipped: !!document.getElementById('bAlReset').title }));
  ok(/^\d+ set$/.test(r.n) && parseInt(r.n, 10) === r.marked.split(',').length && /alBatch/.test(r.marked) && /alFlash/.test(r.marked) && /alHandler/.test(r.marked) && /Batch size(,|$)/.test(r.tip) && /Chat handler/.test(r.tip) && r.tipped, 'Model loading counts what is off its default, names it in the count’s tooltip and outlines each', r);
  const loadWas = { ...cfg() };
  await page.click('#bAlReset'); await idle(); await page.waitForTimeout(400);
  r = await page.evaluate(() => ({ hidden: document.getElementById('acLoadN').hidden, marked: document.querySelectorAll('#acLoad .isset').length, which: document.getElementById('acLoadN').title, batch: document.getElementById('alBatch').value, cn: document.getElementById('cnBatch').value, handler: document.getElementById('alHandler').value }));
  ok(r.hidden && !r.marked && r.batch === '0' && r.cn === '0' && r.handler === '' && cfg().batch === 0 && cfg().flash === 'auto' && cfg().handler === '' && cfg().checkpoints === -1 && cfg().log === false && cfg().gguf === loadWas.gguf && cfg().ctx === loadWas.ctx, 'its Reset all puts every loading choice back, in the set-up too, and leaves the model and the context alone', [r, cfg().batch]);
  await page.selectOption('#alHandler', 'Qwen3VLChatHandler'); await page.fill('#alBatch', '512'); await page.keyboard.press('Tab'); await page.selectOption('#alFlash', 'off'); await idle(); await page.waitForTimeout(400);
  await page.click('#bAcSetup'); await page.waitForTimeout(400);

  // Datasetup's own llama-cpp-python
  p = await use({ cnFolder: '' }); ok(!p.ok && /or let Datasetup set up its own/.test(p.problems), 'without a program’s folder, Datasetup offers its own set-up', p.problems);
  await page.click('#bCnOwn'); r = await yes();
  ok(/JamePeng/.test(r) && /MIT License/.test(r) && /NVIDIA’s own licence/.test(r) && /No model is downloaded/.test(r), 'which says what would be installed and under which licences', r.slice(0, 120));
  await page.waitForFunction(() => /Done/.test(document.getElementById('cnJob').textContent), null, { timeout: 15000 }); await page.waitForTimeout(500); p = await panel();
  ok(p.ok && fs.existsSync(path.join(DATA, 'cap_env', 'ready.txt')) && cfg().folder === '' && cfg().gguf === gguf && /^Datasetup’s own set-up is in use \(/.test(await text('bCnOwn')), 'after it the model’s files are run with Datasetup’s own Python', p.state);
  await page.keyboard.press('Escape'); await settle(); await run(); ok((await capOf('03_')).startsWith(STAND), 'and captions are written'); await page.keyboard.press('Control+z'); await settle();
  await page.click('#bAcSetup'); await page.waitForTimeout(400);
  const T = await page.evaluate(async () => (await (await fetch('/api/captioner', { headers: { 'X-MS-Token': MS_SERVER.token } })).json()).llama_version);
  ok(fs.readFileSync(path.join(DATA, 'cap_env', 'ready.txt'), 'utf8') === T && await page.evaluate(() => document.getElementById('cnVersion').options.length === 1 && /tested with Datasetup/.test(document.getElementById('cnVersion').textContent)), 'the version installed is the one tested with Datasetup, unless another is chosen', T);
  const sysTag = process.platform === 'darwin' ? ['Metal', 'macos', 'macosx_11_0_arm64', ''] : ['cu128', 'linux', 'linux_x86_64', '+cu128'], pyTag = cp.execSync('python3 -c "import sys; print(\'cp%d%d\' % sys.version_info[:2])"').toString().trim();
  const tagOf = (v) => `v${v}-${sysTag[0]}-${sysTag[1]}-20270101`, whl = (v) => `https://github.com/JamePeng/llama-cpp-python/releases/download/${tagOf(v)}/llama_cpp_python-${v}${sysTag[3]}-${pyTag}-${pyTag}-${sysTag[2]}.whl`;
  fs.writeFileSync('releases.json', JSON.stringify({ tags: [tagOf(T), tagOf('9.1.0'), tagOf('9.2.0'), tagOf('9.9.0'), 'v9.5.0-cu999-other-20270101', 'v9.6.0-cu128-Basic-win-20270101'], wheels: [whl(T), whl('9.1.0'), whl('9.2.0')] }));
  await page.click('#bCnVersions'); await idle(); await settle();
  r = await page.evaluate(() => [...document.getElementById('cnVersion').options].map(o => o.textContent));
  ok(r.length === 3 && /tested/.test(r[0]) && r[1] === '9.2.0 (the newest)' && r[2] === '9.1.0' && /newest is 9\.2\.0/.test(await text('toast')), 'Check for updates lists the versions that have a build for this computer and this Python, and no others', r);
  await page.selectOption('#cnVersion', '9.2.0'); await settle(); ok(await text('bCnOwn') === `Change from ${T} to 9.2.0`, 'choosing one offers to change to it', await text('bCnOwn'));
  await page.click('#bCnOwn'); r = await yes(); await page.waitForFunction(() => /Done/.test(document.getElementById('cnJob').textContent), null, { timeout: 15000 }); await page.waitForTimeout(500);
  ok(/has not been tried with Datasetup/.test(r) && fs.readFileSync(path.join(DATA, 'cap_env', 'ready.txt'), 'utf8') === '9.2.0' && /in use \(9\.2\.0\)/.test(await text('bCnOwn')), 'which says it is untried, and installs it', await text('bCnOwn'));
  await page.selectOption('#cnVersion', ''); await settle(); ok(await text('bCnOwn') === `Change from 9.2.0 to ${T}`, 'and the tested version can be gone back to', await text('bCnOwn'));
  await page.click('#bCnRemove'); r = await yes(); await idle(); await page.waitForTimeout(300); p = await panel();
  ok(/model files are not touched/.test(r) && !p.ok && !fs.existsSync(path.join(DATA, 'cap_env')) && fs.existsSync(gguf), 'removing the own set-up deletes its folder and nothing else', p.problems);
  p = await use({ cnFolder: prog }); ok(p.ok, 'a program’s folder works as before');

  // ---------------- a safetensors model
  const hfModel = mk('hf', 'my-vlm'); fs.writeFileSync(path.join(hfModel, 'config.json'), '{"text_config":{"max_position_embeddings":32768}}');
  await page.click('#bCnHf'); await settle();
  ok(await page.evaluate(() => document.getElementById('cnLlama').hidden && !document.getElementById('cnHf').hidden) && /trust remote code/.test(await text('cnHf')), 'a third choice is a model kept as safetensors files');
  p = await use({ cnHfFolder: '', cnHfModel: '' }); ok(!p.ok && /PyTorch and transformers/.test(p.problems) && /Give the model’s folder|Give the model's folder/.test(p.problems), 'it says what it needs', p.problems);
  p = await use({ cnHfFolder: prog, cnHfModel: path.join(DATA, 'hf') }); ok(!p.ok && /is not a model's folder/.test(p.problems), 'a folder without config.json is not taken for a model', p.problems);
  await page.selectOption('#cnDevice', 'cpu'); await page.selectOption('#cnDtype', 'float32'); p = await use({ cnHfFolder: prog, cnHfModel: hfModel });
  ok(p.ok && /Ready: my-vlm/.test(p.state) && cfg().mode === 'hf' && cfg().device === 'cpu' && cfg().dtype === 'float32' && cfg().gguf === gguf, 'a Python and a model folder make it ready; the GGUF choices are kept for later', p.state);
  r = await ctx(); ok(r.shown && r.value === '32768' && r.fixed && /at most/.test(r.note), 'for a safetensors model the most it can take is read from its files and shown, to read only', r);
  await page.keyboard.press('Escape'); await settle(); await run(); ok((await capOf('03_')).startsWith(STAND) && /my-vlm/.test(await text('acState')), 'and captions come from it', await text('acState')); await page.keyboard.press('Control+z'); await settle();
  mk('sam_env', 'bin'); fs.symlinkSync(py, path.join(DATA, 'sam_env', 'bin', 'python')); fs.writeFileSync(path.join(DATA, 'sam_env', 'ready.txt'), '');
  await page.click('#bAcSetup'); await page.waitForTimeout(400); p = await use({ cnHfFolder: '' });
  ok(p.ok && /environment Datasetup made for SAM/.test(p.problems), 'with no folder given, the environment made for SAM is used when there is one', p.problems);
  await page.keyboard.press('Escape'); await settle();

  // ---------------- descriptions and layout
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('bCapSetup')); await settle(); await page.click('#bCapSetup'); await page.waitForTimeout(400); ok((await panel()).open, 'Settings leads to the same panel'); await page.keyboard.press('Escape'); await settle();
  r = await page.evaluate(() => [...document.querySelectorAll('#pmCap button, #popCap button')].filter(b => !b.title).map(b => b.id).concat([...document.querySelectorAll('#pmCap [data-k], #pmCap textarea, #popCap input, #popCap select')].filter(el => !(el.title || (el.closest('label') || el.closest('.brow') || el.closest('.row') || el).title)).map(el => el.dataset.k || el.id)));
  ok(r.length === 0, 'every control has a description', r);
  for (const w of [480, 320]) {
    await set('tpanelW', w); await page.waitForTimeout(200);
    r = await page.evaluate(() => { const p = document.getElementById('tpanel'), pr = p.getBoundingClientRect(); return [...document.querySelectorAll('#pmCap button, #pmCap input, #pmCap label, #pmCap select, #pmCap textarea, .tmode button')].filter(el => el.offsetParent && el.getBoundingClientRect().right > pr.right + 1).map(el => el.id || el.textContent); });
    ok(r.length === 0, `nothing of the face is cut off with the panel ${w} pixels wide`, r);
  }

  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  clearInterval(beat); fake.kill(); await browser.close(); process.exit(fails ? 1 : 0);
})();
