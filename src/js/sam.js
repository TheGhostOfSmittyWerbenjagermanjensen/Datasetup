// SPDX-License-Identifier: MIT
/* ============================================================ SAM */
function samBase() { return (MS && S.samUrl === FACTORY.samUrl ? location.origin : String(S.samUrl || '')).replace(/\/+$/, ''); }
async function samCheck() {
  const el = $('samState');
  try {
    const r = await fetch(samBase() + '/health'); const j = await r.json();
    if (j.sam === false) { el.innerHTML = '<span class="dot bad"></span>'; el.append(lt('The server is running, but SAM is not set up yet. Press Set up SAM.')); return false; }
    serverSeen = true; serverPresence();
    el.innerHTML = '<span class="dot ok"></span>'; el.append(j.loaded ? ltf('Connected: {model} on {device}', { model: j.model || lt('model'), device: j.device }) : ltf('Connected: {model} (loads on first use)', { model: j.model || lt('model') }));
    return true;
  } catch (e) {
    el.innerHTML = '<span class="dot bad"></span>'; el.append(lt('Not reachable. Is datasetup_server.py running?'));
    return false;
  }
}
/* ----- setting SAM up (server mode): an existing installation's folder, or Datasetup's own environment */
let samInfo = null, samPoll = 0, samTyped = false, samAsked = false;
function openSam() { closePops(); $('popSam').hidden = false; samTyped = false; samRefresh(true); }
async function samApi(path, method) { return (await api(path, { method: method || 'GET' })).json(); }
async function samRefresh(probe) {
  const state = $('samSetupState');
  $('samNoServer').hidden = !!MS; $('samSetupBody').style.display = MS ? '' : 'none';
  if (!MS) { state.innerHTML = '<span class="dot"></span>'; state.append(lt('This page was opened straight from disk.')); return; }
  try { samShow(await samApi('/api/sam' + (probe ? '?probe=1' : ''))); }
  catch (e) { state.innerHTML = '<span class="dot bad"></span>'; state.append(ltf('The server did not answer: {why}', { why: e.message })); }
}
function samShow(j) {
  samInfo = j; MS.sam = !!j.ready;
  const state = $('samSetupState'), fixed = !!j.fixed, job = j.job || {};
  state.innerHTML = `<span class="dot ${j.ready ? 'ok' : (j.problems || []).length ? 'bad' : ''}"></span>`;
  const short = (p) => { p = String(p || ''); return p.length > 58 ? '…' + p.slice(-57) : p; };
  if (fixed) state.append(ltf('Ready: {what} (chosen when the server was started).', { what: j.fixed }));
  else if (j.ready) state.append((j.device ? ltf('Ready on {device}.', { device: j.device === 'cuda' ? (j.gpu || lt('the graphics card')) : j.device === 'cpu' ? lt('the processor (slow)') : j.device }) : lt('Ready.')) + ' ' + ltf('Python: {python}. Model: {model}.', { python: j.uses_own_python ? lt('Datasetup’s own') : short(j.python), model: short(j.model) }));
  else state.append((j.notes || [])[0] || lt('Not ready yet.'));
  $('samSetupBody').style.display = fixed ? 'none' : '';
  if (!samTyped && document.activeElement !== $('samFolder') && document.activeElement !== $('samModel')) { $('samFolder').value = j.folder || ''; $('samModel').value = j.model_setting || ''; }
  const prob = $('samProblems'); prob.textContent = '';
  for (const t of (j.problems || [])) { const d = document.createElement('div'); d.textContent = t; prob.append(d); }
  for (const t of (j.ready ? (j.notes || []) : (j.notes || []).slice(1))) { const d = document.createElement('div'); d.textContent = t; d.style.color = 'var(--muted)'; prob.append(d); }
  $('samLogBox').hidden = !(j.log && j.log.length); $('samLog').textContent = (j.log || []).join('\n');
  const jb = $('samJob'); jb.hidden = !(job.running || job.error || job.done); jb.textContent = '';
  if (job.running) { jb.append((job.step || lt('Working')) + (job.detail ? ': ' + job.detail : '')); if (job.percent != null) { const pr = document.createElement('progress'); pr.max = 100; pr.value = job.percent; jb.append(pr); } }
  else if (job.error) { jb.append(ltf('Stopped: {why}', { why: job.error })); jb.style.color = 'var(--warn)'; }
  else if (job.done) { jb.append(j.ready ? lt('Done. SAM is ready.') : lt('Done.')); }
  if (!job.error) jb.style.color = '';
  $('bSamCancel').style.display = job.running ? '' : 'none'; $('bSamUse').disabled = !!job.running;
  const ownWhole = j.own_python && (j.own_model || j.model_setting);
  $('bSamOwn').textContent = ownWhole ? (j.uses_own_python ? lt('Datasetup’s own set-up is in use') : lt('Use Datasetup’s own set-up')) : j.own_python ? lt('Download the model') : lt('Set up inside Datasetup');
  $('bSamOwn').disabled = !!job.running || !!(ownWhole && j.uses_own_python && j.ready);
  $('bSamRemove').style.display = j.own_exists && !job.running ? '' : 'none';
  $('bSamRemove').textContent = j.own_gb ? ltf('Remove Datasetup’s own set-up (frees {gb} GB)', { gb: j.own_gb >= 10 ? Math.round(j.own_gb) : j.own_gb }) : lt('Remove Datasetup’s own set-up');
  clearTimeout(samPoll);
  if (job.running) samPoll = setTimeout(() => samRefresh(false), 700);
  else if (wasRunning) { wasRunning = false; if (job.done) toast(lt('SAM set-up finished.')); else if (job.error) toast(ltf('SAM set-up stopped: {why}', { why: job.error }), true); samRefresh(true); return; }
  wasRunning = !!job.running;
}
let wasRunning = false;
async function samUse() {
  if (!MS) return;
  samTyped = false;
  const q = new URLSearchParams({ folder: $('samFolder').value.trim(), model: $('samModel').value.trim() });
  await withBusy(lt('Looking at that folder…'), async () => { samShow(await samApi('/api/sam/use?' + q, 'POST')); });
  if (samInfo && samInfo.ready) toast(lt('SAM is ready.'));
}
async function samOwn() {
  if (!MS) return;
  const j = samInfo || {}, model = $('samModel').value.trim(), from = j.folder ? ' ' + ltf('SAM will then run from Datasetup’s own set-up instead of {folder}.', { folder: j.folder }) : '';
  const hasModel = j.own_model || model, whole = j.own_python && hasModel;
  const what = whole ? '' : !j.own_python && hasModel ? lt('Datasetup will make a Python environment with PyTorch (about 3 GB with an NVIDIA card) into its own folder. This needs an internet connection and can take several minutes.') : j.own_python ? lt('Datasetup will download the model (1.75 GB) into its own folder. This needs an internet connection and can take several minutes.') : lt('Datasetup will make a Python environment and download the model (about 5 GB with an NVIDIA card) into its own folder. This needs an internet connection and can take several minutes.');
  const terms = hasModel ? '' : '\n\n' + lt('The model is Meta’s and is downloaded under Meta’s SAM License, which is not an open-source licence. It forbids, among other things, military or warfare, weapons, nuclear and espionage uses, and allows copies to be passed on only under the same licence. Read it in full at https://github.com/facebookresearch/sam3/blob/main/LICENSE . By continuing you accept those terms.');
  const text = whole ? lt('Switch SAM to Datasetup’s own set-up?') + from
    : what + from + terms + (terms ? '' : ' ' + lt('Go ahead?'));
  if (await ask(text, [['yes', whole ? lt('Switch') : terms ? lt('Accept and set it up') : lt('Set it up'), true], ['no', lt('Cancel')]]) !== 'yes') return;
  $('popSam').hidden = false; samTyped = false;
  try { samShow(await samApi('/api/sam/setup?' + new URLSearchParams({ model }), 'POST')); } catch (e) { toast(ltf('Could not start: {why}', { why: e.message }), true); }
}
async function samRemove() {
  if (!MS) return;
  const j = samInfo || {}, inUse = j.uses_own_python || j.uses_own_model;
  const text = (j.own_gb ? ltf('Delete the Python environment and model that Datasetup set up for itself, freeing about {gb} GB?', { gb: j.own_gb }) : lt('Delete the Python environment and model that Datasetup set up for itself?')) + ' '
    + (inUse ? lt('SAM is running from it now, so SAM will stop working until you name another program’s folder or set it up again.') : lt('The installation you named above is not touched, and SAM keeps working from it.'));
  if (await ask(text, [['yes', lt('Delete it'), true], ['no', lt('Cancel')]]) !== 'yes') return;
  $('popSam').hidden = false;
  await withBusy(lt('Deleting…'), async () => {
    try { samShow(await samApi('/api/sam/remove', 'POST')); toast(lt('Datasetup’s own set-up was deleted.')); }
    catch (e) { await samRefresh(true); throw e; }
  });
}
async function samCancel() { try { samShow(await samApi('/api/sam/cancel', 'POST')); } catch (e) {} }
async function samBrowse(what, field) {
  if (!MS) return;
  $('busy').textContent = lt('Choose it in the window that opened…'); $('busy').style.display = 'block';
  try {
    const j = await samApi('/api/pick?what=' + what + '&start=' + encodeURIComponent($(field).value.trim()), 'POST');
    if (j.path) { $(field).value = j.path; samTyped = true; }
    else if (j.unavailable) toast(lt('No file window could be shown here. Type or paste the path instead.'));
  } catch (e) { toast(lt('Type or paste the path instead.')); }
  finally { $('busy').style.display = 'none'; }
}
/* Where SAM may work: the whole mask, or the selection. SAM takes a rectangular picture, so it is sent the
   rectangle around the selection (and so sees a small detail larger), and what it finds is then kept only where
   the selection is. -> {x, y, w, h, cov} in mask pixels (cov null for the whole mask), or null for an empty selection. */
