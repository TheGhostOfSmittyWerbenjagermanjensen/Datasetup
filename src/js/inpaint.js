// SPDX-License-Identifier: MIT
/* ============================================================ erasing from the image (inpainting) */
/* Something in the picture itself, such as a watermark or a signature, is marked and filled in by a model
   (LaMa, run by the server's helper). What is marked is either painted with the Inpaint brush, on a layer of its
   own that has nothing to do with the training mask, or, when nothing is painted, the selection. The filled
   picture is first only shown: it can be compared, erased further, and then kept or discarded. Keeping it writes
   name.png in the image's place; the image as it was is kept with the other backups. */
const inpCanvas = document.createElement('canvas');
let inpStroke = null, inpPending = null, erInfo = null, erPoll = 0, erWas = false, inpDirtyDraw = true;
function inpAny(d) { return !!(d && d.inp && d.inpN > 0); }
function inpLayer(d) { if (!d.inp || d.inp.length !== d.w * d.h) { d.inp = new Uint8Array(d.w * d.h); d.inpN = 0; } return d.inp; }
/* Paint one round dab of the Inpaint brush into the layer (or take it out again). */
function inpDab(d, cx, cy, on) {
  const a = inpLayer(d), W = d.w, H = d.h, r = Math.max(0.5, S.inpSize / 2), r2 = r * r, v = on ? 255 : 0;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) { const dy = y + 0.5 - cy, o = y * W; for (let x = x0; x <= x1; x++) { const dx = x + 0.5 - cx; if (dx * dx + dy * dy <= r2 && a[o + x] !== v) { d.inpN += on ? 1 : -1; a[o + x] = v; } } }
  inpDirtyDraw = true;
}
function inpLine(d, x0, y0, x1, y1, on) { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / Math.max(1, S.inpSize / 4))); for (let i = 1; i <= n; i++) inpDab(d, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, on); }
/* Undo and Redo for the strokes: the layer as it was before each stroke or clearing, kept packed. They are apart
   from the mask's history, and are what Undo works on while the Inpaint tool is chosen. */
function inpNote(d, before) {
  const a = inpLayer(d); let same = before.length === a.length; if (same) for (let i = 0; i < a.length; i++) if (a[i] !== before[i]) { same = false; break; }
  if (same) return; if (inpPending && inpPending.rel === d.entry.rel) inpPending.hide = false; (d.inpUndo = d.inpUndo || []).push(pack(before)); if (d.inpUndo.length > 60) d.inpUndo.shift(); d.inpRedo = []; updateUi();
}
function inpStep(d, redo) {
  const from = (redo ? d.inpRedo : d.inpUndo) || [], e = from.pop(); if (!e) return;
  const to = redo ? (d.inpUndo = d.inpUndo || []) : (d.inpRedo = d.inpRedo || []); to.push(pack(inpLayer(d).slice()));
  if (inpPending && inpPending.rel === d.entry.rel) inpPending.hide = false;
  const was = unpack(e); d.inp = was.length === d.w * d.h ? was.slice() : new Uint8Array(d.w * d.h); let n = 0; for (let i = 0; i < d.inp.length; i++) if (d.inp[i]) n++; d.inpN = n;
  inpDirtyDraw = true; requestDraw(); inpShow(); updateUi();
}
/* A box or a closed outline, marked (or taken away) in one go. */
function inpFill(d, pts, on) {
  const a = inpLayer(d), W = d.w, H = d.h, v = on ? 255 : 0; let y0 = H, y1 = -1; for (const p of pts) { y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, Math.ceil(y1)); y++) {
    const yc = y + 0.5, xs = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const A = pts[i], B = pts[j]; if ((A.y <= yc) !== (B.y <= yc)) xs.push(A.x + (yc - A.y) / (B.y - A.y) * (B.x - A.x)); }
    xs.sort((m, n) => m - n);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.round(xs[k])); x < Math.min(W, Math.round(xs[k + 1])); x++) a[y * W + x] = v;
  }
  let n = 0; for (let i = 0; i < a.length; i++) if (a[i]) n++; d.inpN = n; inpDirtyDraw = true;
}
/* The selection's area becomes strokes; the selection itself stays. */
function inpFromSel() {
  const d = doc; if (!d || !d.sel) return; const a = inpLayer(d), before = a.slice(), c = selectionCov(d); let n = 0;
  for (let i = 0; i < a.length; i++) { if (c[i] >= 128) a[i] = 255; if (a[i]) n++; }
  d.inpN = n; inpDirtyDraw = true; inpNote(d, before); requestDraw(); inpShow();
}
function inpShapeShow() {
  for (const b of document.querySelectorAll('#inpShapeSeg button')) { b.classList.toggle('on', b.dataset.shape === S.inpShape); b.setAttribute('aria-pressed', b.dataset.shape === S.inpShape); }
  const brush = S.inpShape === 'brush'; $('inpSizeRow').style.visibility = brush ? '' : 'hidden'; $('bInpStraight').style.visibility = brush ? '' : 'hidden'; updateCursor();
}
function inpDown(p, right, e) { const d = doc; const before = inpLayer(d).slice();
  if (S.inpShape !== 'brush') { inpStroke = { shape: S.inpShape, x0: p.x, y0: p.y, x: p.x, y: p.y, on: !right, before, pts: [{ x: p.x, y: p.y }] }; requestDraw(); return; }
  if ((e.shiftKey || straight) && d.inpLast) inpLine(d, d.inpLast.x, d.inpLast.y, p.x, p.y, !right); else inpDab(d, p.x, p.y, !right); inpStroke = { x: p.x, y: p.y, on: !right, before }; requestDraw(); inpShow(); }
