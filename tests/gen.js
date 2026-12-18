// SPDX-License-Identifier: MIT
// Generating in a marked place through ComfyUI. A small stand-in for ComfyUI runs here: it takes uploads and a
// workflow on the routes ComfyUI documents, and answers with a plain magenta picture.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/', has = (n) => fs.existsSync(D + n);
cp.execSync(`python3 -c "from PIL import Image; Image.new('RGB', (300, 300), (255, 0, 255)).save('gen_out.png')"`);
const px = (file, x, y) => JSON.parse(cp.execSync(`python3 -c "import sys, json; from PIL import Image; im = Image.open(sys.argv[1]); print(json.dumps([im.format, list(im.size), list(im.convert('RGB').getpixel((int(sys.argv[2]), int(sys.argv[3]))))]))" "${file}" ${x} ${y}`).toString());
const SEEN = { uploads: {}, prompts: [], interrupts: 0, polls: 0, slow: false };
const fake = http.createServer((req, res) => {
  const chunks = []; req.on('data', c => chunks.push(c)); req.on('end', () => {
    const body = Buffer.concat(chunks), u = new URL(req.url, 'http://x'), json = (o, code) => { res.writeHead(code || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (u.pathname === '/system_stats') return json({ system: { comfyui_version: '0.9-test' } });
    if (u.pathname === '/upload/image') {
      const head = body.slice(0, 600).toString('latin1'), name = /filename="([^"]+)"/.exec(body.toString('latin1'))[1], start = body.indexOf('\r\n\r\n', body.indexOf('filename="')) + 4, bnd = '--' + /boundary=(.+)$/.exec(req.headers['content-type'])[1];
      SEEN.uploads[name] = body.slice(start, body.lastIndexOf('\r\n' + bnd)); SEEN.form = head;
      return json({ name, subfolder: '', type: 'input' });
    }
    if (u.pathname === '/prompt') {
      const p = JSON.parse(body.toString()); SEEN.prompts.push(p); SEEN.polls = 0;
      if (/fail/.test(JSON.stringify(p.prompt))) return json({ error: { type: 'prompt_outputs_failed_validation', message: 'Prompt outputs failed validation' }, node_errors: { 3: { class_type: 'KSampler', errors: [{ message: 'Value not in list', details: 'sampler_name' }] } } }, 400);
      return json({ prompt_id: 'p' + SEEN.prompts.length, number: 1 });
    }
    if (u.pathname.startsWith('/history/')) {
      const id = u.pathname.split('/')[2]; SEEN.polls++;
      if (SEEN.slow || SEEN.polls < 3) return json({});
      return json({ [id]: { status: { status_str: 'success', completed: true }, outputs: { 9: { images: [{ filename: 'out.png', subfolder: '', type: 'output' }] }, 8: { images: [{ filename: 'other.png', subfolder: '', type: 'temp' }] } } } });
    }
    if (u.pathname === '/view') { SEEN.view = u.searchParams.get('filename'); res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(fs.readFileSync('gen_out.png')); }
    if (u.pathname.startsWith('/object_info/')) { const cls = decodeURIComponent(u.pathname.split('/')[2]); SEEN.info = (SEEN.info || 0) + 1; if (/^LanPaint/.test(cls) && !SEEN.lanpaint) return json({});
      return json({ [cls]: { input: { required: cls === 'KSampler' ? { sampler_name: [['euler', 'dpmpp_2m', 'er_sde'], {}], scheduler: ['COMBO', { options: ['simple', 'karras'] }] } : cls === 'CheckpointLoaderSimple' ? { ckpt_name: [['mine_xl.safetensors', 'other.safetensors', 'x.safetensors'], {}] } : {} } } }); }
    if (u.pathname === '/interrupt') { SEEN.interrupts++; return json({}); }
    json({});
  });
});
// workflows with nothing renamed: one Load Image node whose picture and mask are both used; and one that also loads a second picture with a mask
const PLAIN = { 1: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'x.safetensors' } }, 2: { class_type: 'LoadImage', inputs: { image: 'a.png' }, _meta: { title: 'Load Image' } },
  3: { class_type: 'CLIPTextEncode', inputs: { text: 'old positive', clip: ['1', 1] } }, 4: { class_type: 'CLIPTextEncode', inputs: { text: 'old negative', clip: ['1', 1] } },
  5: { class_type: 'InpaintModelConditioning', inputs: { positive: ['3', 0], negative: ['4', 0], vae: ['1', 2], pixels: ['2', 0], mask: ['2', 1] } },
  6: { class_type: 'KSampler', inputs: { seed: 5, steps: 20, sampler_name: 'euler', positive: ['5', 0], negative: ['5', 1], latent_image: ['5', 2], model: ['1', 0] } },
  7: { class_type: 'VAEDecode', inputs: { samples: ['6', 0], vae: ['1', 2] } }, 9: { class_type: 'SaveImage', inputs: { images: ['7', 0], filename_prefix: 'o' } } };