function samArea(d) {
  if (!d.sel) return { x: 0, y: 0, w: d.w, h: d.h, cov: null };
  const c = selectionCov(d), W = d.w, H = d.h; let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) if (c[o + x] >= 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; } }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, cov: c };
}
async function samImage(d, a) {
  const key = `${a.x},${a.y},${a.w},${a.h}`;
  if (d.samBlob && d.samBlob.key === key) return d.samBlob;
  const fx = d.iw / d.w, fy = d.ih / d.h, sx = a.x * fx, sy = a.y * fy, sw = a.w * fx, sh = a.h * fy;
  const s = Math.min(1, 2016 / Math.max(sw, sh)), w = Math.max(1, Math.round(sw * s)), h = Math.max(1, Math.round(sh * s));
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(d.bmp, sx, sy, sw, sh, 0, 0, w, h);
  return (d.samBlob = { key, blob: await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 }), w, h });
}
/* Ask the server, and return what it found as a whole-mask array (0 outside the selection). */
async function samCall(d, a, path, params) {
  const img = await samImage(d, a);
  const qs = new URLSearchParams(params(img, a)).toString();
  let r;
  const began = Date.now(), watch = setInterval(async () => {       // while waiting, say what SAM's helper is doing
    try { const h = await (await fetch(samBase() + '/health')).json(); const secs = Math.round((Date.now() - began) / 1000);
      const stage = h.stage && !/^ready/.test(h.stage) ? h.stage.replace(/, from .*/, '') : lt('looking');
      if ($('busy').style.display !== 'none') $('busy').textContent = secs > 90 ? ltf('SAM: {stage}… {secs} s (open Settings > Set up SAM to see what it says)', { stage, secs }) : ltf('SAM: {stage}… {secs} s', { stage, secs }); } catch (e) {}
  }, 1500);
  try { r = await fetch(`${samBase()}${path}?${qs}`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: img.blob }); }
  catch (e) { throw new Error(ltf('The SAM server is not reachable at {url}. Start datasetup_server.py first.', { url: samBase() })); }
  finally { clearInterval(watch); }
  if (r.status === 503 && MS) { openSam(); throw new Error((await r.text()).slice(0, 300)); }
  if (!r.ok) throw new Error(ltf('SAM server: {why}', { why: (await r.text()).slice(0, 300) }));
  const got = await readMaskFile(await r.blob(), a.w, a.h), out = new Uint8Array(d.w * d.h);
  const c = a.cov;
  for (let y = 0; y < a.h; y++) { const o = (a.y + y) * d.w + a.x, s = y * a.w; for (let x = 0; x < a.w; x++) out[o + x] = got[s + x] >= 128 && (!c || c[o + x] >= 128) ? 255 : 0; }
  return out;
}
/* Tidy what SAM found inside its area: keep only the part connected to the click (pieces closer than `gap` pixels
   count as connected), and/or fill enclosed holes. `click` is in mask pixels, or null for a words search. */