function inpMove(p) { if (!inpStroke || !doc) return; if (inpStroke.shape) { inpStroke.x = p.x; inpStroke.y = p.y; inpStroke.pts.push({ x: p.x, y: p.y }); return; } inpLine(doc, inpStroke.x, inpStroke.y, p.x, p.y, inpStroke.on); inpStroke.x = p.x; inpStroke.y = p.y; }
function inpUp() { const q = inpStroke;
  if (q && doc && q.shape) { if (q.shape === 'box') { if (Math.abs(q.x - q.x0) >= 1 && Math.abs(q.y - q.y0) >= 1) inpFill(doc, [{ x: q.x0, y: q.y0 }, { x: q.x, y: q.y0 }, { x: q.x, y: q.y }, { x: q.x0, y: q.y }], q.on); } else if (q.pts.length > 2) inpFill(doc, q.pts, q.on); inpNote(doc, q.before); requestDraw(); }
  else if (inpStroke && doc) { doc.inpLast = { x: inpStroke.x, y: inpStroke.y }; inpNote(doc, inpStroke.before); } inpStroke = null; inpShow(); }
function inpClear() { if (doc && doc.inp) { const before = doc.inp.slice(); doc.inp.fill(0); inpNote(doc, before); doc.inpN = 0; inpDirtyDraw = true; requestDraw(); inpShow(); } }
/* The layer as a picture to lay over the image: green where something is marked. */
function inpDraw(ox, oy, dw, dh) {
  const d = doc; if (!inpAny(d)) return;
  if (inpDirtyDraw || inpCanvas._d !== d) {
    inpCanvas.width = d.w; inpCanvas.height = d.h; inpCanvas._d = d; inpDirtyDraw = false;
    const g = inpCanvas.getContext('2d'), im = g.createImageData(d.w, d.h), px = im.data, a = d.inp;
    for (let i = 0, j = 0; i < a.length; i++, j += 4) if (a[i]) { px[j] = 40; px[j + 1] = 230; px[j + 2] = 120; px[j + 3] = 150; }
    g.putImageData(im, 0, 0);
  }
  // while a result waits to be kept, the strokes that made it are kept but not drawn, so that all of it can be seen;
  // they are drawn again once they are changed, while the image as it was is being looked at, or after Discard
  if (inpPending && inpPending.rel === d.entry.rel && inpPending.hide && !inpPending.shown && !inpStroke) return;
  ctx.drawImage(inpCanvas, ox, oy, dw, dh);
}
/* What is to be erased, as mask-sized values (255 = erase), or null: the painted layer, else the selection. */
function inpArea(d) {
  if (inpAny(d)) return d.inp;
  if (!d.sel) return null;
  const c = selectionCov(d), out = new Uint8Array(c.length); let n = 0; for (let i = 0; i < c.length; i++) if (c[i] >= 128) { out[i] = 255; n++; }
  return n ? out : null;
}
async function erApi(path, method) { return (await api(path, { method: method || 'GET' })).json(); }
async function erRefresh() { if (!MS) { inpShow(); return; } try { erShow(await erApi('/api/eraser')); } catch (e) {} }
function erShow(j) {
  erInfo = j; const job = j.job || {};
  clearTimeout(erPoll);
  if (job.running) erPoll = setTimeout(erRefresh, 700);
  else if (erWas) { if (job.done) toast(j.ready ? lt('Erasing is ready.') : lt('The set-up finished.')); else if (job.error) toast(ltf('The set-up stopped: {error}', { error: job.error }), true); }
  erWas = !!job.running; inpShow();
}
/* Called with every redraw: bring the card and bars up to date when what they depend on has changed. */
let inpKey = '';
function inpTick() { const d = doc, k = [d ? d.entry.rel : '', inpAny(d), !!(d && d.sel), !!inpPending, ws].join('|'); if (k !== inpKey) { inpKey = k; inpShow(); } }
/* The state line and buttons of the Erase card and of the Inpaint tool's bar. */
function inpShow() {
  const j = erInfo, job = (j && j.job) || {}, st = $('erState'); if (!st) return;
  st.innerHTML = `<span class="dot ${!MS ? '' : j && j.ready ? 'ok' : ''}"></span>`;
  st.append(!MS ? lt('Erasing runs through Datasetup’s server.') : !j ? lt('Checking…') : job.running ? (job.step || lt('Working')) + (job.detail ? ': ' + job.detail : '') + (job.percent != null ? ` (${Math.round(job.percent)}%)` : '')
    : j.ready ? lt('Ready (LaMa).') : !j.python && !j.model ? lt('Not set up yet.') : !j.model ? lt('The model is not downloaded yet.') : lt('No Python with onnxruntime yet.'));
  $('bErSetup').style.display = MS && j && !j.ready && !job.running && !j.fixed ? '' : 'none'; $('bErCancel').style.display = job.running ? '' : 'none';
  $('bErRemove').style.display = MS && j && j.model && !j.fixed && !job.running ? '' : 'none';
  const d = doc, area = d && (inpAny(d) || d.sel);
  $('bInpErase').disabled = !d || !area; $('bInpErase').textContent = inpPending ? lt('Erase more') : lt('Erase');
  $('bInpClear').disabled = !inpAny(d); $('bInpGen').disabled = !d; $('bInpFromSel').disabled = !(d && d.sel);
  $('erNote').textContent = !d ? '' : inpAny(d) && inpPending && inpPending.rel === d.entry.rel && inpPending.hide ? lt('The strokes are kept, and out of sight while the result waits.') : inpAny(d) ? lt('The green strokes will be erased.') : d.sel ? lt('The selection will be erased.') : lt('Paint over what should go, or make a selection.');
  $('inpBar').hidden = !inpPending || ws === 'tags' || (doc && inpPending.rel !== doc.entry.rel);
}
async function erSetup() {
  if (!MS) return; const j = erInfo || {};
  const what = !j.python && !j.model ? ltf('Datasetup will make a Python environment with onnxruntime (Microsoft’s, MIT License; with an NVIDIA card the graphics-card build, which brings NVIDIA’s CUDA and cuDNN libraries under NVIDIA’s own licence terms) and download the LaMa model ({mb} MB), into its own folder.', { mb: j.mb || 208 })
    : !j.python ? lt('Datasetup will make a Python environment with onnxruntime (Microsoft’s, MIT License; with an NVIDIA card the graphics-card build, which brings NVIDIA’s CUDA and cuDNN libraries under NVIDIA’s own licence terms), into its own folder.')
    : !j.model ? ltf('Datasetup will download the LaMa model ({mb} MB), into its own folder.', { mb: j.mb || 208 }) : 'Datasetup will , into its own folder.';
  if (await ask(what + (j.model ? '' : ' ' + lt('LaMa is by Samsung AI and others, under the Apache License 2.0; the file is the ONNX form published by Carve on Hugging Face.')) + ' ' + lt('This needs an internet connection.'), [['yes', lt('Set up'), true], ['no', lt('Cancel')]]) !== 'yes') return;
  try { erShow(await erApi('/api/eraser/setup', 'POST')); } catch (e) { toast(ltf('Could not start: {error}', { error: e.message }), true); }
}
async function inpErase() {
  const d = doc; if (!d) return;
  if (!MS) { toast(lt('Erasing runs through Datasetup’s server. Start Datasetup with its launcher.'), true); return; }
  if (!erInfo) await erRefresh();
  if (!erInfo || !erInfo.ready) { if (erInfo && erInfo.job && erInfo.job.running) toast(lt('The set-up is still running.')); else erSetup(); return; }
  const area = inpArea(d); if (!area) { toast(lt('Mark what to erase first: paint over it with the Inpaint brush, or make a selection.'), true); return; }
  const e = d.entry;
  await withBusy(lt('Erasing… the first time takes longer while the model loads'), async () => {
    const img = inpPending && inpPending.rel === e.rel ? inpPending.blob : await backend.readImage(e), mask = await encodeGrayPng(area, d.w, d.h);
    const ib = new Uint8Array(await img.arrayBuffer()), mb = new Uint8Array(await mask.arrayBuffer()), body = new Uint8Array(4 + ib.length + mb.length);
    new DataView(body.buffer).setUint32(0, ib.length); body.set(ib, 4); body.set(mb, 4 + ib.length);
    const r = await fetch('/api/erase?grow=' + (S.inpGrow | 0) + '&level=' + (S.pngLevel | 0), { method: 'POST', headers: { 'X-MS-Token': MS.token }, body });
    if (!r.ok) throw new Error((await r.text()).slice(0, 300) || ltf('The server answered {status}', { status: r.status }));
    await inpTake(d, e, await r.blob());
  });
  inpShow(); requestDraw();
}
/* Show a new version of the image as the result that waits to be kept or discarded. */
async function inpTake(d, e, blob, keep) {
  const bmp = await bitmap(blob);
  if (doc !== d) { bmp.close(); return; }
  if (inpPending && inpPending.rel === e.rel) { if (d.bmp && d.bmp !== inpPending.orig) d.bmp.close(); inpPending.blob = blob; inpPending.n++; }
  else inpPending = { rel: e.rel, blob, orig: d.bmp, n: 1 };
  d.bmp = bmp; d.rgba = null; d.samBlob = null;
  // erasing uses the strokes up; after generating they stay, for another try at the same place
  if (!keep && inpPending) inpPending.genFrom = null;
  if (!keep && d.inp && d.inpN) { const before = d.inp.slice(); d.inp.fill(0); d.inpN = 0; inpDirtyDraw = true; inpNote(d, before); }
}
/* ----- generating: the marked place is filled by a diffusion model, in the user's own ComfyUI */
let gnInfo = null, gnRun = null, gnTyped = false;
/* The mask as ComfyUI's nodes read one: white where to fill, and see-through there too, so that both
   "Load Image (as Mask)" and the mask output of "Load Image" give the marked area. */