const TWO = Object.assign(JSON.parse(JSON.stringify(PLAIN)), { 20: { class_type: 'LoadImage', inputs: { image: 'ref.png' }, _meta: { title: 'Reference' } }, 21: { class_type: 'SomethingElse', inputs: { image: ['20', 0], mask: ['20', 1] } } });
const WF = { 1: { class_type: 'LoadImage', inputs: { image: 'example.png' }, _meta: { title: 'MS image' } }, 2: { class_type: 'LoadImageMask', inputs: { image: 'example.png', channel: 'red' }, _meta: { title: 'ms mask (the area)' } },
  3: { class_type: 'KSampler', inputs: { seed: 7, steps: 20, model: ['4', 0] }, _meta: { title: 'MS seed' } }, 6: { class_type: 'CLIPTextEncode', inputs: { text: 'old prompt', clip: ['4', 1] }, _meta: { title: 'MS prompt' } },
  7: { class_type: 'CLIPTextEncode', inputs: { text: 'old negative', clip: ['4', 1] }, _meta: { title: 'CLIP Text Encode (Negative)' } }, 9: { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: 'x' }, _meta: { title: 'MS result' } }, 8: { class_type: 'PreviewImage', inputs: {}, _meta: { title: 'Preview' } } };
(async () => {
  await new Promise(f => fake.listen(0, '127.0.0.1', f)); const port = fake.address().port;
  const wfGood = path.join(__dirname, 'gen_wf.json'), wfSaved = path.join(__dirname, 'gen_wf_saved.json'), wfBare = path.join(__dirname, 'gen_wf_bare.json');
  const wfPlain = path.join(__dirname, 'gen_wf_plain.json'), wfTwo = path.join(__dirname, 'gen_wf_two.json'); fs.writeFileSync(wfPlain, JSON.stringify(PLAIN)); fs.writeFileSync(wfTwo, JSON.stringify(TWO));
  fs.writeFileSync(wfGood, JSON.stringify(WF)); fs.writeFileSync(wfSaved, JSON.stringify({ nodes: [], links: [] })); fs.writeFileSync(wfBare, JSON.stringify({ 1: { class_type: 'LoadImage', inputs: {}, _meta: { title: 'Load Image' } } }));
  fs.copyFileSync(D + '01_jagged.png', 'gen_before.png');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1700, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const settle = () => page.waitForTimeout(220), idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const scr = (x, y) => page.evaluate(([x, y]) => { const r = document.getElementById('view').getBoundingClientRect(), v = Datasetup.view; return [r.left + v.ox + x * v.scale, r.top + v.oy + y * v.scale]; }, [x, y]);
  const drag = async (a, b) => { let [x, y] = await scr(...a); await page.mouse.move(x, y); await page.mouse.down(); [x, y] = await scr(...b); await page.mouse.move(x, y, { steps: 8 }); await page.mouse.up(); await settle(); };
  const text = (id) => page.evaluate(i => document.getElementById(i).textContent, id);
  const check = async (url, file) => { await page.fill('#gnUrl', url); await page.fill('#gnFile', file); await page.click('#bGnUse'); await idle(); await settle(); return [await text('gnState'), await text('gnProblems')]; };
  const roles = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#gnRoles select')].map(s => [s.dataset.role, [s.options[s.selectedIndex].text, s.value, s.options.length]])));
  const finished = () => page.waitForFunction(() => document.getElementById('genBar').hidden, null, { timeout: 30000 });
  let r;

  // ---------------- setting it up
  await page.keyboard.press('i'); await settle(); await page.click('#bInpGen'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => !document.getElementById('popGen').hidden) && /Give the workflow file/.test(await text('gnProblems')), 'Generate opens a panel that says what is still needed', await text('gnProblems'));
  ok(/Nothing needs renaming/.test(await text('popGen')) && !/MS image/.test(await text('popGen')) && /Export \(API\)/.test(await text('popGen')) && /your own ComfyUI/.test(await text('popGen')), 'and explains how to prepare the workflow');
  r = await check('http://127.0.0.1:9', wfGood); ok(/could not be reached/.test(r[1]), 'an address where nothing answers is reported', r[1]);
  r = await check(`127.0.0.1:${port}`, wfSaved); ok(/not one exported for the API/.test(r[1]), 'a workflow saved the ordinary way is recognised and refused, with what to do', r[1]);
  r = await check(`127.0.0.1:${port}`, wfBare); ok(/reads no mask/.test(r[1]) && !/titled/.test(r[1]), 'a workflow that reads no mask says so, and asks for no renaming', r[1]);
  r = await check(`127.0.0.1:${port}`, wfGood);
  ok(/ComfyUI answers \(version 0\.9-test\)/.test(r[0]) && /The workflow has 7 nodes\./.test(r[0]) && r[1] === '', 'with ComfyUI answering and the nodes found, it is ready', r[0]);
  r = await roles(); ok(/MS image \(#1\)/.test(r.image[0]) && /ms mask/.test(r.mask[0]) && /MS prompt \(#6\)/.test(r.prompt[0]) && /MS seed \(#3\)/.test(r.seed[0]) && /MS result \(#9\)/.test(r.result[0]) && /none found/.test(r.negative[0]), 'nodes titled the old way are still taken, and “Which node gets what” names each', r);
  ok(JSON.parse(fs.readFileSync('samdata/local_comfy.json', 'utf8')).workflow === wfGood, 'the address and the workflow are remembered beside the server');
  r = await page.evaluate(() => { const p = document.getElementById('popGen'), pr = p.getBoundingClientRect(), out = []; for (const el of p.querySelectorAll('button, input, textarea, div, h3')) { if (!el.offsetParent) continue; if (el.getBoundingClientRect().right > pr.right + 1 || (!/INPUT|TEXTAREA/.test(el.tagName) && el.scrollWidth > el.clientWidth + 1)) out.push(el.id || el.textContent.slice(0, 30)); } return out; }); ok(r.length === 0, 'nothing in the panel overflows it', r);

  // ---------------- generating
  await page.keyboard.press('Escape'); await settle(); await page.evaluate(() => { Datasetup.setSetting('inpSize', 30); Datasetup.setSetting('gnCrop', false); }); await drag([120, 120], [220, 120]);
  await page.click('#bInpGen'); await settle(); await page.fill('#gnPrompt', 'a plain wall'); await page.evaluate(() => document.getElementById('gnPrompt').dispatchEvent(new Event('change')));
  await page.click('#bGnGo'); await page.waitForFunction(() => !document.getElementById('genBar').hidden); ok(await page.evaluate(() => document.getElementById('popGen').hidden && !document.getElementById('bGenStop').hidden), 'Generate closes the panel and shows a bar with a Stop button while ComfyUI works');
  await finished(); await settle();
  const names = Object.keys(SEEN.uploads), img = names.find(n => /datasetup_image_/.test(n)), msk = names.find(n => /datasetup_mask_/.test(n));
  ok(names.length === 2 && /\.png$/.test(img) && SEEN.uploads[img].equals(fs.readFileSync('gen_before.png')) && /name="type"\r\n\r\ninput/.test(SEEN.form), 'with “only the area around the marks” unticked, the image file itself was uploaded to ComfyUI’s input folder', names);
  fs.writeFileSync('gen_mask.png', SEEN.uploads[msk]); r = JSON.parse(cp.execSync(`python3 -c "import json; from PIL import Image; m = Image.open('gen_mask.png'); print(json.dumps([m.mode, list(m.size), list(m.getpixel((170, 120))), list(m.getpixel((10, 10)))]))"`).toString());
  ok(r[0] === 'RGBA' && r[1].join() === '600,600' && r[2].join() === '255,255,255,0' && r[3].join() === '0,0,0,255', 'the mask is white and see-through where to fill, black and solid elsewhere', r);
  const sent = SEEN.prompts[0].prompt;
  ok(sent[1].inputs.image === img && sent[2].inputs.image === msk && sent[2].inputs.channel === 'red' && sent[6].inputs.text === 'a plain wall' && sent[7].inputs.text === 'old negative' && sent[3].inputs.seed !== 7 && sent[3].inputs.steps === 20 && !!SEEN.prompts[0].client_id, 'the workflow went out with the picture, the mask, the prompt and a new seed in the titled nodes, and nothing else changed', [sent[6].inputs, sent[3].inputs.seed]);
  ok(SEEN.view === 'out.png' && await page.evaluate(() => !document.getElementById('inpBar').hidden && Datasetup.inpPending.n === 1) && fs.readFileSync(D + '01_jagged.png').equals(fs.readFileSync('gen_before.png')), 'the picture of the node titled MS result came back and waits to be kept; nothing is written');
  await page.click('#bInpKeep'); await page.waitForFunction(() => !document.getElementById('dlg').hidden); await page.click('#dlgBtns .primary'); await idle(); await settle();
  r = [px(D + '01_jagged.png', 170, 120), px(D + '01_jagged.png', 400, 400), px('gen_before.png', 400, 400)];
  ok(r[0][0] === 'PNG' && r[0][1].join() === '600,600' && r[0][2].join() === '255,0,255' && r[1][2].join() === r[2][2].join() && has('backups/01_jagged.png'), 'kept: the marked place is ComfyUI’s, brought to the image’s size, and the rest is the image as it was', r);

  // ---------------- only the area around the marks
  await page.evaluate(() => { Datasetup.setSetting('gnCrop', true); Datasetup.setSetting('gnLeast', 0); }); await drag([400, 420], [460, 420]); await page.click('#bInpGen'); await settle(); SEEN.uploads = {}; await page.click('#bGnGo'); await finished(); await settle();
  { const up = Object.keys(SEEN.uploads), im = up.find(n => /datasetup_image_/.test(n)), mk = up.find(n => /datasetup_mask_/.test(n)); fs.writeFileSync('gen_part.png', SEEN.uploads[im]); fs.writeFileSync('gen_partmask.png', SEEN.uploads[mk]);
    r = JSON.parse(cp.execSync(`python3 -c "import json; from PIL import Image; a = Image.open('gen_part.png').convert('RGB'); m = Image.open('gen_partmask.png'); f = Image.open('${D}01_jagged.png').convert('RGB'); print(json.dumps([list(a.size), list(m.size), list(a.getpixel((10, 10))) == list(f.getpixel((235, 255))), list(m.getpixel((195, 175))), list(m.getpixel((5, 5)))]))"`).toString());
    ok(/\.png$/.test(im) && r[0].join() === '375,350' && r[1].join() === '375,350' && r[2] && r[3].join() === '255,255,255,0' && r[4].join() === '0,0,0,255', 'ticked, ComfyUI gets only the part around the marks with 160 pixels on each side (less at the image’s edge), and the mask of that part', r);
    ok(/ComfyUI was sent 375 x 350 pixels of the image and worked on them at 300 x 300/.test(await text('toast')), 'and a line says how much was sent and at what size ComfyUI worked on it', await text('toast'));
    await page.click('#bInpKeep'); await page.waitForFunction(() => !document.getElementById('dlg').hidden); await page.click('#dlgBtns .primary'); await idle(); await settle();
    r = [px(D + '01_jagged.png', 430, 420), px(D + '01_jagged.png', 300, 300), px('gen_before.png', 300, 300), px(D + '01_jagged.png', 170, 120)];
    ok(r[0][1].join() === '600,600' && r[0][2].join() === '255,0,255' && r[1][2].join() === r[2][2].join() && r[3][2].join() === '255,0,255', 'the result is put back where the part was: the marked place is ComfyUI’s, and the rest of the image, inside the part and outside it, is as it was', r); }

  { const py = "import sys, io, importlib.util; sys.argv=['x']; s=importlib.util.spec_from_file_location('w','../datasetup_tag_worker.py'); w=importlib.util.module_from_spec(s)\ntry: s.loader.exec_module(w)\nexcept SystemExit: pass\nfrom PIL import Image, ImageDraw\ndef png(i):\n b=io.BytesIO(); i.save(b,'PNG'); return b.getvalue()\nout=[]\nfor W,H,box in [(2400,1600,(1000,600,1300,800)),(3000,2000,(100,900,2900,1000)),(4000,3000,(3900,2900,3990,2990))]:\n m=Image.new('RGBA',(W,H),(0,0,0,255)); ImageDraw.Draw(m).rectangle(box,fill=(255,255,255,0)); o=w.cut(png(Image.new('RGB',(W,H))),png(m),16,1024); out.append([int.from_bytes(o[i:i+4],'big') for i in (0,4,8,12)])\nprint(out)";
    fs.writeFileSync('gen_cut.py', py.replace(/\\n/g, '\n')); const got = JSON.parse(cp.execSync('python3 gen_cut.py').toString());
    ok(got[0][2] * got[0][3] >= 1000 * 1000 && got[0][2] / got[0][3] < 2 && got[0][0] <= 984 && got[0][0] + got[0][2] >= 1316, 'a small marked place is sent with about a megapixel around it, so the workflow has nothing to enlarge', got[0]);
    ok(got[1][2] / got[1][3] <= 2.01 && got[1][2] / got[1][3] > 1.9 && got[1][0] <= 84 && got[1][0] + got[1][2] >= 2916, 'a long thin strip is sent no more than twice as long as it is high', got[1]);
    ok(got[2].join() === '2976,1976,1024,1024', 'near a corner the part is moved inside the image, not cut short', got[2]); }

  // ---------------- the whole picture, errors, stopping
  await page.evaluate(() => { Datasetup.setSetting('gnBlend', false); Datasetup.setSetting('gnLeast', 1024); }); await drag([120, 300], [220, 300]); await page.click('#bInpGen'); await settle(); await page.click('#bGnGo'); await finished(); await settle();
  ok(/is 300 x 300 and the image is 600 x 600/.test(await text('toast')) && await page.evaluate(() => Datasetup.inpPending === null), 'with “only the marked place” unticked, a picture of another size is refused with the reason', await text('toast'));
  await page.evaluate(() => Datasetup.setSetting('gnBlend', true)); await page.click('#bInpGen'); await settle(); await page.fill('#gnPrompt', 'fail'); await page.evaluate(() => document.getElementById('gnPrompt').dispatchEvent(new Event('change'))); await page.click('#bGnGo'); await finished(); await settle();
  ok(/ComfyUI answered 400/.test(await text('toast')) && /node 3 \(KSampler\): Value not in list sampler_name/.test(await text('toast')), 'what ComfyUI objects to in the workflow is passed on', await text('toast'));
  SEEN.slow = true; await page.click('#bInpGen'); await settle(); await page.fill('#gnPrompt', 'a wall'); await page.evaluate(() => document.getElementById('gnPrompt').dispatchEvent(new Event('change'))); await page.click('#bGnGo');
  await page.waitForFunction(() => /working|queued/i.test(document.getElementById('genSay').textContent), null, { timeout: 15000 }); r = await text('genSay');
  await page.click('#bGenStop'); await finished(); await settle(); SEEN.slow = false;
  ok(/\d+ s$/.test(r) && SEEN.interrupts === 1 && /Stopped\. Nothing was changed/.test(await text('toast')) && await page.evaluate(() => Datasetup.inpPending === null), 'the bar says what ComfyUI is doing and for how long; Stop interrupts it and changes nothing', r);
  // ---------------- a workflow with nothing renamed
  await page.click('#bInpGen'); await settle(); r = await check(`127.0.0.1:${port}`, wfPlain); const found = await roles();
  ok(r[1] === '' && /Load Image \(#2\)/.test(found.image[0]) && /Load Image \(#2\)/.test(found.mask[0]) && /\(#3\)/.test(found.prompt[0]) && /\(#4\)/.test(found.negative[0]) && /\(#6\)/.test(found.seed[0]) && /last picture/.test(found.result[0]) && await page.evaluate(() => !document.getElementById('gnRoles').open),
    'an ordinary inpainting workflow is ready as exported: the picture, its mask, both prompts behind the sampler and the seed are found', [r, found]);
  await page.fill('#gnPrompt', 'a plain wall'); await page.fill('#gnNeg', 'blurry'); await page.evaluate(() => { for (const id of ['gnPrompt', 'gnNeg']) document.getElementById(id).dispatchEvent(new Event('change')); });
  SEEN.uploads = {}; await page.click('#bGnGo'); await finished(); await settle();
  { const s2 = SEEN.prompts[SEEN.prompts.length - 1].prompt, up = Object.keys(SEEN.uploads), im = up.find(n => /datasetup_image_/.test(n)), mk = up.find(n => /datasetup_mask_/.test(n)), add = s2.datasetup_mask;
    ok(s2[2].inputs.image === im && add && add.class_type === 'LoadImageMask' && add.inputs.image === mk && add.inputs.channel === 'red' && s2[5].inputs.mask.join() === 'datasetup_mask,0' && s2[5].inputs.pixels.join() === '2,0',
      'the picture goes into its Load Image node, and what read that node’s mask reads Datasetup’s mask from an added node', [s2[5].inputs, add]);
    ok(s2[3].inputs.text === 'a plain wall' && s2[4].inputs.text === 'blurry' && s2[6].inputs.seed !== 5 && s2[6].inputs.sampler_name === 'euler', 'the prompt, the negative prompt and a new seed are in place, and nothing else changed', [s2[3].inputs.text, s2[4].inputs.text]); }
  await page.click('#bInpDiscard'); await settle(); await drag([120, 300], [220, 300]);
  await page.click('#bInpGen'); await settle(); await page.click('#gnRoles summary'); await settle(); await page.selectOption('#gnR_negative', '-'); await page.waitForTimeout(300); await page.selectOption('#gnR_seed', '-'); await page.waitForTimeout(400); r = await roles();
  ok(r.negative[1] === '-' && r.seed[1] === '-' && JSON.parse(fs.readFileSync('samdata/local_comfy.json', 'utf8')).roles.seed === '-', 'a choice made in the list is kept with the workflow', r);
  SEEN.uploads = {}; await page.click('#bGnGo'); await finished(); await settle();
  { const s3 = SEEN.prompts[SEEN.prompts.length - 1].prompt; ok(s3[4].inputs.text === 'old negative' && s3[6].inputs.seed === 5 && s3[3].inputs.text === 'a plain wall', 'set to leave them, the negative prompt and the seed go out as exported', [s3[4].inputs.text, s3[6].inputs.seed]); }
  await page.click('#bInpDiscard'); await settle();
  await page.click('#bInpGen'); await settle(); r = await check(`127.0.0.1:${port}`, wfTwo);
  ok(/more than one picture/.test(r[1]) && /Not ready/.test(r[0]) && await page.evaluate(() => document.getElementById('gnRoles').open) && (await roles()).seed[1] === '', 'a workflow that loads two pictures with masks asks which is which, opens the list, and starts from no choices', r[1]);
  await page.selectOption('#gnR_image', '2'); await page.waitForTimeout(400); r = [await text('gnState'), await text('gnProblems'), await roles()];
  ok(/The workflow has 10 nodes/.test(r[0]) && r[1] === '' && r[2].image[1] === '2' && /Load Image \(#2\)/.test(r[2].mask[0]), 'choosing the picture’s node settles it: its own mask is taken, and the workflow is ready', r);
  r = await page.evaluate(() => [...document.querySelectorAll('#gnRoles select')].filter(s => !(s.title || s.closest('label').title)).map(s => s.id)); ok(r.length === 0, 'each of those lists has a description', r);
  // ---------------- a workflow that comes with Datasetup, its model files, the sampler's values and the seed
  await page.selectOption('#gnPreset', 'sdxl'); await idle(); await page.waitForTimeout(500); r = [await text('gnState'), await text('gnProblems')];
  const set = () => page.evaluate(() => ({ file: document.getElementById('gnFileRow').hidden, open: document.getElementById('gnSet').open, models: [...document.querySelectorAll('#gnModels select')].map(s => [s.options[0].text, s.value, s.options.length, s.classList.contains('bad')]),
    ph: ['steps', 'cfg', 'denoise'].map(k => document.getElementById('gnS_' + k).placeholder), samplers: [...document.getElementById('gnS_sampler_name').options].map(o => o.text), sched: [...document.getElementById('gnS_scheduler').options].map(o => o.value) }));
  let v = await set();
  ok(v.file && /Not ready/.test(r[0]) && /no file named sd_xl_base_1\.0\.safetensors/.test(r[1]) && v.open && v.models.length === 1 && /Not in your ComfyUI: sd_xl_base/.test(v.models[0][0]) && v.models[0][3],
    'choosing the SDXL workflow that comes with Datasetup needs no file; a model file ComfyUI does not have is pointed out, with its list opened', [r, v.models]);
  ok(v.ph.join() === '25,7,0.7' && /As in the workflow: dpmpp_2m/.test(v.samplers[0]) && v.samplers.includes('er_sde') && v.sched.join() === ',simple,karras', 'the sampler’s values show what the workflow has, with ComfyUI’s own lists of samplers and schedulers', [v.ph, v.samplers, v.sched]);
  r = await page.evaluate(() => { const els = [...document.querySelectorAll('#popGen select, #popGen input:not([type=checkbox]), #popGen button')].filter(e => e.offsetParent && !e.closest('.xwrap')), out = [];
    for (const a of els) for (const b of els) { if (a === b) continue; const A = a.getBoundingClientRect(), B = b.getBoundingClientRect(); if (A.left < B.right && B.left < A.right && B.top >= A.top && B.top - A.bottom < 4 && B.top - A.bottom > -A.height) out.push([a.id || a.getAttribute('aria-label'), b.id || b.getAttribute('aria-label'), Math.round(B.top - A.bottom)]); } return out; });
  ok(r.length === 0, 'with the model files listed, no control in the panel touches the one under it', r);
  await page.selectOption('#gnModels select', 'mine_xl.safetensors'); await page.waitForTimeout(500); r = [await text('gnState'), await text('gnProblems')]; ok(r[1] === '' && /ComfyUI answers/.test(r[0]), 'choosing a file ComfyUI has makes it ready', r);
  await page.fill('#gnS_steps', '12'); await page.dispatchEvent('#gnS_steps', 'change'); await page.waitForTimeout(300); await page.fill('#gnS_denoise', '0.55'); await page.dispatchEvent('#gnS_denoise', 'change'); await page.waitForTimeout(300); await page.selectOption('#gnS_sampler_name', 'euler'); await page.waitForTimeout(400);
  await page.selectOption('#gnSeedMode', 'fixed'); await page.fill('#gnSeed', '4242'); await page.dispatchEvent('#gnSeed', 'change'); await settle();
  SEEN.uploads = {}; await page.click('#bGnGo'); await finished(); await settle();
  const last = () => SEEN.prompts[SEEN.prompts.length - 1].prompt, marks = () => page.evaluate(() => Datasetup.doc.inpN);
  { const k = last()[30].inputs, up = Object.keys(SEEN.uploads).find(n => /datasetup_image_/.test(n));
    ok(last()[1].inputs.ckpt_name === 'mine_xl.safetensors' && k.steps === 12 && k.denoise === 0.55 && k.sampler_name === 'euler' && k.cfg === 7 && k.scheduler === 'karras' && k.seed === 4242, 'the chosen file, the values set in the panel and the fixed seed go out; what was left empty stays the workflow’s', k);
    SEEN.first = SEEN.uploads[up]; ok(await marks() > 0 && await page.evaluate(() => !document.getElementById('inpBar').hidden && Datasetup.inpPending.hide === true) && /out of sight/.test(await text('erNote')) && SEEN.first.length > 100, 'after generating, the strokes are kept but not drawn over the result that waits'); }
  await page.click('#bInpGen'); await settle(); await page.selectOption('#gnSeedMode', 'up'); await settle(); SEEN.uploads = {}; await page.click('#bGnGo'); await finished(); await settle();
  { const up = Object.keys(SEEN.uploads).find(n => /datasetup_image_/.test(n));
    ok(last()[30].inputs.seed === 4243 && await page.evaluate(() => Datasetup.S.gnSeed) === 4243 && /\.png$/.test(up) && SEEN.uploads[up].equals(SEEN.first) && await page.evaluate(() => Datasetup.inpPending.n) === 2,
      'another try with the same strokes starts from the same picture again, not from the last result; Increment raised the seed by one and the box shows it', [last()[30].inputs.seed, up]); }
  await page.keyboard.press('Escape'); await settle(); await drag([300, 500], [340, 500]); ok(await page.evaluate(() => Datasetup.inpPending.hide === false), 'adding a stroke brings the strokes back into view');
  await page.click('#bInpGen'); await settle(); await page.selectOption('#gnSeedMode', 'random'); await settle(); SEEN.uploads = {}; await page.click('#bGnGo'); await finished(); await settle();
  { const up = Object.keys(SEEN.uploads).find(n => /datasetup_image_/.test(n)); ok(SEEN.uploads[up].equals(SEEN.first), 'with the strokes changed, the next try still starts from the picture as it was, not from the result that was not kept'); }
  ok(last()[30].inputs.seed !== 4243 && last()[30].inputs.seed === await page.evaluate(() => Datasetup.S.gnSeed), 'Randomize sends a new seed and shows which', last()[30].inputs.seed);
  { const m0 = await marks(); await page.keyboard.press('Control+z'); await settle(); ok(await marks() < m0, 'Undo still works on the strokes while a result waits', [m0, await marks()]); }
  await page.click('#bInpDiscard'); await settle(); await page.click('#bInpGen'); await settle();
  r = await page.evaluate(() => ['gnSeed', 'gnSeedMode', 'gnPreset', 'gnS_steps', 'gnS_cfg', 'gnS_denoise', 'gnS_sampler_name', 'gnS_scheduler'].filter(id => { const el = document.getElementById(id); return !(el.title || (el.closest('label') || {}).title); }).concat([...document.querySelectorAll('#gnModels select')].filter(s => !s.title).map(() => 'model'))); ok(r.length === 0, 'each new control has a description', r);
  { const py = "import sys, importlib.util; sys.argv=['x']; s=importlib.util.spec_from_file_location('ds','../datasetup_server.py'); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); print(m.PICK_FILTERS['workflow'][1], '|', m.PICK_FILTERS['taglist'][1], '|', m.PICK_FILTERS['gguf'][1])";
    const out = cp.execSync(`python3 -c "${py}"`).toString().trim(); ok(out === '*.json | *.csv *.txt | *.gguf', 'the file window for a workflow shows .json files, and each other kind its own', out); }
  await page.selectOption('#gnPreset', 'sdxl_lp'); await idle(); await page.waitForTimeout(500); r = await text('gnProblems');
  ok(/no node called LanPaint_KSampler/.test(r) && /Install LanPaint/.test(r), 'a workflow that needs LanPaint says so when ComfyUI does not have it', r);
  SEEN.lanpaint = true; await page.evaluate(() => { document.getElementById('gnSetup').open = true; }); await page.click('#bGnUse'); await idle(); await page.waitForTimeout(500); r = await text('gnProblems'); ok(!/LanPaint/.test(r), 'and is accepted once it does', r);
  await page.selectOption('#gnPreset', ''); await idle(); await page.waitForTimeout(400);
  r = await check('http://comfy.example.invalid:8188', wfGood); ok(await page.evaluate(() => !document.getElementById('gnRemote').hidden), 'an address elsewhere is marked as such');
  r = await page.evaluate(() => ['bInpGen', 'bGnGo', 'bGnUse', 'bGnFile', 'bGenStop', 'gnUrl', 'gnFile', 'gnPrompt', 'gnNeg'].filter(id => !document.getElementById(id).title).concat([...document.querySelectorAll('#popGen [data-k]')].filter(el => !(el.title || el.closest('label').title)).map(el => el.dataset.k))); ok(r.length === 0, 'every control has a description', r);

  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  fake.close(); await browser.close(); process.exit(fails ? 1 : 0);
})();
