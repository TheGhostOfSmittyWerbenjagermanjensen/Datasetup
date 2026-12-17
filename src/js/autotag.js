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
function showSkipList() {
  const el = $('atSkipList'), n = tagsOf(S.atSkip).length; if (el && document.activeElement !== el) el.value = tagsOf(S.atSkip).join(', ');
  $('atSkipCount').textContent = ltn(n, '{n} tag', '{n} tags'); $('bAtSkipClear').disabled = !n;
}
const pct = (p) => Math.round(p * 100) + '%';
function deviceWords(d) { return d === 'cuda' ? lt('the graphics card') : d === 'directml' ? lt('the graphics card (DirectML)') : d === 'coreml' ? 'Core ML' : d === 'cpu' ? lt('the processor') : d === 'mock' ? lt('a stand-in model') : d || ''; }
function drawAuto() {
  if (suggEra !== textsEra) { sugg.clear(); suggEra = textsEra; chipPick.sugg.clear(); chipPick.only.clear(); chipPick.skip.clear(); }
  const cur = curEntry(), n = { image: cur ? 1 : 0, selected: pickedEntries().length, filtered: state.entries.filter(e => !e.hide).length, all: state.entries.length };
  for (const [id, k, word] of [['bAtImage', 'image', lt('This image')], ['bAtSelected', 'selected', ltf('Selected ({n})', { n: n.selected })], ['bAtFiltered', 'filtered', ltf('Filtered ({n})', { n: n.filtered })], ['bAtAll', 'all', ltf('All ({n})', { n: n.all })]]) { $(id).classList.toggle('on', S.atScope === k); $(id).textContent = word; }
  const st = $('atState'), j = tgInfo;
  st.innerHTML = `<span class="dot ${!MS ? '' : j && j.ready ? 'ok' : j && (j.problems || []).length ? 'bad' : ''}"></span>`;
  st.append(!MS ? lt('Auto-tagging runs through Datasetup’s server. Start Datasetup with its launcher and open this page there.')
    : !j ? lt('Checking the tagger…') : j.fixed ? ltf('Ready: {what}', { what: j.fixed }) : j.ready ? (j.loaded && j.device ? ltf('{model} on {device}', { model: j.model_name || lt('Tagger'), device: deviceWords(j.device) }) : ltf('{model} (loads on first use)', { model: j.model_name || lt('Tagger') })) : (j.problems || [])[0] || lt('The tagger is not set up yet.'));
  st.title = st.textContent; $('bAtSetup').hidden = !MS; optHints();
  const targets = atTargets(), done = targets.filter(e => sugg.has(e.rel)), todo = targets.length - done.length;
  $('bAtRun').hidden = !!atRun; $('bAtStop').hidden = !atRun; $('bAtStop').disabled = !!(atRun && atRun.stop); $('bAtRun').disabled = !MS || !targets.length;
  $('bAtRun').textContent = !targets.length ? lt('Run the tagger') : todo ? ltf('Run the tagger ({n})', { n: todo }) : (targets.length > 1 ? ltf('Run it again ({n})', { n: targets.length }) : lt('Run it again'));
  const pr = $('atProg'); pr.textContent = '';
  if (atRun) {
    const bar = document.createElement('progress'); bar.max = atRun.n; bar.value = atRun.i; pr.append(bar);
    const left = atRun.i ? (Date.now() - atRun.began) / atRun.i * (atRun.n - atRun.i) / 1000 : 0;
    pr.append(atRun.i ? (atRun.n - atRun.i > 1 && left >= 5 ? (left >= 90 ? ltf('{i} of {n} · about {min} min left', { i: atRun.i, n: atRun.n, min: Math.round(left / 60) }) : ltf('{i} of {n} · about {s} s left', { i: atRun.i, n: atRun.n, s: Math.round(left) })) : ltf('{i} of {n}', { i: atRun.i, n: atRun.n })) : lt('Starting: the model is loaded for the first image…'));
  } else if (targets.length > 1 && done.length) pr.append(ltf('{done} of {n} have results', { done: done.length, n: targets.length }));
  const left = [], list = cur ? suggFor(cur, left) : null, T = cur && texts.get(cur.rel), have = new Map(T && T.tags.loaded ? tagsOf(T.tags.text).map(t => [normText(t), t]) : []);
  const fresh = list ? list.filter(o => !have.has(o.key)) : [], keys = new Set((list || []).map(o => o.key));
  const score = new Map(((cur && sugg.get(cur.rel)) || []).map(([name, p]) => [normText(fmtTag(name)), p]));
  const only = list ? [...have].filter(([k]) => !keys.has(k)).map(([k, label]) => ({ label, key: k, n: score.get(k) || 0 })) : [];
  for (const o of fresh) { o.badge = pct(o.n); o.tip = o.kind === 'c' ? ltf('The tagger is {sure} sure of “{tag}” (a character), and it is not in the tag file. Click to choose it, click others to choose several, then use a button below.', { sure: pct(o.n), tag: o.label }) : o.kind !== 'g' && o.kind !== 'r' ? ltf('The tagger is {sure} sure of “{tag}” ({kind}), and it is not in the tag file. Click to choose it, click others to choose several, then use a button below.', { sure: pct(o.n), tag: o.label, kind: o.kind }) : ltf('The tagger is {sure} sure of “{tag}”, and it is not in the tag file. Click to choose it, click others to choose several, then use a button below.', { sure: pct(o.n), tag: o.label }); }
  for (const o of only) { o.badge = o.n ? pct(o.n) : '–'; o.tip = o.n ? ltf('“{tag}” is in the tag file, but the tagger is only {sure} sure of it. Click to choose it, then use a button below.', { tag: o.label, sure: pct(o.n) }) : ltf('“{tag}” is in the tag file, but the tagger does not suggest it. Click to choose it, then use a button below.', { tag: o.label }); }
  $('suggInfo').textContent = list ? ltf('{fresh} new · {have} already in the file', { fresh: fresh.length, have: list.length - fresh.length }) : '';
  $('onlyInfo').textContent = list ? String(only.length) : '';
  renderChips($('suggChips'), fresh, 1, 'sugg', '', 'given', !cur ? lt('No image is open.') : !list ? lt('Run the tagger to see its tags for this image.') : list.length ? lt('The file already has every tag the tagger suggests.') : lt('The tagger suggests nothing at these thresholds.'));
  renderChips($('onlyChips'), only, 1, 'only', '', 'given', list ? lt('Every tag in the file is one the tagger suggests too.') : '');
  $('onlyHead').hidden = $('onlyChips').hidden = !list;
  for (const o of left) { o.badge = o.out === 'always' ? lt('always') : lt('this image'); o.tip = o.out === 'always' ? ltf('The tagger is {sure} sure of “{tag}”, but it is left out of every image (it is in Leave out). Click to choose it, then use the button below to have it suggested again.', { sure: pct(o.n), tag: o.label }) : ltf('The tagger is {sure} sure of “{tag}”, but it is left out of this image. Click to choose it, then use the button below to have it suggested again.', { sure: pct(o.n), tag: o.label }); }
  $('skipHead').hidden = $('skipChips').hidden = !left.length; $('skipInfo').textContent = left.length ? String(left.length) : '';
  renderChips($('skipChips'), left, 1, 'skip', '', 'given', '');
  const kinds = [...new Set(((cur && sugg.get(cur.rel)) || []).map(t => t[2]).filter(k => !['g', 'c', 'r'].includes(k)).concat(S.atOther || []))].sort(), box = $('atOtherBox');
  if (box.dataset.kinds !== kinds.join()) { box.dataset.kinds = kinds.join(); box.textContent = '';
    for (const k of kinds) { const l = document.createElement('label'), c = document.createElement('input'); c.type = 'checkbox'; c.checked = (S.atOther || []).includes(k); c.dataset.kind = k;
      c.onchange = () => setSetting('atOther', c.checked ? [...new Set((S.atOther || []).concat(k))] : (S.atOther || []).filter(x => x !== k));
      l.title = ltf('Suggest the tags this model files under “{kind}”, at the General threshold.', { kind: k }); l.append(c, k[0].toUpperCase() + k.slice(1)); box.append(l); } }
  for (const c of box.querySelectorAll('input')) c.checked = (S.atOther || []).includes(c.dataset.kind);
  const models = tgInfo && tgInfo.models ? tgInfo.models.filter(m => m.have) : [], sel = $('atModel'), named = tgInfo && tgInfo.model_setting ? tgInfo.model_name : '';
  $('atModelRow').hidden = models.length + (named ? 1 : 0) < 2;
  if (!$('atModelRow').hidden && document.activeElement !== sel) { sel.textContent = ''; if (named) sel.append(new Option(ltf('{name} (the one you named)', { name: named }), '')); for (const m of models) sel.append(new Option(m.id, m.id)); sel.value = named ? '' : tgInfo.pick || ''; }
  const pickOf = (rows, which) => rows.filter(o => chipPick[which].has(o.key)), a = pickOf(fresh, 'sugg'), b = pickOf(only, 'only'), c = pickOf(left, 'skip');
  const names = (c) => c.map(o => o.label);
  actBar($('suggAct'), a, a.length === 1 ? pct(a[0].n) : lt('Ctrl-click chooses more'), a.length ? [
    [lt('Add to this image'), a.length === 1 ? lt('Add this tag at the end of this image’s tags.') : lt('Add these tags at the end of this image’s tags.'), () => applyBulk(a.length === 1 ? ltf('Add “{tag}”', { tag: a[0].label }) : ltf('Add {n} tags', { n: a.length }), [cur], 'tags', tagFns.add(names(a), 'end')), true],
    [a.some(o => o.kind === 'r') ? '' : lt('Not for this image'), a.length === 1 ? lt('Leave this tag out of this image’s suggestions only. Add new tags and Replace tags then skip it here.') : lt('Leave these tags out of this image’s suggestions only. Add new tags and Replace tags then skip them here.'), () => { skipChange(a.map(o => o.raw), true, cur); chipPick.sugg.clear(); }],
    [a.some(o => o.kind === 'r') ? '' : lt('Never suggest'), a.length === 1 ? lt('Put this tag in “Leave out”, so the tagger’s results never include it for any image. The list can be changed in the Leave out box, or under Settings.') : lt('Put these tags in “Leave out”, so the tagger’s results never include them for any image. The list can be changed in the Leave out box, or under Settings.'), () => { skipChange(a.map(o => o.raw), true); chipPick.sugg.clear(); }],
    [lt('Filter by'), lt('Add to the filter of the image list.'), () => filterBy(names(a))],
  ] : []);
  actBar($('onlyAct'), b, b.length === 1 ? lt('in the file only') : lt('Ctrl-click chooses more'), b.length ? [
    [lt('Remove from this image'), b.length === 1 ? lt('Remove this tag from this image’s tags.') : lt('Remove these tags from this image’s tags.'), () => applyBulk(b.length === 1 ? ltf('Remove “{tag}”', { tag: b[0].label }) : ltf('Remove {n} tags', { n: b.length }), [cur], 'tags', tagFns.remove(names(b))), true],
    [lt('Filter by'), lt('Add to the filter of the image list.'), () => filterBy(names(b))],
  ] : []);
  actBar($('skipAct'), c, c.length === 1 ? (c[0].out === 'always' ? lt('left out of every image') : lt('left out of this image')) : lt('Ctrl-click chooses more'), c.length ? [
    [lt('Suggest again'), c.length === 1 ? lt('Take this tag out of the list that leaves it out.') : lt('Take these tags out of the list that leaves them out.'), () => { const al = c.filter(o => o.out === 'always').map(o => o.raw), he = c.filter(o => o.out === 'here').map(o => o.raw); if (al.length) skipChange(al, false); if (he.length) skipChange(he, false, cur); chipPick.skip.clear(); }, true],
  ] : []);
  $('bAtAdd').disabled = $('bAtReplace').disabled = !done.length || !!atRun;
  $('bAtAdd').textContent = done.length > 1 ? ltf('Add new tags ({n} images)', { n: done.length }) : lt('Add new tags'); $('bAtReplace').textContent = done.length > 1 ? ltf('Replace tags ({n} images)', { n: done.length }) : lt('Replace tags');
}
/* Write the tagger's tags into the tag text of every image in the chosen set that has results. */
async function atApply(replace) {
  const list = atTargets().filter(e => sugg.has(e.rel)); if (!list.length) return;
  const mine = (e) => suggFor(e).map(o => o.label);
  const fn = replace ? (text, e) => { const m = mine(e); return m.length ? joinTags(m) : text; } : (text, e) => tagFns.add(mine(e), 'end')(text);
  await applyBulk(replace ? lt('Replace with the tagger’s tags') : lt('Add the tagger’s tags'), list, 'tags', fn, true);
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
    const err = new Error(text || ltf('The server answered {status}', { status: r.status })); err.fatal = r.status >= 500; throw err;
  }
}
async function atGo() {
  if (atRun) return;
  if (!MS) { toast(lt('Auto-tagging runs through Datasetup’s server.'), true); return; }
  if (!tgInfo) await tgRefresh(false);
  if (!tgInfo || !tgInfo.ready) { openTagger(); return; }
  const list = atTargets(); if (!list.length) { toast(lt('There are no images to tag.'), true); return; }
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
  if (fatal) { toast(ltf('The tagger stopped: {why}', { why: fatal }), true); tgRefresh(false); }
  else toast((run.stop ? lt('Stopped.') + ' ' : '') + ltn(ok, 'The tagger looked at {n} image.', 'The tagger looked at {n} images.') + ' ' + (run.failed ? ltf('{n} could not be read ({last}).', { n: run.failed, last }) : lt('Nothing is changed until you press Add or Replace.')), !!run.failed);
}
/* ----- setting the tagger up: a Python that has onnxruntime and a model, or Datasetup's own of both */
function openTagger() { closePops(); $('popTag').hidden = false; tgTyped = false; tgRefresh(true); }
async function tgRefresh(probe) {
  const state = $('tgState');
  $('tgNoServer').hidden = !!MS; $('tgBody').style.display = MS ? '' : 'none';
  if (!MS) { state.innerHTML = '<span class="dot"></span>'; state.append(lt('This page was opened straight from disk.')); return; }
  try { tgShow(await samApi('/api/tagger' + (probe ? '?probe=1' : ''))); }
  catch (e) { state.innerHTML = '<span class="dot bad"></span>'; state.append(ltf('The server did not answer: {why}', { why: e.message })); }
}
function tgShow(j) {
  if (tgInfo && (tgInfo.model || '') !== (j.model || '')) { sugg.clear(); for (const k of ['sugg', 'only', 'skip']) chipPick[k].clear(); }     // results belong to the model that gave them
  tgInfo = j; MS.tagger = !!j.ready;
  const state = $('tgState'), fixed = !!j.fixed, job = j.job || {};
  state.innerHTML = `<span class="dot ${j.ready ? 'ok' : (j.problems || []).length ? 'bad' : ''}"></span>`;
  const short = (p) => { p = String(p || ''); return p.length > 58 ? '…' + p.slice(-57) : p; };
  if (fixed) state.append(ltf('Ready: {what} (chosen when the server was started).', { what: j.fixed }));
  else if (j.ready) state.append((j.device ? ltf('Ready, and can use {device}.', { device: deviceWords(j.device) }) : lt('Ready.')) + ' ' + ltf('Python: {python}. Model: {model}.', { python: j.uses_own_python ? lt('Datasetup’s own') : short(j.python), model: short(j.model) }));
  else state.append((j.notes || [])[0] || lt('Not ready yet.'));
  $('tgBody').style.display = fixed ? 'none' : '';
  if (!tgTyped && document.activeElement !== $('tgFolder') && document.activeElement !== $('tgModel')) { $('tgFolder').value = j.folder || ''; $('tgModel').value = j.model_setting || ''; }
  const prob = $('tgProblems'); prob.textContent = '';
  for (const t of (j.problems || [])) { const d = document.createElement('div'); d.textContent = t; prob.append(d); }
  for (const t of (j.ready ? (j.notes || []) : (j.notes || []).slice(1))) { const d = document.createElement('div'); d.textContent = t; d.style.color = 'var(--muted)'; prob.append(d); }
  $('tgLogBox').hidden = !(j.log && j.log.length); $('tgLog').textContent = (j.log || []).join('\n');
  const jb = $('tgJob'); jb.hidden = !(job.running || job.error || job.done); jb.textContent = '';
  if (job.running) { jb.append((job.step || lt('Working')) + (job.detail ? ': ' + job.detail : '')); if (job.percent != null) { const pr = document.createElement('progress'); pr.max = 100; pr.value = job.percent; jb.append(pr); } }
  else if (job.error) { jb.append(ltf('Stopped: {why}', { why: job.error })); jb.style.color = 'var(--warn)'; }
  else if (job.done) { jb.append(j.ready ? lt('Done. The tagger is ready.') : lt('Done.')); }
  if (!job.error) jb.style.color = '';
  $('bTgCancel').style.display = job.running ? '' : 'none'; $('bTgUse').disabled = !!job.running;
  const pick = $('tgPick'), list = j.models || [];
  if (pick.options.length !== list.length || list.some((m, i) => pick.options[i].dataset.have !== String(m.have))) {
    const was = pick.value; pick.textContent = '';
    for (const m of list) { const o = new Option(`${m.id} · ${m.gb} GB · ${m.licence}${m.have ? ' · ' + lt('downloaded') : ''}`, m.id); o.dataset.have = String(m.have); pick.append(o); }
    pick.value = list.some(m => m.id === was) ? was : j.pick || j.default_model || (list[0] || {}).id || '';
  }
  tgPickShow();
  $('bTgRemove').style.display = j.own_exists && !job.running ? '' : 'none';
  $('bTgRemove').textContent = j.own_gb ? ltf('Remove Datasetup’s own set-up (frees {gb} GB)', { gb: j.own_gb >= 10 ? Math.round(j.own_gb) : j.own_gb }) : lt('Remove Datasetup’s own set-up');
  clearTimeout(tgPoll);
  if (job.running) tgPoll = setTimeout(() => tgRefresh(false), 700);
  else if (tgWas) { tgWas = false; if (job.done) toast(lt('The tagger’s set-up finished.')); else if (job.error) toast(ltf('The tagger’s set-up stopped: {why}', { why: job.error }), true); tgRefresh(true); return; }
  tgWas = !!job.running;
  if (panelMode === 'auto') showPanels();
}
async function tgUse() {
  if (!MS) return;
  tgTyped = false;
  const q = new URLSearchParams({ folder: $('tgFolder').value.trim(), model: $('tgModel').value.trim() });
  await withBusy(lt('Looking at those…'), async () => { tgShow(await samApi('/api/tagger/use?' + q, 'POST')); });
  if (tgInfo && tgInfo.ready) toast(lt('The tagger is ready.'));
}
function tgChosen() { const j = tgInfo || {}; return (j.models || []).find(m => m.id === $('tgPick').value) || null; }
/* The line under the list of models, and what the button beside it would do. */
function tgPickShow() {
  const j = tgInfo || {}, m = tgChosen(), job = j.job || {}, about = $('tgAbout'); about.textContent = '';
  if (m) { const around = ltf('From {repo}, under the {licence}.', { repo: '\n', licence: licenceWords(m.licence) }).split('\n'); about.append(m.about + ' ' + around[0]); const a = document.createElement('a'); a.href = 'https://huggingface.co/' + m.repo; a.target = '_blank'; a.rel = 'noopener'; a.textContent = m.repo; about.append(a, around[1] || ''); }
  const inUse = m && m.have && j.pick === m.id && !j.model_setting && j.ready;
  $('bTgOwn').textContent = !m ? lt('Set up inside Datasetup') : inUse ? lt('This model is in use') : m.have && j.python ? lt('Use this model') : j.python ? lt('Download this model') : m.have ? lt('Set up inside Datasetup') : lt('Set up inside Datasetup');
  $('bTgOwn').disabled = !!job.running || !m || !!inUse;
  $('bTgRemoveOne').style.display = m && m.have && !job.running ? '' : 'none';
}
function licenceWords(l) { return l === 'Apache-2.0' ? 'Apache License 2.0' : l === 'GPL-3.0' ? 'GNU General Public License 3.0' : l === 'MIT' ? 'MIT License' : l; }
async function tgOwn() {
  if (!MS) return;
  const j = tgInfo || {}, m = tgChosen(); if (!m) return;
  if (m.have && j.python) { try { tgShow(await samApi('/api/tagger/pick?id=' + encodeURIComponent(m.id), 'POST')); toast(ltf('The tagger now uses {id}.', { id: m.id })); } catch (e) { toast(e.message, true); } return; }
  const what = j.python ? ltf('Datasetup will download the model {id} ({gb} GB), into its own folder. This needs an internet connection and can take several minutes.', { id: m.id, gb: m.gb })
    : m.have ? lt('Datasetup will make a Python environment with onnxruntime (with an NVIDIA card: the graphics-card build, which brings NVIDIA’s CUDA and cuDNN libraries with it, about 1 GB to download), into its own folder. This needs an internet connection and can take several minutes.')
    : ltf('Datasetup will make a Python environment with onnxruntime (with an NVIDIA card: the graphics-card build, which brings NVIDIA’s CUDA and cuDNN libraries with it, about 1 GB to download) and download the model {id} ({gb} GB), into its own folder. This needs an internet connection and can take several minutes.', { id: m.id, gb: m.gb });
  const terms = (m.have ? '' : '\n\n' + ltf('The model comes from {repo} on Hugging Face, under the {licence}.', { repo: m.repo, licence: licenceWords(m.licence) }) + ' ' + m.about)
    + (j.python ? '' : '\n\n' + lt('onnxruntime is Microsoft’s, under the MIT License. NVIDIA’s libraries, fetched only when an NVIDIA card is found, come under NVIDIA’s own licence terms.'));
  if (await ask(what + (j.model_setting ? ' ' + lt('The tagger will then use this model instead of the one you named.') : '') + terms, [['yes', j.python ? lt('Download it') : lt('Set up'), true], ['no', lt('Cancel')]]) !== 'yes') return;
  $('popTag').hidden = false; tgTyped = false;
  try { tgShow(await samApi('/api/tagger/setup?' + new URLSearchParams({ get: m.id }), 'POST')); } catch (e) { toast(ltf('Could not start: {why}', { why: e.message }), true); }
}
async function tgRemoveOne() {
  const m = tgChosen(); if (!MS || !m || !m.have) return;
  if (await ask(ltf('Delete the downloaded model {id}, freeing about {gb} GB? It can be downloaded again later.', { id: m.id, gb: m.gb }), [['yes', lt('Delete'), true], ['no', lt('Cancel')]]) !== 'yes') return;
  $('popTag').hidden = false;
  await withBusy(lt('Deleting…'), async () => { tgShow(await samApi('/api/tagger/remove?id=' + encodeURIComponent(m.id), 'POST')); toast(ltf('{id} was deleted.', { id: m.id })); });
}
async function tgRemove() {
  if (!MS) return;
  const j = tgInfo || {}, inUse = j.uses_own_python || j.uses_own_model;
  const text = (j.own_gb ? ltf('Delete the Python environment and every model that Datasetup fetched for the tagger, freeing about {gb} GB?', { gb: j.own_gb }) : lt('Delete the Python environment and every model that Datasetup fetched for the tagger?')) + ' '
    + (inUse ? lt('The tagger is running from it now, so auto-tagging will stop working until you set it up again.') : lt('What you named above is not touched, and the tagger keeps working from it.'));
  if (await ask(text, [['yes', lt('Delete'), true], ['no', lt('Cancel')]]) !== 'yes') return;
  $('popTag').hidden = false;
  await withBusy(lt('Deleting…'), async () => {
    try { tgShow(await samApi('/api/tagger/remove', 'POST')); toast(lt('Datasetup’s own set-up for the tagger was deleted.')); }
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
  $('bAtSkipClear').onclick = async () => { const n = tagsOf(S.atSkip).length; if (n && await ask(ltn(n, 'Empty the list of tags never suggested? The {n} tag on it would be suggested again.', 'Empty the list of tags never suggested? The {n} tags on it would be suggested again.'), [['yes', lt('Clear'), true], ['no', lt('Cancel')]]) === 'yes') setSetting('atSkip', ''); };
  $('bAtHereReset').onclick = () => { const n = Object.keys(S.atSkipHere || {}).length; setSetting('atSkipHere', {}); toast(n ? ltn(n, 'Forgotten for {n} image.', 'Forgotten for {n} images.') : lt('There were none.')); };
  showSkipList();
  $('bTgUse').onclick = tgUse; $('bTgOwn').onclick = tgOwn; $('bTgCancel').onclick = tgCancel; $('bTgRemove').onclick = tgRemove;
  $('bTgBrowse').onclick = () => samBrowse('tagger', 'tgFolder').then(() => { tgTyped = true; }); $('bTgModelBrowse').onclick = () => samBrowse('tagmodel', 'tgModel').then(() => { tgTyped = true; });
  for (const id of ['tgFolder', 'tgModel']) { $(id).oninput = () => { tgTyped = true; }; $(id).onkeydown = (e) => { if (e.key === 'Enter') tgUse(); }; }
  dragSize($('tgripAuto'), 'autoH', 'y', 1, 60, 900);
}

