// SPDX-License-Identifier: MIT
// SAM set-up: an existing installation's folder, a model file given by itself, and Datasetup's own set-up.
// The server runs with --test-sam: no PyTorch is needed, the worker answers with fixed shapes, and the "own set-up"
// only goes through the motions. Its files live in tests/samdata (DATASETUP_DATA), not in the repository folder.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const DATA = path.join(__dirname, 'samdata'), MODEL = 'sam3.1_multiplex_fp16.safetensors';
const mk = (...p) => { const d = path.join(DATA, ...p); fs.mkdirSync(d, { recursive: true }); return d; };
// three pretend programs: complete, without a Python, without a model
const py = require('child_process').execSync('python3 -c "import sys; print(sys.executable)"').toString().trim();
const comfy = mk('ComfyUI'); mk('ComfyUI', 'venv', 'bin'); fs.symlinkSync(py, path.join(comfy, 'venv', 'bin', 'python'));
fs.writeFileSync(path.join(mk('ComfyUI', 'models', 'checkpoints'), MODEL), ''); fs.writeFileSync(path.join(comfy, 'models', 'checkpoints', 'sam3_old.safetensors'), '');
const noPy = mk('NoPython'); fs.writeFileSync(path.join(mk('NoPython', 'models'), MODEL), '');
const noModel = mk('NoModel'); mk('NoModel', '.venv', 'bin'); fs.symlinkSync(py, path.join(noModel, '.venv', 'bin', 'python'));
const loose = path.join(mk('elsewhere'), 'my_sam3.1.safetensors'); fs.writeFileSync(loose, '');

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1800, height: 1000 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  const load = async () => { await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); };
  await load();
  const idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const scr = (x, y) => page.evaluate(([x, y]) => { const r = document.getElementById('view').getBoundingClientRect(), v = Datasetup.view; return [r.left + v.ox + x * v.scale, r.top + v.oy + y * v.scale]; }, [x, y]);
  const count = () => page.evaluate(() => Datasetup.doc.mask.reduce((a, v) => a + (v >= 128 ? 1 : 0), 0));
  const click = async (x, y) => { const [sx, sy] = await scr(x, y); await page.mouse.click(sx, sy); await idle(); await page.waitForTimeout(150); };
  const panel = () => page.evaluate(() => ({ open: !document.getElementById('popSam').hidden, state: document.getElementById('samSetupState').textContent, ok: !!document.querySelector('#samSetupState .dot.ok'),
    problems: document.getElementById('samProblems').textContent, job: document.getElementById('samJob').hidden ? '' : document.getElementById('samJob').textContent, own: document.getElementById('bSamOwn').textContent, folder: document.getElementById('samFolder').value }));
  const use = async (folder, model) => { await page.fill('#samFolder', folder); await page.fill('#samModel', model || ''); await page.click('#bSamUse'); await idle(); await page.waitForTimeout(200); return panel(); };
  const ready = () => page.evaluate(() => window.MS_SERVER.sam);

  // ---------------- nothing set up yet
  ok(await ready() === false, 'a fresh server says SAM is not set up');
  await page.keyboard.press('s'); await page.waitForTimeout(400);
  let p = await panel();
  ok(p.open && /not set up/i.test(p.state), 'choosing the SAM tool for the first time opens the set-up panel', p.state);
  const words = await page.evaluate(() => document.getElementById('popSam').textContent);
  ok(/top folder of a program that already runs SAM 3\.1/.test(words) && /venv/.test(words) && /python_embeded/.test(words) && /Or let Datasetup set it up/.test(words), 'the panel explains which folder to give, and offers its own set-up second');
  await page.keyboard.press('Escape');
  const before = await count();
  await click(60, 60); await page.waitForTimeout(300);
  p = await panel();
  ok(await count() === before && p.open, 'a SAM click without set-up changes nothing and opens the panel');

  // ---------------- existing installations
  p = await use(noPy);
  ok(!p.ok && /No Python was found/.test(p.problems) && await ready() === false, 'a folder without a Python environment is explained', p.problems);
  p = await use(noModel);
  ok(!p.ok && /No SAM 3\.1 model file was found/.test(p.problems), 'a folder without a model file is explained', p.problems);
  p = await use(path.join(DATA, 'does_not_exist'));
  ok(!p.ok && /does not exist/.test(p.problems), 'a folder that does not exist is explained', p.problems);
  p = await use(noModel, loose);
  ok(p.ok && /my_sam3\.1\.safetensors/.test(p.state), 'a program folder plus a model file given by itself works', p.state);
  p = await use(comfy);
  ok(p.ok && new RegExp(MODEL.replace(/\./g, '\\.')).test(p.state) && !/sam3_old/.test(p.state) && await ready() === true, 'a complete program folder is ready, and its SAM 3.1 file is preferred over an older one', p.state);
  const saved = JSON.parse(fs.readFileSync(path.join(DATA, 'local_sam.json')));
  ok(saved.folder === comfy && saved.model === '', 'the choice is remembered in local_sam.json', saved);
  await page.keyboard.press('Escape');
  await click(60, 60);
  const after = await count();
  ok(after > before, 'SAM click now works, through the worker started with that program’s Python', [before, after]);
  await page.keyboard.press('Control+z');
  await load();
  ok(await ready() === true, 'after a reload the page knows SAM is ready');
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('bSamSetup')); await page.click('#bSamSetup'); await page.waitForTimeout(500);
  p = await panel();
  ok(p.open && p.ok && p.folder === comfy, 'Settings > Set up SAM shows the remembered folder', p.folder);

  // ---------------- Datasetup's own set-up
  p = await use('', '');
  ok(!p.ok && await ready() === false, 'clearing the folder turns SAM off again', p.state);
  p = await use(comfy);                                   // an installation is in use when the own set-up is asked for
  await page.click('#bSamOwn');
  const q = await page.evaluate(() => document.getElementById('dlgText').textContent);
  const lic = await page.evaluate(() => ({ link: (document.querySelector('#dlgText a') || {}).href || '', button: document.querySelector('#dlgBtns button[data-value="yes"]').textContent }));
  await page.click('#dlgBtns button[data-value="yes"]'); await page.waitForTimeout(300);
  await page.click('#bSamCancel'); await page.waitForFunction(() => /Stopped: Cancelled/.test(document.getElementById('samJob').textContent), null, { timeout: 8000 }).catch(() => {});
  p = await panel();
  ok(/SAM License/.test(q) && /not an open-source licence/.test(q) && /military/.test(q) && /facebookresearch\/sam3\/blob\/main\/LICENSE$/.test(lic.link) && lic.button === 'Accept and set it up', 'before downloading the model, the confirmation names the SAM License, its restrictions and a link to it', lic);
  ok(/internet connection/.test(q) && /instead of .*ComfyUI/.test(q) && /Cancelled/.test(p.job) && p.ok && p.folder === comfy, 'the own set-up asks first and says it will replace the installation in use; cancelled, that installation stays in use', [q, p.job]);
  await page.click('#bSamOwn'); await page.click('#dlgBtns button[data-value="yes"]');
  await page.waitForFunction(() => /Installing|Downloading|Making/.test(document.getElementById('samJob').textContent), null, { timeout: 5000 }).catch(() => {});
  const mid = await panel();
  await page.waitForFunction(() => /Done/.test(document.getElementById('samJob').textContent), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
  p = await panel();
  ok(/Installing|Downloading|Making/.test(mid.job) && /Done/.test(p.job) && p.ok && /Datasetup’s own/.test(p.state) && p.folder === '' && await ready() === true, 'the own set-up shows its progress, and SAM then runs from it although an installation had been in use', [mid.job, p.state, p.folder]);
  ok(/in use/.test(p.own) && await page.evaluate(() => document.getElementById('bSamOwn').disabled), 'the button then says the own set-up is in use', p.own);
  await page.keyboard.press('Escape'); await page.keyboard.press('s');
  const b2 = await count(); await click(60, 60);
  ok(await count() > b2, 'SAM click works with Datasetup’s own set-up');
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('bSamSetup')); await page.click('#bSamSetup'); await page.waitForTimeout(400);
  p = await use(comfy);
  ok(p.ok && !/Datasetup’s own/.test(p.state), 'an existing installation, once given, is used in preference to the own set-up', p.state);
  await page.click('#bSamOwn'); const q2 = await page.evaluate(() => document.getElementById('dlgText').textContent);
  await page.click('#dlgBtns button[data-value="yes"]'); await page.waitForFunction(() => /Datasetup’s own/.test(document.getElementById('samSetupState').textContent), null, { timeout: 8000 }).catch(() => {});
  p = await panel();
  ok(/^Switch SAM/.test(q2) && /Use Datasetup/.test((await use(comfy)).own) , 'with the own set-up already made, its button offers to switch back to it', q2);
  await page.click('#bSamOwn'); await page.click('#dlgBtns button[data-value="yes"]'); await page.waitForFunction(() => /Datasetup’s own/.test(document.getElementById('samSetupState').textContent), null, { timeout: 8000 }).catch(() => {});
  p = await panel();
  ok(p.ok && /Datasetup’s own/.test(p.state) && p.folder === '', 'and switching needs no download: SAM runs from the own set-up at once', p.state);
  p = await use(comfy);

  // ---------------- removing the own set-up frees the disk and leaves a named installation alone
  const own = () => [fs.existsSync(path.join(DATA, 'sam_env')), fs.existsSync(path.join(DATA, 'models', MODEL))];
  const rm0 = await page.evaluate(() => { const b = document.getElementById('bSamRemove'); return [b.style.display !== 'none', b.textContent]; });
  await page.click('#bSamRemove'); const q3 = await page.evaluate(() => document.getElementById('dlgText').textContent);
  await page.click('#dlgBtns button[data-value="no"]'); const kept = own();
  await page.click('#bSamRemove'); await page.click('#dlgBtns button[data-value="yes"]'); await idle(); await page.waitForTimeout(300);
  p = await panel();
  const rm1 = await page.evaluate(() => [document.getElementById('bSamRemove').style.display, document.getElementById('bSamOwn').textContent]);
  ok(rm0[0] && /Remove Datasetup/.test(rm0[1]) && /not touched/.test(q3) && kept.join() === 'true,true', 'with an own set-up on disk the panel offers to remove it, says the named installation is not touched, and Cancel keeps it', [rm0, q3]);
  ok(own().join() === 'false,false' && p.ok && p.folder === comfy && rm1[0] === 'none' && rm1[1] === 'Set up inside Datasetup', 'removing it deletes the environment and the model; SAM keeps working from the named installation', [own(), p.state, rm1]);
  await page.keyboard.press('Escape'); await page.keyboard.press('s'); { const b3 = await count(); await click(200, 60); ok(await count() > b3, 'SAM click still works afterwards'); }
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('bSamSetup')); await page.click('#bSamSetup'); await page.waitForTimeout(400);
  await page.click('#bSamOwn'); await page.click('#dlgBtns button[data-value="yes"]');
  await page.waitForFunction(() => /Done/.test(document.getElementById('samJob').textContent), null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(400);
  await page.click('#bSamRemove'); const q4 = await page.evaluate(() => document.getElementById('dlgText').textContent);
  await page.click('#dlgBtns button[data-value="yes"]'); await idle(); await page.waitForTimeout(300);
  p = await panel();
  ok(/SAM will stop working/.test(q4) && !p.ok && own().join() === 'false,false' && await ready() === false, 'removing the own set-up while SAM runs from it warns first, and SAM is then not set up', [q4, p.state]);
  p = await use(comfy);

  // ---------------- the rest
  const tips = await page.evaluate(() => ['bSamSetup', 'bSamUse', 'bSamOwn', 'bSamRemove', 'bSamBrowse', 'bSamModelBrowse', 'samFolder', 'samModel'].filter(id => !document.getElementById(id).title));
  ok(tips.length === 0, 'every control of the panel has a description', tips);
  const st = await page.evaluate(async () => [(await fetch('/api/sam')).status, (await fetch('/api/sam/use?folder=x', { method: 'POST' })).status, (await fetch('/api/sam/setup', { method: 'POST' })).status, (await fetch('/api/sam/remove', { method: 'POST' })).status]);
  ok(st.join() === '403,403,403,403', 'the set-up routes need the page token', st);
  await page.screenshot({ path: 'shot_sam.png' });
  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