function tidyFound(d, found, click, a, removing) {
  a = a || samArea(d); if (!a) return found;
  const w = a.w, h = a.h, n = w * h;
  const joined = click && (S.samConnected || S.samStop === 'manual' || (S.samStop === 'all' && !removing));
  if (!joined && !S.samHoles) return found;
  let r = extract(found, d.w, a.x, a.y, w, h);
  if (joined) {
    let reach = r;                                            // where two pieces may join: the area itself, widened by half the gap
    if (S.samGap > 0) { const D = distSq(r, w, h), lim = (S.samGap / 2) * (S.samGap / 2); reach = new Uint8Array(n); for (let i = 0; i < n; i++) reach[i] = D[i] <= lim ? 1 : 0; }
    // a wall the area may not cross: mask painted by hand, or any mask. When the result takes mask away, only a
    // hand-painted wall counts: "any mask" would wall off the very thing being removed.
    const wall = S.samStop === 'manual' || (S.samStop === 'all' && !removing);
    if (wall) {
      const ex = extract(d.mask, d.w, a.x, a.y, w, h), man = S.samStop === 'manual' ? (d.manual ? extract(d.manual, d.w, a.x, a.y, w, h) : new Uint8Array(n)) : null;
      reach = reach.slice(); for (let i = 0; i < n; i++) if (ex[i] >= 128 && (!man || man[i])) reach[i] = 0;
    }
    let sx = clamp(Math.floor(click.x - a.x), 0, w - 1), sy = clamp(Math.floor(click.y - a.y), 0, h - 1);
    if (!reach[sy * w + sx]) {                                // the click missed what was found: start from the nearest found pixel
      let best = Infinity, bi = -1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (reach[y * w + x]) { const q = (x - sx) * (x - sx) + (y - sy) * (y - sy); if (q < best) { best = q; bi = y * w + x; } }
      if (bi < 0) return found;
      sx = bi % w; sy = (bi / w) | 0;
    }
    const seen = new Uint8Array(n); let stack = new Int32Array(1 << 16), top = 0;
    const push = (i) => { if (top === stack.length) { const t = new Int32Array(stack.length * 2); t.set(stack); stack = t; } seen[i] = 1; stack[top++] = i; };
    push(sy * w + sx);
    while (top) {
      const i = stack[--top], x = i % w, y = (i / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (wall && dx && dy) continue;                        // with a wall, no diagonal steps: a one-pixel line must hold
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx; if (!seen[j] && reach[j]) push(j);
      }
    }
    for (let i = 0; i < n; i++) if (!seen[i]) r[i] = 0;
  }
  if (S.samHoles) {                                           // background reachable from the area's edge stays; the rest is a hole
    const out = new Uint8Array(n); let stack = new Int32Array(1 << 16), top = 0;
    const push = (i) => { if (top === stack.length) { const t = new Int32Array(stack.length * 2); t.set(stack); stack = t; } out[i] = 1; stack[top++] = i; };
    for (let x = 0; x < w; x++) { if (!r[x]) push(x); const b = (h - 1) * w + x; if (!r[b] && !out[b]) push(b); }
    for (let y = 0; y < h; y++) { const l = y * w, t = l + w - 1; if (!r[l] && !out[l]) push(l); if (!r[t] && !out[t]) push(t); }
    while (top) {
      const i = stack[--top], x = i % w, y = (i / w) | 0;
      if (x > 0 && !r[i - 1] && !out[i - 1]) push(i - 1); if (x < w - 1 && !r[i + 1] && !out[i + 1]) push(i + 1);
      if (y > 0 && !r[i - w] && !out[i - w]) push(i - w); if (y < h - 1 && !r[i + w] && !out[i + w]) push(i + w);
    }
    for (let i = 0; i < n; i++) if (!r[i] && !out[i]) r[i] = 255;
  }
  const res = new Uint8Array(found.length); blit(res, d.w, a.x, a.y, w, h, r);
  return res;
}
/* Combine what SAM found with the mask. With a selection, "replace" and "keep only overlap" act inside it only. */
function combine(d, found, mode, a) {
  const m = d.mask, before = m.slice(), g = S.grey, c = a.cov; let any = false;
  for (let y = a.y; y < a.y + a.h; y++) {
    for (let i = y * d.w + a.x, e = i + a.w; i < e; i++) {
      if (c && c[i] < 128) continue;
      const f = found[i]; if (f) any = true;
      if (mode === 'add') { if (f && g > m[i]) m[i] = g; }
      else if (mode === 'subtract') { if (f) m[i] = 0; }
      else if (mode === 'replace') m[i] = f ? g : 0;
      else if (mode === 'intersect') { if (!f) m[i] = 0; }
    }
  }
  if (!any) { m.set(before); return 'none'; }
  return commit(d, before) ? 'ok' : 'same';
}
/* After SAM changed the mask inside selected areas: what is no longer masked is no longer selected. */
function pruneAreas(d) {
  const sel = d.sel; if (!sel || sel.type !== 'objects') return;
  const c = sel.cov, m = d.mask; let any = false, changed = false;
  for (let i = 0; i < c.length; i++) if (c[i]) { if (m[i]) any = true; else { c[i] = 0; changed = true; } }
  if (!any) d.sel = null;
  if (changed) selChanged(d);
}
const EMPTY_SEL = ltx('The selection is empty here. Press Esc to drop it and use the whole image.');
async function samText() {
  if (!doc) return;
  const inc = S.samInc.trim(); if (!inc) { toast(lt('Type what to mask in “Mask these” first.')); return; }
  endStroke(); const d = doc;
  await withBusy(lt('SAM is looking…'), async () => {
    const a = samArea(d); if (!a) { toast(lt(EMPTY_SEL)); return; }
    const found = tidyFound(d, await samCall(d, a, '/text', () => ({ include: inc, exclude: S.samExc.trim(), threshold: S.samThr / 100 })), null, a);
    if (doc !== d) return;
    const res = combine(d, found, S.samMode, a); pruneAreas(d);
    if (res === 'none') toast(a.cov ? lt('SAM found nothing for those words inside the selection.') : lt('SAM found nothing for those words in this image.'));
    else if (res === 'same') toast(lt('Found, but the mask already covers it.'));
  });
}
/* One SAM click, or one more point for the last click's query. SAM gives a better answer from several points
   than from one: with `more` (Shift), the last result is taken back and the object is asked for again with all the
   points so far - left-clicks say "this", right-clicks say "not this". */
