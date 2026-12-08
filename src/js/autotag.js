// SPDX-License-Identifier: MIT
/* ============================================================ auto-tagging */
/* The fourth face of the right panel. A tagging model (run by the server's helper, like SAM) looks at each picture
   and gives a probability for every tag it knows. Those are kept in memory as they came, so the thresholds and
   options below re-sort them at once without running the model again. Nothing touches a tag file until one of the
   Add or Replace buttons is pressed, and those work exactly like the bulk actions: unsaved until Save, one step
   for Undo. */
const sugg = new Map();                    // rel -> [[name, probability, kind], ...] as the tagger gave them
let suggEra = -1, atRun = null, tgInfo = null, tgPoll = 0, tgTyped = false, tgWas = false, tgAsked = false;
function atTargets() { const c = curEntry(); return S.atScope === 'all' ? state.entries.slice() : S.atScope === 'filtered' ? state.entries.filter(e => !e.hide) : S.atScope === 'selected' ? pickedEntries() : c ? [c] : []; }
/* A tag as it is written to the file. Faces such as ^_^ and o_o keep their underscores. */
function fmtTag(name) {
  let t = String(name);
  if (S.atSpaces && t.length > 3 && /[a-z0-9]{2}/i.test(t)) t = t.replace(/_/g, ' ');
  if (S.atEscape) t = t.replace(/[()]/g, '\\$&');
  return t;
}
/* The tagger's tags for one image at the present thresholds: characters first, then general tags, likeliest first,
   then the rating. null when the tagger has not looked at it. */
