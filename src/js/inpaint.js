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
function inpDown(p, right, e) { const d = doc; if (e.shiftKey && d.inpLast) inpLine(d, d.inpLast.x, d.inpLast.y, p.x, p.y, !right); else inpDab(d, p.x, p.y, !right); inpStroke = { x: p.x, y: p.y, on: !right }; requestDraw(); inpShow(); }
function inpMove(p) { if (!inpStroke || !doc) return; inpLine(doc, inpStroke.x, inpStroke.y, p.x, p.y, inpStroke.on); inpStroke.x = p.x; inpStroke.y = p.y; }
function inpUp() { if (inpStroke && doc) doc.inpLast = { x: inpStroke.x, y: inpStroke.y }; inpStroke = null; inpShow(); }
function inpClear() { if (doc && doc.inp) { doc.inp.fill(0); doc.inpN = 0; inpDirtyDraw = true; requestDraw(); inpShow(); } }
/* The layer as a picture to lay over the image: green where something is marked. */
function inpDraw(ox, oy, dw, dh) {
  const d = doc; if (!inpAny(d)) return;
  if (inpDirtyDraw || inpCanvas._d !== d) {
    inpCanvas.width = d.w; inpCanvas.height = d.h; inpCanvas._d = d; inpDirtyDraw = false;
    const g = inpCanvas.getContext('2d'), im = g.createImageData(d.w, d.h), px = im.data, a = d.inp;
    for (let i = 0, j = 0; i < a.length; i++, j += 4) if (a[i]) { px[j] = 40; px[j + 1] = 230; px[j + 2] = 120; px[j + 3] = 150; }
    g.putImageData(im, 0, 0);
  }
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
  else if (erWas) { if (job.done) toast(j.ready ? 'Erasing is ready.' : 'The set-up finished.'); else if (job.error) toast('The set-up stopped: ' + job.error, true); }
  erWas = !!job.running; inpShow();
}
/* Called with every redraw: bring the card and bars up to date when what they depend on has changed. */
let inpKey = '';
function inpTick() { const d = doc, k = [d ? d.entry.rel : '', inpAny(d), !!(d && d.sel), !!inpPending, ws].join('|'); if (k !== inpKey) { inpKey = k; inpShow(); } }
/* The state line and buttons of the Erase card and of the Inpaint tool's bar. */
function inpShow() {
  const j = erInfo, job = (j && j.job) || {}, st = $('erState'); if (!st) return;
  st.innerHTML = `<span class="dot ${!MS ? '' : j && j.ready ? 'ok' : ''}"></span>`;
  st.append(!MS ? 'Erasing runs through Mask Studio’s server.' : !j ? 'Checking…' : job.running ? (job.step || 'Working') + (job.detail ? ': ' + job.detail : '') + (job.percent != null ? ` (${Math.round(job.percent)}%)` : '')
    : j.ready ? 'Ready (LaMa).' : !j.python && !j.model ? 'Not set up yet.' : !j.model ? 'The model is not downloaded yet.' : 'No Python with onnxruntime yet.');
  $('bErSetup').style.display = MS && j && !j.ready && !job.running && !j.fixed ? '' : 'none'; $('bErCancel').style.display = job.running ? '' : 'none';
  $('bErRemove').style.display = MS && j && j.model && !j.fixed && !job.running ? '' : 'none';
  const d = doc, area = d && (inpAny(d) || d.sel);
  $('bInpErase').disabled = !d || !area; $('bInpErase').textContent = inpPending ? 'Erase more' : 'Erase';
  $('bInpClear').disabled = !inpAny(d);
  $('erNote').textContent = !d ? '' : inpAny(d) ? 'The green strokes will be erased.' : d.sel ? 'The selection will be erased.' : 'Paint over what should go, or make a selection.';
  $('inpBar').hidden = !inpPending || ws === 'tags' || (doc && inpPending.rel !== doc.entry.rel);
}
async function erSetup() {
  if (!MS) return; const j = erInfo || {};
  const what = [j.python ? '' : 'make a Python environment with onnxruntime (Microsoft’s, MIT License; with an NVIDIA card the graphics-card build, which brings NVIDIA’s CUDA and cuDNN libraries under NVIDIA’s own licence terms)', j.model ? '' : `download the LaMa model (${j.mb || 208} MB)`].filter(Boolean).join(' and ');
  if (await ask('Mask Studio will ' + what + ', into its own folder.' + (j.model ? '' : ' LaMa is by Samsung AI and others, under the Apache License 2.0; the file is the ONNX form published by Carve on Hugging Face.') + ' This needs an internet connection.', [['yes', 'Set it up', true], ['no', 'Cancel']]) !== 'yes') return;
  try { erShow(await erApi('/api/eraser/setup', 'POST')); } catch (e) { toast('Could not start: ' + e.message, true); }
}
async function inpErase() {
  const d = doc; if (!d) return;
  if (!MS) { toast('Erasing runs through Mask Studio’s server. Start Mask Studio with its launcher.', true); return; }
  if (!erInfo) await erRefresh();
  if (!erInfo || !erInfo.ready) { if (erInfo && erInfo.job && erInfo.job.running) toast('The set-up is still running.'); else erSetup(); return; }
  const area = inpArea(d); if (!area) { toast('Mark what to erase first: paint over it with the Inpaint brush, or make a selection.', true); return; }
  const e = d.entry;
  await withBusy('Erasing… the first time takes longer while the model loads', async () => {
    const img = inpPending && inpPending.rel === e.rel ? inpPending.blob : await backend.readImage(e), mask = await encodeGrayPng(area, d.w, d.h);
    const ib = new Uint8Array(await img.arrayBuffer()), mb = new Uint8Array(await mask.arrayBuffer()), body = new Uint8Array(4 + ib.length + mb.length);
    new DataView(body.buffer).setUint32(0, ib.length); body.set(ib, 4); body.set(mb, 4 + ib.length);
    const r = await fetch('/api/erase?grow=' + (S.inpGrow | 0) + '&level=' + (S.pngLevel | 0), { method: 'POST', headers: { 'X-MS-Token': MS.token }, body });
    if (!r.ok) throw new Error((await r.text()).slice(0, 300) || 'The server answered ' + r.status);
    const blob = await r.blob(), bmp = await bitmap(blob);
    if (doc !== d) { bmp.close(); return; }
    if (inpPending && inpPending.rel === e.rel) { if (d.bmp && d.bmp !== inpPending.orig) d.bmp.close(); inpPending.blob = blob; inpPending.n++; }
    else inpPending = { rel: e.rel, blob, orig: d.bmp, n: 1 };
    d.bmp = bmp; d.rgba = null; d.samBlob = null;
    if (d.inp) { d.inp.fill(0); d.inpN = 0; inpDirtyDraw = true; }
  });
  inpShow(); requestDraw();
}
/* Throw the filled picture away and show the image as it is on disk. */
function inpDiscard(quiet) {
  const p = inpPending; if (!p) return; inpPending = null;
  if (doc && doc.entry.rel === p.rel) { if (doc.bmp && doc.bmp !== p.orig) doc.bmp.close(); doc.bmp = p.orig; doc.rgba = null; doc.samBlob = null; } else if (p.orig) { try { p.orig.close(); } catch (e) {} }
  inpShow(); requestDraw(); if (!quiet) toast('Discarded: the image is as it was.');
}
function inpPeek(on) { const p = inpPending; if (!p || !doc || doc.entry.rel !== p.rel) return; if (on && !p.shown) { p.shown = doc.bmp; doc.bmp = p.orig; } else if (!on && p.shown) { doc.bmp = p.shown; p.shown = null; } requestDraw(); }
/* Write the filled picture as name.png in the image's place. */
async function inpKeep() {
  const p = inpPending, d = doc; if (!p || !d || d.entry.rel !== p.rel) return; inpPeek(false);
  const e = d.entry, to = e.stem + '.png', other = to !== e.name;
  const where = S.backup ? `The image as it is now is kept ${bakWords(e.name)}` + (other ? '' : ', unless a copy is there already') + '.' : 'Backups are switched off, so the image as it is now will be gone.';
  if (await ask(`Write the erased picture as ${to}` + (other ? `, in place of ${e.name}` : '') + `? ${where}`, [['yes', 'Write it', true], ['no', 'Not yet']]) !== 'yes') return;
  await withBusy('Writing…', async () => {
    const name = await backend.replaceImage(e, p.blob, !!S.backup);
    if (p.orig && p.orig !== d.bmp) { try { p.orig.close(); } catch (err) {} }
    inpPending = null;
    if (name !== e.name) inpRename(e, name);
    updateRow(e); if (e.thumb) { thumbQueue.push(e); pumpThumbs(); }
  });
  inpShow(); updateUi(); requestDraw(); toast(`Written as ${e.name}.`);
}
/* An image changed its ending: everything remembered under its old name moves to the new one. */
function inpRename(e, name) {
  const was = e.rel, wasKey = hereKey(e); e.rel = was.slice(0, was.length - e.name.length) + name; e.name = name;
  for (const m of [docs, texts, sugg, capNew]) if (m.has(was)) { m.set(e.rel, m.get(was)); m.delete(was); }
  if (picked.has(was)) { picked.delete(was); picked.add(e.rel); }
  for (const k of ['atSkipHere', 'redunHere']) if (S[k] && S[k][wasKey]) { const all = Object.assign({}, S[k]); all[hereKey(e)] = all[wasKey]; delete all[wasKey]; setSetting(k, all); }
  if (e.row) { const nm = e.row.querySelector('.nm'); if (nm) { nm.textContent = e.rel; nm.title = e.rel; } }
}
function wireInpaint() {
  $('bInpErase').onclick = inpErase; $('bInpClear').onclick = inpClear;
  $('bErSetup').onclick = erSetup; $('bErCancel').onclick = async () => { try { erShow(await erApi('/api/eraser/cancel', 'POST')); } catch (e) {} };
  $('bErRemove').onclick = async () => { if (await ask('Delete the downloaded LaMa model, freeing about 0.2 GB? It can be downloaded again later.', [['yes', 'Delete it', true], ['no', 'Cancel']]) !== 'yes') return; try { erShow(await erApi('/api/eraser/remove', 'POST')); } catch (e) { toast(e.message, true); } };
  $('bInpKeep').onclick = inpKeep; $('bInpDiscard').onclick = () => inpDiscard(false);
  const peek = $('bInpPeek'); peek.onpointerdown = () => inpPeek(true); peek.onpointerup = peek.onpointerleave = peek.onpointercancel = () => inpPeek(false);
  erRefresh();
}