async function samClick(x, y, remove, more) {
  const d = doc, a = samArea(d);
  if (!a) { toast(lt(EMPTY_SEL)); return; }
  const fx = Math.floor(x), fy = Math.floor(y);
  if (fx < a.x || fy < a.y || fx >= a.x + a.w || fy >= a.y + a.h || (a.cov && a.cov[fy * d.w + fx] < 128)) { if (a.cov) toast(lt('Click inside the selection, or press Esc to drop it and use the whole image.')); return; }
  const q = d.samQ, refine = more && q && q.id === d.stateId;
  if (more && !refine) toast(lt('Shift-click adds a point to the SAM click just made. There is none to add to, so this starts a new one.'));
  // What the click does to the mask is the Result setting; a right-click does the opposite (Subtract <-> Add).
  const opposite = S.samMode === 'subtract' ? 'add' : 'subtract';
  const pts = refine ? q.pts.concat([{ x, y, l: remove ? 0 : 1 }]) : [{ x, y, l: 1 }], mode = refine ? q.mode : (remove ? opposite : S.samMode);
  await withBusy(lt('SAM is looking…'), async () => {
    const raw = await samCall(d, a, '/point', (img) => ({ points: pts.map(p => `${((p.x - a.x) / a.w * img.w).toFixed(1)},${((p.y - a.y) / a.h * img.h).toFixed(1)},${p.l}`).join(';') }));
    if (doc !== d) return;
    if (refine) step(d, d.undo, d.redo, true);                 // the earlier answer goes; the new one replaces it
    const first = pts.find(p => p.l === 1), found = tidyFound(d, raw, first, a, mode === 'subtract' || mode === 'intersect');
    const res = combine(d, found, mode, a); pruneAreas(d);
    if (res === 'ok') d.samQ = { pts, mode, id: d.stateId };
    else if (refine) { step(d, d.redo, d.undo, false); d.samQ = { pts: q.pts, mode, id: d.stateId }; toast(lt('With that extra point SAM found nothing new, so the earlier result is kept.')); }
    else if (res === 'none') toast(a.cov ? lt('SAM found no object at that point inside the selection.') : lt('SAM found no object at that point.'));
    else if (res === 'same') toast({ add: lt('What SAM found there is already masked.'), subtract: lt('Nothing SAM found there was masked, so there was nothing to take away.'), replace: lt('The mask already matches what SAM found.'), intersect: lt('Everything masked is inside what SAM found, so nothing changed.') }[mode]);
    requestDraw();
  });
}