function skipKeys() { return new Set(tagsOf(String(S.atSkip).replace(/\\/g, '')).map(normText)); }
function skipHere(e) { return new Set((S.atSkipHere || {})[hereKey(e)] || []); }
function suggFor(e, left) {
  const raw = sugg.get(e.rel); if (!raw) return null;
  const skip = skipKeys(), here = skipHere(e), other = new Set(S.atOther || []), chars = [], general = [], rest = []; let rating = null;
  for (const [name, p, kind] of raw) {
    if (kind === 'r') { if (!rating || p > rating[1]) rating = [name, p]; continue; }
    if (kind === 'c' ? (!S.atChars || p < S.atChar) : p < S.atGen) continue;
    if (kind !== 'c' && kind !== 'g' && !other.has(kind)) continue;
    const key = normText(name), label = fmtTag(name), out = skip.has(key) ? 'always' : here.has(key) ? 'here' : '';
    if (out) { if (left) left.push({ label, key: normText(label), raw: key, n: p, kind, out }); continue; }
    (kind === 'c' ? chars : kind === 'g' ? general : rest).push({ label, key: normText(label), raw: key, n: p, kind });
  }
  if (S.atRating && rating) rest.push({ label: 'rating:' + rating[0], key: normText('rating:' + rating[0]), raw: normText('rating:' + rating[0]), n: rating[1], kind: 'r' });
  return chars.concat(general, rest);
}
/* Put tags in, or take them out of, the list of tags never suggested, or the list for one image. */
function skipChange(rawKeys, add, e) {
  if (e) { const all = Object.assign({}, S.atSkipHere), k = hereKey(e), cur = new Set(all[k] || []); for (const t of rawKeys) add ? cur.add(t) : cur.delete(t); if (cur.size) all[k] = [...cur]; else delete all[k]; setSetting('atSkipHere', all); }
  else { const gone = new Set(rawKeys), kept = tagsOf(String(S.atSkip).replace(/\\/g, '')).filter(t => !gone.has(normText(t))); setSetting('atSkip', joinTags(add ? kept.concat(rawKeys) : kept)); }
}
function showSkipList() { const el = $('atSkipList'); if (el && document.activeElement !== el) el.value = tagsOf(S.atSkip).join(', '); }
const pct = (p) => Math.round(p * 100) + '%';
function deviceWords(d) { return d === 'cuda' ? 'the graphics card' : d === 'directml' ? 'the graphics card (DirectML)' : d === 'coreml' ? 'Core ML' : d === 'cpu' ? 'the processor' : d === 'mock' ? 'a stand-in model' : d || ''; }
function drawAuto() {
  if (suggEra !== textsEra) { sugg.clear(); suggEra = textsEra; chipPick.sugg.clear(); chipPick.only.clear(); chipPick.skip.clear(); }
  const cur = curEntry(), n = { image: cur ? 1 : 0, selected: pickedEntries().length, filtered: state.entries.filter(e => !e.hide).length, all: state.entries.length };
  for (const [id, k, word] of [['bAtImage', 'image', 'This image'], ['bAtSelected', 'selected', 'Selected'], ['bAtFiltered', 'filtered', 'Filtered'], ['bAtAll', 'all', 'All']]) { $(id).classList.toggle('on', S.atScope === k); $(id).textContent = k === 'image' ? word : `${word} (${n[k]})`; }
  const st = $('atState'), j = tgInfo;
  st.innerHTML = `<span class="dot ${!MS ? '' : j && j.ready ? 'ok' : j && (j.problems || []).length ? 'bad' : ''}"></span>`;
  st.append(!MS ? 'Auto-tagging runs through Mask Studio’s server. Start Mask Studio with its launcher and open this page there.'
    : !j ? 'Checking the tagger…' : j.fixed ? 'Ready: ' + j.fixed : j.ready ? `${j.model_name || 'Tagger'}${j.loaded && j.device ? ' on ' + deviceWords(j.device) : ' (loads on first use)'}` : (j.problems || [])[0] || 'The tagger is not set up yet.');
  st.title = st.textContent; $('bAtSetup').hidden = !MS;
  const targets = atTargets(), done = targets.filter(e => sugg.has(e.rel)), todo = targets.length - done.length;
  $('bAtRun').hidden = !!atRun; $('bAtStop').hidden = !atRun; $('bAtStop').disabled = !!(atRun && atRun.stop); $('bAtRun').disabled = !MS || !targets.length;
  $('bAtRun').textContent = !targets.length ? 'Run the tagger' : todo ? `Run the tagger (${todo})` : (targets.length > 1 ? `Run it again (${targets.length})` : 'Run it again');
  const pr = $('atProg'); pr.textContent = '';
  if (atRun) {
    const bar = document.createElement('progress'); bar.max = atRun.n; bar.value = atRun.i; pr.append(bar);
    const left = atRun.i ? (Date.now() - atRun.began) / atRun.i * (atRun.n - atRun.i) / 1000 : 0;
    pr.append(atRun.i ? `${atRun.i} of ${atRun.n}` + (atRun.n - atRun.i > 1 && left >= 5 ? ` · about ${left >= 90 ? Math.round(left / 60) + ' min' : Math.round(left) + ' s'} left` : '') : 'Starting: the model is loaded for the first image…');
  } else if (targets.length > 1 && done.length) pr.append(`${done.length} of ${targets.length} have results`);
  const left = [], list = cur ? suggFor(cur, left) : null, T = cur && texts.get(cur.rel), have = new Map(T && T.tags.loaded ? tagsOf(T.tags.text).map(t => [normText(t), t]) : []);
  const fresh = list ? list.filter(o => !have.has(o.key)) : [], keys = new Set((list || []).map(o => o.key));
  const score = new Map(((cur && sugg.get(cur.rel)) || []).map(([name, p]) => [normText(fmtTag(name)), p]));
  const only = list ? [...have].filter(([k]) => !keys.has(k)).map(([k, label]) => ({ label, key: k, n: score.get(k) || 0 })) : [];
  for (const o of fresh) { o.badge = pct(o.n); o.tip = `The tagger is ${pct(o.n)} sure of “${o.label}”${o.kind === 'c' ? ' (a character)' : o.kind !== 'g' && o.kind !== 'r' ? ' (' + o.kind + ')' : ''}, and it is not in the tag file. Click to choose it, Ctrl-click to choose several, then use a button below.`; }
  for (const o of only) { o.badge = o.n ? pct(o.n) : '–'; o.tip = `“${o.label}” is in the tag file, but the tagger ${o.n ? 'is only ' + pct(o.n) + ' sure of it' : 'does not suggest it'}. Click to choose it, then use a button below.`; }
  $('suggInfo').textContent = list ? `${fresh.length} new · ${list.length - fresh.length} already in the file` : '';
  $('onlyInfo').textContent = list ? String(only.length) : '';
  renderChips($('suggChips'), fresh, 1, 'sugg', '', 'given', !cur ? 'No image is open.' : !list ? 'Run the tagger to see its tags for this image.' : list.length ? 'The file already has every tag the tagger suggests.' : 'The tagger suggests nothing at these thresholds.');
  renderChips($('onlyChips'), only, 1, 'only', '', 'given', list ? 'Every tag in the file is one the tagger suggests too.' : '');
  $('onlyHead').hidden = $('onlyChips').hidden = !list;
  for (const o of left) { o.badge = o.out === 'always' ? 'always' : 'this image'; o.tip = `The tagger is ${pct(o.n)} sure of “${o.label}”, but it is left out ${o.out === 'always' ? 'of every image (it is in Leave out)' : 'of this image'}. Click to choose it, then use the button below to have it suggested again.`; }
  $('skipHead').hidden = $('skipChips').hidden = !left.length; $('skipInfo').textContent = left.length ? String(left.length) : '';
  renderChips($('skipChips'), left, 1, 'skip', '', 'given', '');
  const kinds = [...new Set(((cur && sugg.get(cur.rel)) || []).map(t => t[2]).filter(k => !['g', 'c', 'r'].includes(k)).concat(S.atOther || []))].sort(), box = $('atOtherBox');
  if (box.dataset.kinds !== kinds.join()) { box.dataset.kinds = kinds.join(); box.textContent = '';
    for (const k of kinds) { const l = document.createElement('label'), c = document.createElement('input'); c.type = 'checkbox'; c.checked = (S.atOther || []).includes(k); c.dataset.kind = k;
      c.onchange = () => setSetting('atOther', c.checked ? [...new Set((S.atOther || []).concat(k))] : (S.atOther || []).filter(x => x !== k));
      l.title = `Suggest the tags this model files under “${k}”, at the General threshold.`; l.append(c, k[0].toUpperCase() + k.slice(1)); box.append(l); } }
  for (const c of box.querySelectorAll('input')) c.checked = (S.atOther || []).includes(c.dataset.kind);
  const models = tgInfo && tgInfo.models ? tgInfo.models.filter(m => m.have) : [], sel = $('atModel'), named = tgInfo && tgInfo.model_setting ? tgInfo.model_name : '';
  $('atModelRow').hidden = models.length + (named ? 1 : 0) < 2;
  if (!$('atModelRow').hidden && document.activeElement !== sel) { sel.textContent = ''; if (named) sel.append(new Option(named + ' (the one you named)', '')); for (const m of models) sel.append(new Option(m.id, m.id)); sel.value = named ? '' : tgInfo.pick || ''; }
  const pickOf = (rows, which) => rows.filter(o => chipPick[which].has(o.key)), a = pickOf(fresh, 'sugg'), b = pickOf(only, 'only'), c = pickOf(left, 'skip');
  const what = (c) => c.length === 1 ? `“${c[0].label}”` : `${c.length} tags`, names = (c) => c.map(o => o.label);
  actBar($('suggAct'), a, a.length === 1 ? pct(a[0].n) : 'Ctrl-click chooses more', a.length ? [
    ['Add to this image', `Add ${a.length === 1 ? 'this tag' : 'these tags'} at the end of this image’s tags.`, () => applyBulk(`Add ${what(a)}`, [cur], 'tags', tagFns.add(names(a), 'end')), true],
    [a.some(o => o.kind === 'r') ? '' : 'Not for this image', `Leave ${a.length === 1 ? 'this tag' : 'these tags'} out of this image’s suggestions only. Add new tags and Replace tags then skip ${a.length === 1 ? 'it' : 'them'} here.`, () => { skipChange(a.map(o => o.raw), true, cur); chipPick.sugg.clear(); }],
    [a.some(o => o.kind === 'r') ? '' : 'Never suggest', `Put ${a.length === 1 ? 'this tag' : 'these tags'} in “Leave out”, so the tagger’s results never include ${a.length === 1 ? 'it' : 'them'} for any image. The list can be changed in the Leave out box, or under Settings.`, () => { skipChange(a.map(o => o.raw), true); chipPick.sugg.clear(); }],
    ['Filter by', 'Add to the filter of the image list.', () => filterBy(names(a))],
  ] : []);
  actBar($('onlyAct'), b, b.length === 1 ? 'in the file only' : 'Ctrl-click chooses more', b.length ? [
    ['Remove from this image', `Remove ${b.length === 1 ? 'this tag' : 'these tags'} from this image’s tags.`, () => applyBulk(`Remove ${what(b)}`, [cur], 'tags', tagFns.remove(names(b))), true],
    ['Filter by', 'Add to the filter of the image list.', () => filterBy(names(b))],
  ] : []);
  actBar($('skipAct'), c, c.length === 1 ? (c[0].out === 'always' ? 'left out of every image' : 'left out of this image') : 'Ctrl-click chooses more', c.length ? [
    ['Suggest again', `Take ${c.length === 1 ? 'this tag' : 'these tags'} out of the list that leaves ${c.length === 1 ? 'it' : 'them'} out.`, () => { const al = c.filter(o => o.out === 'always').map(o => o.raw), he = c.filter(o => o.out === 'here').map(o => o.raw); if (al.length) skipChange(al, false); if (he.length) skipChange(he, false, cur); chipPick.skip.clear(); }, true],
  ] : []);
  $('bAtAdd').disabled = $('bAtReplace').disabled = !done.length || !!atRun;
  $('bAtAdd').textContent = done.length > 1 ? `Add new tags (${done.length} images)` : 'Add new tags'; $('bAtReplace').textContent = done.length > 1 ? `Replace tags (${done.length} images)` : 'Replace tags';
}
/* Write the tagger's tags into the tag text of every image in the chosen set that has results. */
async function atApply(replace) {
  const list = atTargets().filter(e => sugg.has(e.rel)); if (!list.length) return;
  const mine = (e) => suggFor(e).map(o => o.label);
  const fn = replace ? (text, e) => { const m = mine(e); return m.length ? joinTags(m) : text; } : (text, e) => tagFns.add(mine(e), 'end')(text);
  await applyBulk(replace ? 'Replace with the tagger’s tags' : 'Add the tagger’s tags', list, 'tags', fn, true);
}
async function plainPng(blob) {
  const bmp = await bitmap(blob), s = Math.min(1, 1344 / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * s)), h = Math.max(1, Math.round(bmp.height * s));
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0, w, h); bmp.close();
  return c.convertToBlob({ type: 'image/png' });
}
async function tagOne(e) {
  let blob = await backend.readImage(e);
  for (let pass = 0; ; pass++) {
    const r = await fetch('/api/tag?floor=0.05', { method: 'POST', headers: { 'X-MS-Token': MS.token }, body: blob });
    if (r.ok) { const j = await r.json(); if (tgInfo) { tgInfo.loaded = true; tgInfo.device = j.device; } return j.tags; }
    const text = (await r.text()).slice(0, 300);
    if (r.status === 415 && !pass) { blob = await plainPng(blob); continue; }      // a kind of picture the tagger's Python cannot read: send it as the browser shows it
    const err = new Error(text || 'The server answered ' + r.status); err.fatal = r.status >= 500; throw err;
  }
}
async function atGo() {
  if (atRun) return;
  if (!MS) { toast('Auto-tagging runs through Mask Studio’s server.', true); return; }
  if (!tgInfo) await tgRefresh(false);
  if (!tgInfo || !tgInfo.ready) { openTagger(); return; }
  const list = atTargets(); if (!list.length) { toast('There are no images to tag.', true); return; }
  let todo = list.filter(e => !sugg.has(e.rel)); if (!todo.length) todo = list;
  const run = atRun = { n: todo.length, i: 0, stop: false, failed: 0, began: Date.now(), era: textsEra }; let fatal = '', last = '';
  drawPanels();
  for (const e of todo) {
    if (run.stop || run.era !== textsEra) break;
    try { const tags = await tagOne(e); if (run.era !== textsEra) break; sugg.set(e.rel, tags); }
    catch (err) { if (err.fatal || err instanceof TypeError) { fatal = err.message || String(err); break; } run.failed++; last = `${e.name}: ${err.message}`; }
    run.i++; showPanels();
  }
  atRun = null; drawPanels();
  const ok = run.i - run.failed;
  if (fatal) { toast('The tagger stopped: ' + fatal, true); tgRefresh(false); }
  else toast(`${run.stop ? 'Stopped. ' : ''}The tagger looked at ${ok} image${ok === 1 ? '' : 's'}.` + (run.failed ? ` ${run.failed} could not be read (${last}).` : ' Nothing is changed until you press Add or Replace.'), !!run.failed);
}
/* ----- setting the tagger up: a Python that has onnxruntime and a model, or Mask Studio's own of both */
function openTagger() { closePops(); $('popTag').hidden = false; tgTyped = false; tgRefresh(true); }
async function tgRefresh(probe) {
  const state = $('tgState');
  $('tgNoServer').hidden = !!MS; $('tgBody').style.display = MS ? '' : 'none';
  if (!MS) { state.innerHTML = '<span class="dot"></span>'; state.append('This page was opened straight from disk.'); return; }
  try { tgShow(await samApi('/api/tagger' + (probe ? '?probe=1' : ''))); }
  catch (e) { state.innerHTML = '<span class="dot bad"></span>'; state.append('The server did not answer: ' + e.message); }
}
function tgShow(j) {
  if (tgInfo && (tgInfo.model || '') !== (j.model || '')) { sugg.clear(); for (const k of ['sugg', 'only', 'skip']) chipPick[k].clear(); }     // results belong to the model that gave them
  tgInfo = j; MS.tagger = !!j.ready;
  const state = $('tgState'), fixed = !!j.fixed, job = j.job || {};
  state.innerHTML = `<span class="dot ${j.ready ? 'ok' : (j.problems || []).length ? 'bad' : ''}"></span>`;
  const short = (p) => { p = String(p || ''); return p.length > 58 ? '…' + p.slice(-57) : p; };
  if (fixed) state.append('Ready: ' + j.fixed + ' (chosen when the server was started).');
  else if (j.ready) state.append(`Ready${j.device ? ', and can use ' + deviceWords(j.device) : ''}. Python: ${j.uses_own_python ? 'Mask Studio’s own' : short(j.python)}. Model: ${short(j.model)}.`);
  else state.append((j.notes || [])[0] || 'Not ready yet.');
  $('tgBody').style.display = fixed ? 'none' : '';
  if (!tgTyped && document.activeElement !== $('tgFolder') && document.activeElement !== $('tgModel')) { $('tgFolder').value = j.folder || ''; $('tgModel').value = j.model_setting || ''; }
  const prob = $('tgProblems'); prob.textContent = '';
  for (const t of (j.problems || [])) { const d = document.createElement('div'); d.textContent = t; prob.append(d); }
  for (const t of (j.ready ? (j.notes || []) : (j.notes || []).slice(1))) { const d = document.createElement('div'); d.textContent = t; d.style.color = 'var(--muted)'; prob.append(d); }
  $('tgLogBox').hidden = !(j.log && j.log.length); $('tgLog').textContent = (j.log || []).join('\n');
  const jb = $('tgJob'); jb.hidden = !(job.running || job.error || job.done); jb.textContent = '';
  if (job.running) { jb.append((job.step || 'Working') + (job.detail ? ': ' + job.detail : '')); if (job.percent != null) { const pr = document.createElement('progress'); pr.max = 100; pr.value = job.percent; jb.append(pr); } }
  else if (job.error) { jb.append('Stopped: ' + job.error); jb.style.color = 'var(--warn)'; }
  else if (job.done) { jb.append(j.ready ? 'Done. The tagger is ready.' : 'Done.'); }
  if (!job.error) jb.style.color = '';
  $('bTgCancel').style.display = job.running ? '' : 'none'; $('bTgUse').disabled = !!job.running;
  const pick = $('tgPick'), list = j.models || [];
  if (pick.options.length !== list.length || list.some((m, i) => pick.options[i].dataset.have !== String(m.have))) {
    const was = pick.value; pick.textContent = '';
    for (const m of list) { const o = new Option(`${m.id} · ${m.gb} GB · ${m.licence}${m.have ? ' · downloaded' : ''}`, m.id); o.dataset.have = String(m.have); pick.append(o); }
    pick.value = list.some(m => m.id === was) ? was : j.pick || j.default_model || (list[0] || {}).id || '';
  }
  tgPickShow();
  $('bTgRemove').style.display = j.own_exists && !job.running ? '' : 'none';
  $('bTgRemove').textContent = 'Remove Mask Studio’s own set-up' + (j.own_gb ? ` (frees ${j.own_gb >= 10 ? Math.round(j.own_gb) : j.own_gb} GB)` : '');
  clearTimeout(tgPoll);
  if (job.running) tgPoll = setTimeout(() => tgRefresh(false), 700);
  else if (tgWas) { tgWas = false; if (job.done) toast('The tagger’s set-up finished.'); else if (job.error) toast('The tagger’s set-up stopped: ' + job.error, true); tgRefresh(true); return; }
  tgWas = !!job.running;
  if (panelMode === 'auto') showPanels();
}
async function tgUse() {
  if (!MS) return;
  tgTyped = false;
  const q = new URLSearchParams({ folder: $('tgFolder').value.trim(), model: $('tgModel').value.trim() });
  await withBusy('Looking at those…', async () => { tgShow(await samApi('/api/tagger/use?' + q, 'POST')); });
  if (tgInfo && tgInfo.ready) toast('The tagger is ready.');
}
function tgChosen() { const j = tgInfo || {}; return (j.models || []).find(m => m.id === $('tgPick').value) || null; }
/* The line under the list of models, and what the button beside it would do. */
function tgPickShow() {
  const j = tgInfo || {}, m = tgChosen(), job = j.job || {}, about = $('tgAbout'); about.textContent = '';
  if (m) { about.append(m.about + ' From '); const a = document.createElement('a'); a.href = 'https://huggingface.co/' + m.repo; a.target = '_blank'; a.rel = 'noopener'; a.textContent = m.repo; about.append(a, `, under the ${licenceWords(m.licence)}.`); }
  const inUse = m && m.have && j.pick === m.id && !j.model_setting && j.ready;
  $('bTgOwn').textContent = !m ? 'Set up inside Mask Studio' : inUse ? 'This model is in use' : m.have && j.python ? 'Use this model' : j.python ? 'Download this model' : m.have ? 'Set up inside Mask Studio' : 'Set up inside Mask Studio';
  $('bTgOwn').disabled = !!job.running || !m || !!inUse;
  $('bTgRemoveOne').style.display = m && m.have && !job.running ? '' : 'none';
}
function licenceWords(l) { return l === 'Apache-2.0' ? 'Apache License 2.0' : l === 'GPL-3.0' ? 'GNU General Public License 3.0' : l === 'MIT' ? 'MIT License' : l; }
async function tgOwn() {
  if (!MS) return;
  const j = tgInfo || {}, m = tgChosen(); if (!m) return;
  if (m.have && j.python) { try { tgShow(await samApi('/api/tagger/pick?id=' + encodeURIComponent(m.id), 'POST')); toast('The tagger now uses ' + m.id + '.'); } catch (e) { toast(e.message, true); } return; }
  const what = [j.python ? '' : 'make a Python environment with onnxruntime (with an NVIDIA card: the graphics-card build, which brings NVIDIA’s CUDA and cuDNN libraries with it, about 1 GB to download)', m.have ? '' : `download the model ${m.id} (${m.gb} GB)`].filter(Boolean).join(' and ');
  const terms = (m.have ? '' : `\n\nThe model comes from ${m.repo} on Hugging Face, under the ${licenceWords(m.licence)}. ${m.about}`)
    + (j.python ? '' : '\n\nonnxruntime is Microsoft’s, under the MIT License. NVIDIA’s libraries, fetched only when an NVIDIA card is found, come under NVIDIA’s own licence terms.');
  if (await ask('Mask Studio will ' + what + ', into its own folder. This needs an internet connection and can take several minutes.' + (j.model_setting ? ' The tagger will then use this model instead of the one you named.' : '') + terms, [['yes', j.python ? 'Download it' : 'Set it up', true], ['no', 'Cancel']]) !== 'yes') return;
  $('popTag').hidden = false; tgTyped = false;
  try { tgShow(await samApi('/api/tagger/setup?' + new URLSearchParams({ get: m.id }), 'POST')); } catch (e) { toast('Could not start: ' + e.message, true); }
}
async function tgRemoveOne() {
  const m = tgChosen(); if (!MS || !m || !m.have) return;
  if (await ask(`Delete the downloaded model ${m.id}, freeing about ${m.gb} GB? It can be downloaded again later.`, [['yes', 'Delete it', true], ['no', 'Cancel']]) !== 'yes') return;
  $('popTag').hidden = false;
  await withBusy('Deleting…', async () => { tgShow(await samApi('/api/tagger/remove?id=' + encodeURIComponent(m.id), 'POST')); toast(m.id + ' was deleted.'); });
}
async function tgRemove() {
  if (!MS) return;
  const j = tgInfo || {}, inUse = j.uses_own_python || j.uses_own_model;
  const text = 'Delete the Python environment and every model that Mask Studio fetched for the tagger' + (j.own_gb ? ', freeing about ' + j.own_gb + ' GB' : '') + '? '
    + (inUse ? 'The tagger is running from it now, so auto-tagging will stop working until you set it up again.' : 'What you named above is not touched, and the tagger keeps working from it.');
  if (await ask(text, [['yes', 'Delete it', true], ['no', 'Cancel']]) !== 'yes') return;
  $('popTag').hidden = false;
  await withBusy('Deleting…', async () => {
    try { tgShow(await samApi('/api/tagger/remove', 'POST')); toast('Mask Studio’s own set-up for the tagger was deleted.'); }
    catch (e) { await tgRefresh(true); throw e; }
  });
}
async function tgCancel() { try { tgShow(await samApi('/api/tagger/cancel', 'POST')); } catch (e) {} }
function wireAuto() {
  $('bPmAuto').onclick = () => { setPanelMode('auto'); if (MS && !tgInfo) tgRefresh(false); };
  for (const [id, k] of [['bAtImage', 'image'], ['bAtSelected', 'selected'], ['bAtFiltered', 'filtered'], ['bAtAll', 'all']]) $(id).onclick = () => setSetting('atScope', k);
  $('bAtRun').onclick = atGo; $('bAtStop').onclick = () => { if (atRun) { atRun.stop = true; $('bAtStop').disabled = true; } };
  $('bAtAdd').onclick = () => atApply(false); $('bAtReplace').onclick = () => atApply(true);
  $('bAtSetup').onclick = openTagger; $('bTagSetup').onclick = openTagger;
  $('tgPick').onchange = tgPickShow; $('bTgRemoveOne').onclick = tgRemoveOne;
  $('atModel').onchange = async () => { const id = $('atModel').value; $('atModel').blur(); if (!id) return; try { tgShow(await samApi('/api/tagger/pick?id=' + encodeURIComponent(id), 'POST')); } catch (e) { toast(e.message, true); } };
  $('atSkipList').onchange = () => setSetting('atSkip', joinTags([...new Set(tagsOf($('atSkipList').value.replace(/\\/g, '')))]));
  $('bAtHereReset').onclick = () => { const n = Object.keys(S.atSkipHere || {}).length; setSetting('atSkipHere', {}); toast(n ? `Forgotten for ${n} image${n === 1 ? '' : 's'}.` : 'There were none.'); };
  showSkipList();
  $('bTgUse').onclick = tgUse; $('bTgOwn').onclick = tgOwn; $('bTgCancel').onclick = tgCancel; $('bTgRemove').onclick = tgRemove;
  $('bTgBrowse').onclick = () => samBrowse('tagger', 'tgFolder').then(() => { tgTyped = true; }); $('bTgModelBrowse').onclick = () => samBrowse('tagmodel', 'tgModel').then(() => { tgTyped = true; });
  for (const id of ['tgFolder', 'tgModel']) { $(id).oninput = () => { tgTyped = true; }; $(id).onkeydown = (e) => { if (e.key === 'Enter') tgUse(); }; }
  dragSize($('tgripAuto'), 'autoH', 'y', 1, 60, 900);
}