async function gnMask(area, w, h) {
  const rows = new Uint8Array(w * h * 4); for (let i = 0, p = 0; i < area.length; i++, p += 4) { const v = area[i] ? 255 : 0; rows[p] = rows[p + 1] = rows[p + 2] = v; rows[p + 3] = 255 - v; }
  const comp = await pngPack(rows, w * 4, 4, h), ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h); ihdr[8] = 8; ihdr[9] = 6;
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', ihdr), pngChunk('IDAT', comp), pngChunk('IEND', new Uint8Array(0))], { type: 'image/png' });
}
function openGen() { closePops(); $('popGen').hidden = false; gnTyped = false; gnRefresh(true); }
async function gnRefresh(probe) {
  $('gnNoServer').hidden = !!MS; $('gnBody').style.display = MS ? '' : 'none'; if (!MS) return;
  try { gnShow(await erApi('/api/comfy' + (probe ? '?probe=1' : ''))); } catch (e) { $('gnState').textContent = ltf('The server did not answer: {error}', { error: e.message }); }
}
function gnShow(j) {
  gnInfo = j; const st = $('gnState');
  st.innerHTML = `<span class="dot ${j.ready && j.reached !== false ? 'ok' : (j.problems || []).length ? 'bad' : ''}"></span>`;
  st.append(j.ready ? (j.reached ? (j.version ? ltf('ComfyUI answers (version {version}).', { version: j.version }) : lt('ComfyUI answers.')) + ' ' : '') + ltn(j.nodes, 'The workflow has {n} node.', 'The workflow has {n} nodes.') : lt('Not ready yet.'));
  if (!gnTyped && !$('popGen').contains(document.activeElement)) { $('gnUrl').value = j.url || ''; $('gnFile').value = j.workflow || ''; $('gnPreset').value = j.preset || ''; }
  $('gnFileRow').hidden = !!$('gnPreset').value;
  if (!(j.ready && j.reached !== false)) $('gnSetup').open = true;      // the address and the workflow, while something is still missing
  // the sampler's values and the model files: the workflow's own until set here
  $('gnSet').hidden = !j.nodes; const own = j.sampler || {}, set = j.set || {};
  for (const el of $('gnSet').querySelectorAll('[data-set]')) { const k = el.dataset.set; el.closest('label').hidden = !(k in own);
    if (el.tagName === 'SELECT') { el.textContent = ''; el.append(new Option(ltf('As in the workflow: {what}', { what: own[k] }), '')); for (const o of new Set([...((j.options || {})[k] || []), ...(set[k] ? [set[k]] : [])])) el.append(new Option(o, o)); el.value = set[k] || ''; }
    else if (document.activeElement !== el) { el.placeholder = own[k] == null ? '' : String(own[k]); el.value = set[k] == null ? '' : set[k]; } }
  const mods = $('gnModels'); mods.textContent = '';
  for (const m of (j.models || [])) { const row = document.createElement('label'), sp = document.createElement('span'), sel = document.createElement('select'); row.className = 'c two'; sp.textContent = m.label.replace(/ \(#[^)]*\)$/, ''); sp.title = m.label + ' · ' + m.input;
    sel.title = lt('The model file this node loads, from those your ComfyUI has. The first choice is the one the workflow names.'); sel.setAttribute('aria-label', m.label);
    const missing = m.options.length && !m.options.includes(m.own); sel.append(new Option(missing ? ltf('Not in your ComfyUI: {what}', { what: m.own }) : ltf('As in the workflow: {what}', { what: m.own }), ''));
    for (const o of new Set([...m.options, ...(m.value !== m.own ? [m.value] : [])])) if (o !== m.own) sel.append(new Option(o, o));
    sel.value = m.value !== m.own ? m.value : ''; sel.classList.toggle('bad', !!(m.options.length && !m.options.includes(m.value)));
    sel.onchange = () => gnPost({ models: { [m.key]: sel.value } }); row.append(sp, sel); mods.append(row); }
  if (j.pick) $('gnSet').open = true;
  const prob = $('gnProblems'); prob.textContent = '';
  for (const t of (j.problems || [])) { const d = document.createElement('div'); d.textContent = t; prob.append(d); }
  if (j.ready && !j.blend) { const d = document.createElement('div'); d.style.color = 'var(--muted)'; d.textContent = lt('Erasing or tagging is not set up, so Datasetup cannot put only the marked part back: the whole picture will be ComfyUI’s, and must come back as a PNG of the same size.'); prob.append(d); }
  $('gnRemote').hidden = !j.remote;
  // which node gets what: what was found, and the user's own choice where one was made
  const box = $('gnRoles'); box.hidden = !j.nodes;
  const none = { image: lt('none found'), mask: lt('none found'), prompt: lt('none found, so the prompt is not used'), negative: lt('none found, so it is not used'), seed: lt('no seed in the workflow'), result: lt('the last picture made') };
  const off = { prompt: lt('Leave the workflow’s own text'), negative: lt('Leave the workflow’s own text'), seed: lt('Keep the workflow’s seed') };
  for (const sel of box.querySelectorAll('select')) { const r = sel.dataset.role, got = (j.roles || {})[r] || { nodes: [] }, mine = (j.chosen || {})[r] || '';
    sel.textContent = ''; const auto = mine ? '' : got.nodes.length > 2 ? ltf('all {n} seeds', { n: got.nodes.length }) : got.nodes.join(', ') || none[r];
    sel.append(new Option(auto ? ltf('Automatic: {what}', { what: auto }) : lt('Automatic'), ''));
    if (off[r]) sel.append(new Option(off[r], '-'));
    for (const [id, label] of ((j.choices || {})[r] || [])) sel.append(new Option(label, id));
    sel.value = [...sel.options].some(o => o.value === mine) ? mine : ''; }
  if (j.choose) box.open = true;
  $('bGnGo').disabled = !!gnRun;
}
async function gnUse() {
  gnTyped = false; if (document.activeElement && $('popGen').contains(document.activeElement)) document.activeElement.blur();
  await withBusy(lt('Checking…'), async () => { gnShow(await (await api('/api/comfy/use', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: $('gnUrl').value, workflow: $('gnFile').value, preset: $('gnPreset').value }) })).json()); });
}
async function gnPost(what) { try { gnShow(await (await api('/api/comfy/use', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(what) })).json()); } catch (e) { toast(e.message, true); } }
async function inpGenerate() {
  const d = doc; if (!d || gnRun) return;
  if (!MS) { toast(lt('Generating runs through Datasetup’s server.'), true); return; }
  if (gnTyped || !gnInfo) await gnUse();
  if (!gnInfo || !gnInfo.ready || gnInfo.reached === false) { $('popGen').hidden = false; toast((gnInfo && gnInfo.problems && gnInfo.problems[0]) || lt('ComfyUI is not set up yet.'), true); return; }
  const area = inpArea(d); if (!area) { toast(lt('Mark what to fill first: paint over it with the Inpaint brush, or make a selection.'), true); return; }
  if (gnInfo.remote && S.gnRemoteOk !== gnInfo.url) {
    if (await ask(ltf('ComfyUI is at {url}, which is not this computer or your local network. The image, the mask and your prompt will be sent there. Go ahead?', { url: gnInfo.url }), [['yes', lt('Send'), true], ['no', lt('Cancel')]]) !== 'yes') return;
    setSetting('gnRemoteOk', gnInfo.url);
  }
  // the seed, as ComfyUI's own seed control would move it before a run; the box then shows the seed of this picture
  const was = Math.max(0, Math.floor(Number(S.gnSeed) || 0)), seed = S.gnSeedMode === 'random' ? Math.floor(Math.random() * 281474976710656) : S.gnSeedMode === 'up' ? was + 1 : S.gnSeedMode === 'down' ? Math.max(0, was - 1) : was;
  if (seed !== S.gnSeed) setSetting('gnSeed', seed);
  const e = d.entry; closePops();
  const run = gnRun = { began: Date.now(), timer: 0 }, bar = $('genBar'), say = $('genSay'); bar.hidden = false; $('bGenStop').disabled = false; say.textContent = lt('Sending the picture to ComfyUI…');
  run.timer = setInterval(async () => { try { const p = await erApi('/api/comfy?progress=1'); if (gnRun === run && p.busy) say.textContent = ltf('{stage}… {seconds} s', { stage: p.stage ? p.stage[0].toUpperCase() + p.stage.slice(1) : lt('Working'), seconds: Math.round((Date.now() - run.began) / 1000) }); } catch (err) {} }, 1000);
  try {
    // Every try starts from the picture as it was before anything was generated, whatever the strokes are now: a
    // result that has not been kept is a try that failed, not something to build on. (What Erase made, and what
    // was kept, is the picture to start from.)
    const pend = inpPending && inpPending.rel === e.rel ? inpPending : null;
    const from = pend && pend.genFrom ? pend.genFrom : pend ? { blob: pend.blob, png: true } : { blob: await backend.readImage(e), png: false };
    const img = from.blob, mask = await gnMask(area, d.w, d.h);
    const meta = new TextEncoder().encode(JSON.stringify({ prompt: S.gnPrompt, negative: S.gnNeg, seed, crop: !!S.gnCrop, pad: Math.max(0, S.gnPad | 0), least: Math.max(0, S.gnLeast | 0), grow: S.inpGrow | 0, level: S.pngLevel | 0, blend: !!S.gnBlend, ext: from.png ? '.png' : splitExt(e.name)[1], w: d.iw, h: d.ih }));
    const ib = new Uint8Array(await img.arrayBuffer()), mb = new Uint8Array(await mask.arrayBuffer()), body = new Uint8Array(8 + meta.length + ib.length + mb.length), dv = new DataView(body.buffer);
    dv.setUint32(0, meta.length); body.set(meta, 4); dv.setUint32(4 + meta.length, ib.length); body.set(ib, 8 + meta.length); body.set(mb, 8 + meta.length + ib.length);
    const r = await fetch('/api/generate', { method: 'POST', headers: { 'X-MS-Token': MS.token }, body });
    if (!r.ok) throw new Error((await r.text()).slice(0, 500) || ltf('The server answered {status}', { status: r.status }));
    const note = r.headers.get('X-MS-Note') || '';
    await inpTake(d, e, await r.blob(), true); if (inpPending) { inpPending.genFrom = from; inpPending.hide = true; }
    if (note) toast(note);
  } catch (err) { toast(/^Stopped/.test(err.message) ? lt('Stopped. Nothing was changed.') : 'ComfyUI: ' + err.message,!/^Stopped/.test(err.message)); }
  finally { clearInterval(run.timer); gnRun = null; bar.hidden = true; inpShow(); requestDraw(); }
}
/* Throw the filled picture away and show the image as it is on disk. */
function inpDiscard(quiet) {
  const p = inpPending; if (!p) return; inpPending = null;
  if (doc && doc.entry.rel === p.rel) { if (doc.bmp && doc.bmp !== p.orig) doc.bmp.close(); doc.bmp = p.orig; doc.rgba = null; doc.samBlob = null; } else if (p.orig) { try { p.orig.close(); } catch (e) {} }
  inpShow(); requestDraw(); if (!quiet) toast(lt('Discarded: the image is as it was.'));
}
function inpPeek(on) { const p = inpPending; if (!p || !doc || doc.entry.rel !== p.rel) return; if (on && !p.shown) { p.shown = doc.bmp; doc.bmp = p.orig; } else if (!on && p.shown) { doc.bmp = p.shown; p.shown = null; } requestDraw(); }
/* Write the filled picture as name.png in the image's place. */
async function inpKeep() {
  const p = inpPending, d = doc; if (!p || !d || d.entry.rel !== p.rel) return; inpPeek(false);
  const e = d.entry, to = e.stem + '.png', other = to !== e.name;
  const sub = bakSub(), bak = { sub, name: e.name || 'name' };
  const where = !S.backup ? lt('Backups are switched off, so the image as it is now will be gone.')
    : sub ? (other ? ltf('The image as it is now is kept in the folder “{sub}”.', bak) : ltf('The image as it is now is kept in the folder “{sub}”, unless a copy is there already.', bak))
    : (other ? ltf('The image as it is now is kept as {name}.bak.', bak) : ltf('The image as it is now is kept as {name}.bak, unless a copy is there already.', bak));
  if (await ask((other ? ltf('Write the erased picture as {to}, in place of {name}?', { to, name: e.name }) : ltf('Write the erased picture as {to}?', { to })) + ' ' + where, [['yes', lt('Write file'), true], ['no', lt('Not yet')]]) !== 'yes') return;
  await withBusy(lt('Writing…'), async () => {
    const name = await backend.replaceImage(e, p.blob, !!S.backup); dup.info.delete(e.rel);
    if (p.orig && p.orig !== d.bmp) { try { p.orig.close(); } catch (err) {} }
    inpPending = null;
    if (d.inp && d.inpN) { const before = d.inp.slice(); d.inp.fill(0); d.inpN = 0; inpDirtyDraw = true; inpNote(d, before); }   // kept: the strokes have done their work
    if (name !== e.name) inpRename(e, name);
    updateRow(e); thumbDrop(e); if (e.thumb) { e.row._asked = false; thumbQueue.push(e); pumpThumbs(); }
  });
  inpShow(); updateUi(); requestDraw(); toast(ltf('Written as {name}.', { name: e.name }));
}
/* An image changed its ending: everything remembered under its old name moves to the new one. */
function inpRename(e, name) {
  const was = e.rel; e.rel = was.slice(0, was.length - e.name.length) + name; e.name = name;
  for (const m of [docs, texts, sugg, capNew]) if (m.has(was)) { m.set(e.rel, m.get(was)); m.delete(was); }
  if (picked.has(was)) { picked.delete(was); picked.add(e.rel); }
  rekeyHere(was, e.rel);
  if (e.row) { const nm = e.row.querySelector('.nm'); if (nm) { nm.textContent = e.rel; nm.title = e.rel; } }
}
function wireInpaint() {
  $('bInpErase').onclick = inpErase; $('bInpClear').onclick = inpClear;
  $('bErSetup').onclick = erSetup; $('bErCancel').onclick = async () => { try { erShow(await erApi('/api/eraser/cancel', 'POST')); } catch (e) {} };
  $('bErRemove').onclick = async () => { if (await ask(lt('Delete the downloaded LaMa model, freeing about 0.2 GB? It can be downloaded again later.'), [['yes', lt('Delete'), true], ['no', lt('Cancel')]]) !== 'yes') return; try { erShow(await erApi('/api/eraser/remove', 'POST')); } catch (e) { toast(e.message, true); } };
  $('bInpKeep').onclick = inpKeep; $('bInpDiscard').onclick = () => inpDiscard(false);
  const peek = $('bInpPeek'); peek.onpointerdown = () => inpPeek(true); peek.onpointerup = peek.onpointerleave = peek.onpointercancel = () => inpPeek(false);
  for (const sel of document.querySelectorAll('#gnRoles select')) sel.onchange = () => gnPost({ roles: { [sel.dataset.role]: sel.value } });
  for (const el of document.querySelectorAll('#gnSet [data-set]')) el.onchange = () => gnPost({ set: { [el.dataset.set]: el.value } });
  $('gnPreset').onchange = () => { $('gnFileRow').hidden = !!$('gnPreset').value; gnUse(); };
  $('bInpFromSel').onclick = inpFromSel; for (const b of document.querySelectorAll('#inpShapeSeg button')) b.onclick = () => setSetting('inpShape', b.dataset.shape); inpShapeShow();
  $('bInpGen').onclick = openGen; $('bGnGo').onclick = inpGenerate; $('bGnUse').onclick = gnUse;
  $('bGenStop').onclick = async () => { $('bGenStop').disabled = true; try { await api('/api/comfy/stop', { method: 'POST' }); } catch (e) {} };
  $('bGnFile').onclick = async () => { try { const j = await erApi('/api/pick?what=workflow&start=', 'POST'); if (j.path) { $('gnFile').value = j.path; gnTyped = true; } else if (j.unavailable) toast(lt('No file window could be shown here. Type or paste the path instead.')); } catch (e) { toast(lt('Type or paste the path instead.')); } };
  for (const id of ['gnUrl', 'gnFile']) { $(id).oninput = () => { gnTyped = true; }; $(id).onkeydown = (e) => { if (e.key === 'Enter') gnUse(); }; }
  for (const [id, k] of [['gnPrompt', 'gnPrompt'], ['gnNeg', 'gnNeg']]) { $(id).value = S[k]; $(id).onchange = () => setSetting(k, $(id).value); }
  erRefresh();
}
