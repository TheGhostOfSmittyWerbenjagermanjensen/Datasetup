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
  const fake = cp.spawn('python3', [path.join(__dirname, '..', 'mask_studio_caption_worker.py'), '--mock'], { env: Object.assign({}, process.env, { MASK_STUDIO_WORKER_TOKEN: 'sekret' }), stdio: ['ignore', 'pipe', 'ignore'] });
  const port = await new Promise(f => fake.stdout.once('data', d => f(String(d).trim().split(' ')[1])));
  const beat = setInterval(() => fetch(`http://127.0.0.1:${port}/info`, { headers: { 'X-Worker-Token': 'sekret' } }).catch(() => {}), 20000);
  fs.writeFileSync(D + '01_jagged.txt', 'mychar, red dress'); fs.writeFileSync(D + '02_same_shape.caption', 'Old caption.');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1800, height: 1100 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  let calls = 0; page.on('request', q => { if (q.url().endsWith('/api/caption')) calls++; });
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp);
  const settle = () => page.waitForTimeout(200);
  const idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const text = (id) => page.evaluate(i => document.getElementById(i).textContent, id);
  const capOf = (n) => page.evaluate(n => { const e = MaskStudio.state.entries.find(e => e.rel.startsWith(n)), t = MaskStudio.texts.get(e.rel); return t ? t.caption.text : null; }, n);
  const yes = async () => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); await page.click('#dlgBtns .primary'); await settle(); return t; };
  const set = (k, v) => page.evaluate(([k, v]) => MaskStudio.setSetting(k, v), [k, v]).then(settle);
  const panel = () => page.evaluate(() => ({ open: !document.getElementById('popCap').hidden, state: document.getElementById('cnState').textContent, ok: !!document.querySelector('#cnState .dot.ok'), problems: document.getElementById('cnProblems').textContent }));
  const use = async (fields) => { for (const [id, v] of Object.entries(fields)) await page.fill('#' + id, String(v)); await page.click('#bCnUse'); await idle(); await page.waitForTimeout(250); return panel(); };
  const done = () => page.waitForFunction(() => !document.getElementById('bAcRun').hidden && document.getElementById('busy').style.display === 'none');
  const run = async () => { await page.click('#bAcRun'); await page.waitForTimeout(120); await done(); await settle(); };
  const goto = async (n) => { await page.locator('#list .row').nth(n - 1).click(); await page.waitForFunction(n => MaskStudio.doc && MaskStudio.doc.entry.rel.startsWith(n) && MaskStudio.doc.bmp, ['01_', '02_', '03_'][n - 1]); await settle(); };
  const cfg = () => JSON.parse(fs.readFileSync(path.join(DATA, 'local_caption.json'), 'utf8'));
  const STAND = 'A stand-in caption. System: ';
  let r, p;

  // ---------------- nothing reachable yet
  await page.evaluate(() => MaskStudio.setWorkspace('tags')); await settle();
  await page.click('#bPmCap'); await page.waitForTimeout(600);
  ok(await page.evaluate(() => MaskStudio.panelMode === 'caption' && !document.getElementById('pmCap').hidden && document.getElementById('pmAuto').hidden), 'Auto-caption is a fifth face of the right panel');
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

  // ---------------- one image, straight into the caption
  await run(); r = await capOf('01_');
  ok(calls === 1 && r.startsWith(STAND) && !/think|pondering/.test(r), 'Write a caption puts the model’s words into the caption, without its thinking', r.slice(0, 60));
  ok(/agrees with them:\nmychar, red dress \| User: Write the caption for this image\. \| pictures: 1$/.test(r), 'the image’s tags stand where {tags} is in the instructions, and the picture is sent', r.slice(-90));
  ok(read('01_jagged.caption') === null && await page.evaluate(() => document.getElementById('capText').value) === r && r === await text('acNow'), 'nothing is written to disk; the caption box and “Caption now” show it');
  await page.keyboard.press('Control+z'); await settle(); ok(await capOf('01_') === '', 'and Undo takes it back');
  await page.fill('#acSystem', 'Be brief.'); await page.evaluate(() => document.getElementById('acSystem').dispatchEvent(new Event('change'))); await settle();
  await page.fill('#acUser', 'Caption {name}; it now says {caption}.'); await page.evaluate(() => document.getElementById('acUser').dispatchEvent(new Event('change'))); await settle();
  await run(); r = await capOf('01_');
  ok(r === STAND + 'Be brief.\n\nTags for this image: mychar, red dress | User: Caption 01_jagged; it now says (none). | pictures: 1', 'instructions without {tags} get the tags at their end; {name} and {caption} are filled in too', r);
  await page.keyboard.press('Control+z'); await settle(); await set('acTagsEnd', false); await run(); r = await capOf('01_');
  ok(r.startsWith(STAND + 'Be brief. | User:'), 'unless that is unticked', r.slice(0, 70));
  await page.keyboard.press('Control+z'); await settle(); await set('acTagsEnd', true);
  await page.click('#bAcSysReset'); await settle(); ok(/\{tags\}$/.test(await page.evaluate(() => document.getElementById('acSystem').value)) && await page.evaluate(() => MaskStudio.S.acUser) === 'Write the caption for this image.', 'the usual instructions can be brought back');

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
  ok(await capOf('01_') === 'A woman in a red dress.' && await page.evaluate(() => document.getElementById('acNewSec').hidden && MaskStudio.capNew.size === 0), 'it can be edited there and then used');
  await run(); await page.click('#bAcAdd'); await settle(); r = await capOf('01_');
  ok(r.startsWith('A woman in a red dress. ' + STAND), 'or added to the caption the image has', r.slice(0, 50));
  await page.keyboard.press('Control+z'); await settle(); await run(); await page.click('#bAcDrop'); await settle();
  ok(await capOf('01_') === 'A woman in a red dress.' && await page.evaluate(() => MaskStudio.capNew.size) === 0, 'or thrown away');

  // ---------------- many images
  const N = await page.evaluate(() => MaskStudio.state.entries.length);
  await page.click('#bAcAll'); await settle(); ok(await text('bAcRun') === `Write captions (${N})`, 'with All chosen the button counts the images', await text('bAcRun'));
  await page.route('**/api/caption', async (route) => { await new Promise(f => setTimeout(f, 150)); route.continue(); });
  before = calls; await page.click('#bAcRun'); await page.waitForFunction(() => /^[1-9]\d* of /.test(document.getElementById('acProg').textContent));
  ok(await page.evaluate(() => !!document.querySelector('#acProg progress') && document.getElementById('bAcRun').hidden), 'a run shows its progress and a Stop button');
  await page.click('#bAcStop'); await done(); await settle(); r = await page.evaluate(() => MaskStudio.capNew.size);
  ok(r >= 1 && r < N && /Stopped/.test(await text('toast')), 'Stop ends it after the caption in hand and keeps what was written', r);
  await page.unroute('**/api/caption'); before = calls; await run();
  ok(await page.evaluate(() => MaskStudio.capNew.size) === N && calls - before === N - r, 'running again writes only for the images still without one', [calls - before, N - r]);
  ok(await text('bAcAllUse') === `Apply all ${N}` && await capOf('02_') === 'Old caption.', 'they wait until applied', await text('bAcAllUse'));
  await page.click('#bAcAllUse'); r = await yes();
  ok(new RegExp(`change ${N} images`).test(r) && (await capOf('02_')).startsWith(STAND) && (await capOf('03_')).startsWith(STAND) && await page.evaluate(() => MaskStudio.capNew.size) === 0, 'Apply all asks first and then fills every image', r.slice(0, 80));
  await page.keyboard.press('Control+z'); await settle(); ok(await capOf('02_') === 'Old caption.' && await capOf('03_') === '', 'one Undo takes the whole run back');
  await set('acReview', false); await set('acSave', true); await set('acHave', 'skip'); before = calls; await run();
  ok(calls - before === N - 2 && read('03_bigger.caption').startsWith(STAND) && read('02_same_shape.caption') === 'Old caption.' && read('01_jagged.caption') === null, 'without Review, and with “Save each”, every caption is written to disk as it arrives; captioned images are passed over', calls - before);
  ok(/saved/.test(await text('toast')) && await page.evaluate(() => MaskStudio.state.entries.filter(e => e.rel.startsWith('03_')).every(e => { const t = MaskStudio.texts.get(e.rel).caption; return t.text === t.saved; })), 'and those images are no longer unsaved');
  await set('acSave', false);

  // ---------------- somewhere that is not this computer
  await page.click('#bAcSetup'); await page.waitForTimeout(400); p = await use({ cnUrl: 'http://captions.example.invalid:9' });
  ok(await page.evaluate(() => !document.getElementById('cnRemote').hidden) && /images, their tags and your instructions will be sent/.test(await text('cnRemote')), 'an address elsewhere is marked as such in the panel');
  await page.evaluate(() => { MaskStudio.cnForce({ ready: true }); }); await page.keyboard.press('Escape'); await settle(); await page.click('#bAcImage'); await settle(); await set('acHave', 'replace');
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
  await page.keyboard.press('Escape'); await settle(); await goto(3); before = calls; await run(); r = await capOf('03_');
  ok(calls - before === 1 && r.startsWith(STAND) && /pictures: 1$/.test(r), 'captions then come from the helper process that holds the model', r.slice(0, 40));

  // ---------------- descriptions and layout
  await page.click('#bSettings'); await settle(); await page.click('#bCapSetup'); await page.waitForTimeout(400); ok((await panel()).open, 'Settings leads to the same panel'); await page.keyboard.press('Escape'); await settle();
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
