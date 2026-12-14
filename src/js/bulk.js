// SPDX-License-Identifier: MIT
/* ============================================================ the selected images, bulk edits, the dataset's tags */
/* The right panel of Tags & captions has three faces: "This image" (its two text boxes), "Selected" (what the chosen
   images share and where they differ) and "Bulk" (add, remove, replace across many). Below them, a tab lists every
   tag of the dataset. Everything here changes the text held in memory, exactly as typing would: the images become
   unsaved, nothing is written until Save, and each action is one step for Undo. */
let panelMode = 'image', keepImage = false, bulkScope = 'selected', bulkIn = 'tags', panelTimer = 0;
const bulkUndo = [], bulkRedo = [], chipPick = { some: new Set(), data: new Set(), sugg: new Set(), only: new Set(), skip: new Set() };
function tagsOf(text) { return String(text).split(/[,\n]/).map(t => t.trim().replace(/\s+/g, ' ')).filter(Boolean); }
function joinTags(list) { return list.join(String(S.txtSep).includes(',') ? S.txtSep : ', '); }
function phraseRe(term, flags) { return new RegExp('(?<![\\p{L}\\p{N}])' + term.trim().replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&').replace(/[ _]+/g, '[ _]+') + '(?![\\p{L}\\p{N}])', flags); }
/* What an action does to one tag file's text. Each returns the text unchanged when it has nothing to do there, so
   that a file is only rewritten (and tidied) when it really changes. */
const tagFns = {
  add: (tags, pos, anchor) => (text) => {
    const list = tagsOf(text), have = new Set(list.map(normText)), fresh = tags.filter(t => !have.has(normText(t)) && have.add(normText(t)));
    if (!fresh.length) return text;
    if (pos === 'start') return joinTags(fresh.concat(list));
    if (pos === 'after') { const i = list.findIndex(t => normText(t) === normText(anchor)); if (i < 0) return text; list.splice(i + 1, 0, ...fresh); return joinTags(list); }
    return joinTags(list.concat(fresh));
  },
  remove: (tags) => (text) => { const gone = new Set(tags.map(normText)), list = tagsOf(text), kept = list.filter(t => !gone.has(normText(t))); return kept.length === list.length ? text : joinTags(kept); },
  replace: (from, to) => (text) => {
    const list = tagsOf(text), i = list.findIndex(t => normText(t) === normText(from)); if (i < 0) return text;
    const rest = list.filter(t => normText(t) !== normText(from)), have = new Set(rest.map(normText));
    rest.splice(Math.min(i, rest.length), 0, ...to.filter(t => !have.has(normText(t)) && have.add(normText(t))));
    return joinTags(rest);
  },
  front: (tags) => (text) => {
    const list = tagsOf(text), keys = tags.map(normText), moved = keys.map(k => list.find(t => normText(t) === k)).filter(Boolean); if (!moved.length) return text;
    const out = moved.concat(list.filter(t => !keys.includes(normText(t)))); return out.join('\n') === list.join('\n') ? text : joinTags(out);
  },
  implied: () => (text, e) => { const list = tagsOf(text), marks = redundancy(list, e, 'implied'), kept = list.filter((t, i) => !marks[i]); return kept.length === list.length ? text : joinTags(kept); },
  implyAdd: () => (text) => { const list = tagsOf(text), miss = impMissing(list); return miss.length ? joinTags(list.concat(miss)) : text; },
  redundant: () => (text, e) => { const list = tagsOf(text), marks = redundancy(list, e, 'classic'), kept = list.filter((t, i) => !(marks[i] && marks[i].kind === 'sure')); return kept.length === list.length ? text : joinTags(kept); },
  dedupe: () => (text) => { const seen = new Set(), list = tagsOf(text), kept = list.filter(t => !seen.has(normText(t)) && seen.add(normText(t))); return kept.length === list.length ? text : joinTags(kept); },
};
const capFns = {
  add: (words, pos) => (text) => { const w = words.trim(); if (!w || phraseRe(w, 'iu').test(text)) return text; const t = text.trim(); return !t ? w : pos === 'start' ? w + ' ' + t : t + ' ' + w; },
  remove: (words) => (text) => { const out = text.replace(phraseRe(words, 'giu'), '').replace(/[ \t]{2,}/g, ' ').replace(/ +([,.;:!?])/g, '$1').trim(); return out === text.trim() ? text : out; },
  replace: (from, to) => (text) => text.replace(phraseRe(from, 'giu'), () => to),
};
function bulkTargets() { return bulkScope === 'all' ? state.entries.slice() : bulkScope === 'filtered' ? state.entries.filter(e => !e.hide) : pickedEntries(); }
/* Run `fn` over the text of `kind` in each of `entries`. `sure` asks first, saying how many images would change. */
async function applyBulk(label, entries, kind, fn, sure) {
  await loadAllTexts();
  const items = [];
  for (const e of entries) {
    const t = textState(e), T = t[kind];
    if (!T.loaded) { try { await loadTexts(e); } catch (err) { continue; } }
    const after = fn(T.text, e); if (after !== T.text) items.push({ e, kind, before: T.text, after });
  }
  if (!items.length) { toast(ltn(entries.length, 'Nothing to change: {label} makes no difference to that image.', 'Nothing to change: {label} makes no difference to those images.', { label: label.toLowerCase() })); return 0; }
  if (sure && items.length > 1 && await ask(ltn(items.length, '{label}: this will change {n} image. Nothing is written until you save, and Undo takes it back.', '{label}: this will change {n} images. Nothing is written until you save, and Undo takes it back.', { label }), [['yes', lt('Apply'), true], ['no', lt('Cancel')]]) !== 'yes') return 0;
  for (const it of items) { const T = textState(it.e)[it.kind]; T.undo.push({ text: T.text, c: 0 }); if (T.undo.length > 300) T.undo.shift(); T.redo.length = 0; T.at = 0; T.text = it.after; }
  bulkUndo.push({ label, again: langAgain(label), items }); if (bulkUndo.length > 200) bulkUndo.shift(); bulkRedo.length = 0;
  afterBulk(items);
  toast(ltn(items.length, '{label}: {n} image changed.', '{label}: {n} images changed.', { label }));
  return items.length;
}
function afterBulk(items) {
  const cur = curEntry();
  for (const it of items) { updateRow(it.e); if (it.e === cur) { const ta = textBox(it.kind), T = textState(cur)[it.kind]; ta.value = T.text; renderBack(it.kind); textInfo(it.kind); } }
  applyFilter(); updateUi(); showPanels();
}
/* Undo or redo the last bulk action as a whole. An image whose text was changed again since is left as it is. */
function bulkStep(redo) {
  const from = redo ? bulkRedo : bulkUndo, to = redo ? bulkUndo : bulkRedo, op = from.pop(); if (!op) return;
  let skipped = 0;
  for (const it of op.items) {
    const T = textState(it.e)[it.kind], was = redo ? it.before : it.after, now = redo ? it.after : it.before;
    if (T.text !== was) { skipped++; continue; }
    const a = redo ? T.redo : T.undo, b = redo ? T.undo : T.redo;
    if (a.length && a[a.length - 1].text === now) a.pop();
    b.push({ text: was, c: 0 }); T.text = now; T.at = 0;
  }
  to.push(op); afterBulk(op.items);
  toast(redo ? (skipped ? ltn(skipped, 'Redid “{label}”; {n} image was left alone because the text had changed since.', 'Redid “{label}”; {n} images were left alone because the text had changed since.', { label: op.again ? op.again() : op.label }) : ltf('Redid “{label}”.', { label: op.again ? op.again() : op.label }))
    : (skipped ? ltn(skipped, 'Undid “{label}”; {n} image was left alone because the text had changed since.', 'Undid “{label}”; {n} images were left alone because the text had changed since.', { label: op.again ? op.again() : op.label }) : ltf('Undid “{label}”.', { label: op.again ? op.again() : op.label })));
}

/* Counts of tags: over the chosen images, and over the whole dataset. Key: the tag in lower case with spaces. */
function tagCounts(entries) {
  const m = new Map();
  for (const e of entries) { const t = texts.get(e.rel); if (!t || !t.tags.loaded) continue; const seen = new Set();
    for (const tag of tagsOf(t.tags.text)) { const k = normText(tag); if (seen.has(k)) continue; seen.add(k); const o = m.get(k); if (o) o.n++; else m.set(k, { label: tag, n: 1, key: k }); } }
  return m;
}
function chipColor(label) { const { re, color } = hlWords(); if (!re) return ''; re.lastIndex = 0; const m = re.exec(label); return m ? color.get(m[0].toLowerCase().replace(/[ _]+/g, ' ')) || '' : ''; }
/* Chips: a click only chooses a chip (Ctrl-click chooses several); what happens to them is decided by the buttons
   below. A chip never changes size. */
function renderChips(box, list, total, which, find, sort, none) {
  const q = normText(find), pick = chipPick[which];
  let rows = q ? list.filter(o => o.key.includes(q)) : list.slice();
  if (sort !== 'given') rows.sort(sort === 'name' ? (a, b) => a.key.localeCompare(b.key) : (a, b) => b.n - a.n || a.key.localeCompare(b.key));
  const more = Math.max(0, rows.length - 600); rows = rows.slice(0, 600);
  box.textContent = '';
  for (const k of [...pick]) if (!list.some(o => o.key === k)) pick.delete(k);
  for (const o of rows) {
    const b = document.createElement('button'); b.className = 'chip' + (pick.has(o.key) ? ' on' : ''); b.dataset.key = o.key;
    const c = chipColor(o.label); if (c) b.style.color = c;
    b.append(o.label); const i = document.createElement('i'); i.textContent = o.badge || (which === 'some' ? `${o.n}/${total}` : o.n); b.append(i);
    b.title = o.tip || ltn(total, '“{label}” is on {count} of {n} image. Click to choose it, click others to choose several, then use a button below.', '“{label}” is on {count} of {n} images. Click to choose it, click others to choose several, then use a button below.', { label: o.label, count: o.n });
    if (which === 'some' || which === 'data') b.addEventListener('contextmenu', (e) => chipMenu(e, o.label));
    b.onclick = (e) => {
      if (pick.has(o.key)) pick.delete(o.key); else pick.add(o.key);      // each click adds a chip to the choice or takes it out; the ✕ beside the buttons chooses none
      showPanels();
    };
    box.append(b);
  }
  if (more) { const n = document.createElement('span'); n.className = 'note'; n.textContent = ltf('+ {more} more: search to narrow them down', { more }); box.append(n); }
  else if (!rows.length) { const n = document.createElement('span'); n.className = 'note'; n.textContent = none !== undefined ? none : q ? lt('No tag matches that search.') : which === 'some' ? lt('The selected images have exactly the same tags.') : lt('No tags yet.'); box.append(n); }
}
/* The bar under the chips: what is chosen on the first line, then one row of buttons of equal width. */
function actBar(el, chosen, note, buttons) {
  el.textContent = ''; el.hidden = !chosen.length; if (!chosen.length) return;
  const head = document.createElement('div'); head.className = 'acthead';
  const b = document.createElement('b'); b.textContent = chosen.length === 1 ? chosen[0].label : ltn(chosen.length, '{n} tag', '{n} tags'); b.title = chosen.map(o => o.label).join(', ');
  const n = document.createElement('span'); n.className = 'note'; n.textContent = note;
  const x = document.createElement('button'); x.className = 'ic2'; x.innerHTML = ICON_X; x.title = lt('Choose none.'); x.onclick = () => { for (const k in chipPick) if (el.id.startsWith(k)) chipPick[k].clear(); showPanels(); };
  head.append(b, n, x); el.append(head);
  const row = document.createElement('div'); row.className = 'actrow';
  for (const [label, tip, fn, primary] of buttons) { if (!label) continue; const btn = document.createElement('button'); btn.textContent = label; btn.title = tip; if (primary) btn.className = 'primary';
    btn.onclick = async () => { try { await fn(); } finally { for (const k in chipPick) if (el.id.startsWith(k)) chipPick[k].clear(); showPanels(); } };      // what was chosen has been used: the next click starts a new choice
    row.append(btn); }
  el.append(row);
}
function filterBy(labels) {
  const f = $('tFilter'), terms = [].concat(labels).map(l => l.includes(',') ? `"${l}"` : l).join(', ');
  f.value = f.value.trim() ? f.value.replace(/[\s,]+$/, '') + ', ' + terms : terms; applyFilter(); toast(lt('Added to the filter.'));
}
async function renameTag(label, entries, sure) {
  const to = await askText(ltf('Rename the tag “{label}”. Several tags may be given, separated by commas; they take its place.', { label }), label, lt('Rename')); if (to === null) return;
  const list = tagsOf(to); if (!list.length || (list.length === 1 && list[0] === label)) return;
  await applyBulk(ltf('Rename “{label}”', { label }), entries, 'tags', tagFns.replace(label, list), sure);
}

function setPanelMode(m) { if (m === 'selected' && !manyPicked()) m = 'image'; keepImage = m === 'image' && manyPicked(); panelMode = m; showPanels(); }
/* Draw whatever of the panel is on screen. Asked for often, so it is put off for a moment and done once. */
function showPanels() { clearTimeout(panelTimer); panelTimer = setTimeout(drawPanels, 60); }
function drawPanels() {
  if (ws !== 'tags') return;
  const many = manyPicked();
  if (many && panelMode === 'image' && !keepImage) panelMode = 'selected';
  if (!many) { keepImage = false; if (panelMode === 'selected') panelMode = 'image'; }
  for (const [id, m] of [['bPmImage', 'image'], ['bPmSel', 'selected'], ['bPmBulk', 'bulk'], ['bPmAuto', 'auto'], ['bPmCap', 'caption']]) $(id).classList.toggle('on', panelMode === m);
  $('bPmSel').disabled = !many;
  $('pmImage').hidden = panelMode !== 'image'; $('pmSel').hidden = panelMode !== 'selected'; $('pmBulk').hidden = panelMode !== 'bulk'; $('pmAuto').hidden = panelMode !== 'auto'; $('pmCap').hidden = panelMode !== 'caption';
  const lowTags = S.lowTab === 'tags'; if (!lowTags) $('dataInfo').textContent = '';
  $('bLowHl').classList.toggle('on', !lowTags); $('bLowTags').classList.toggle('on', lowTags);
  $('lowHl').hidden = lowTags; $('lowTags').hidden = !lowTags;
  for (const el of document.querySelectorAll('.lowHlOnly')) el.hidden = lowTags; for (const el of document.querySelectorAll('.lowTagsOnly')) el.hidden = !lowTags;
  if (!lowTags && drawPanels.low !== 'hl') renderHl();          // its rows could not be measured while hidden
  drawPanels.low = lowTags ? 'tags' : 'hl';
  const need = (panelMode !== 'image' && panelMode !== 'auto' && panelMode !== 'caption') || lowTags;
  if (need && allTextsState !== 2) { loadAllTexts().then(() => { if (allTextsState === 2) showPanels(); }); }
  const ready = allTextsState === 2;
  if (panelMode === 'selected') drawSelected(ready);
  if (panelMode === 'bulk') drawBulk();
  if (panelMode === 'auto') drawAuto();
  if (panelMode === 'caption') drawCap();
  if (lowTags) drawDataTags(ready);
  updateUi();
}
function drawSelected(ready) {
  const list = pickedEntries(), N = list.length, counts = ready ? tagCounts(list) : new Map(), cur = curEntry();
  const order = cur && texts.get(cur.rel) && texts.get(cur.rel).tags.loaded ? tagsOf(texts.get(cur.rel).tags.text).map(normText) : [];
  const all = [...counts.values()].filter(o => o.n === N).sort((a, b) => (order.indexOf(a.key) + 1 || 1e9) - (order.indexOf(b.key) + 1 || 1e9));
  const some = [...counts.values()].filter(o => o.n < N);
  $('allInfo').textContent = ready ? ltf('{count} · type here to change all {n} images, then press Enter', { count: all.length, n: N }) : lt('Reading text files…');
  const ta = $('allText');
  if (document.activeElement !== ta) { ta.value = joinTags(all.map(o => o.label)); ta._keys = all.map(o => o.key); ta._labels = all.map(o => o.label); ta.readOnly = !ready; renderBackEl(ta); }
  $('someInfo').textContent = ready ? String(some.length) : '';
  renderChips($('someChips'), some, N, 'some', $('someFind').value, $('someSort').value);
  const chosen = some.filter(x => chipPick.some.has(x.key)), names = chosen.map(o => o.label), keys = new Set(chosen.map(o => o.key)), one = chosen.length === 1 ? chosen[0] : null;
  const tagsIn = (e) => new Set(tagCounts([e]).keys()), withAny = list.filter(e => { const t = tagsIn(e); return [...keys].some(k => t.has(k)); }), lacking = list.filter(e => { const t = tagsIn(e); return [...keys].some(k => !t.has(k)); });
  const what = one ? lq(one.label) : ltn(chosen.length, '{n} tag', '{n} tags');
  actBar($('someAct'), chosen, one ? ltf('on {count} of {n}', { count: one.n, n: N }) : lt('Ctrl-click chooses more'), chosen.length ? [
    [ltf('Add to {n}', { n: lacking.length }), one ? ltn(lacking.length, 'Add this tag, at the end, to the {n} selected image that does not have it.', 'Add this tag, at the end, to the {n} selected images that do not have it.') : ltn(lacking.length, 'Add these tags, at the end, to the {n} selected image that does not have them all.', 'Add these tags, at the end, to the {n} selected images that do not have them all.'), () => applyBulk(ltf('Add {what}', { what }), list, 'tags', tagFns.add(names, 'end')), true],
    [ltf('Remove from {n}', { n: withAny.length }), one ? ltn(withAny.length, 'Remove this tag from the {n} selected image that has it.', 'Remove this tag from the {n} selected images that have it.') : ltn(withAny.length, 'Remove these tags from the {n} selected image that has any of them.', 'Remove these tags from the {n} selected images that have any of them.'), () => applyBulk(ltf('Remove {what}', { what }), list, 'tags', tagFns.remove(names))],
    [one ? lt('Rename') : '', lt('Give this tag another name on the selected images that have it.'), () => renameTag(one.label, withAny)],
    [lt('Filter by'), one ? lt('Add this tag to the filter of the image list.') : lt('Add these tags to the filter of the image list.'), () => filterBy(names)],
  ] : []);
}
/* The "Tags in all" box was edited: work out what was taken out and what was put in, and do that to every image. */
async function commitAll() {
  const ta = $('allText'), list = pickedEntries(); if (ta.readOnly || !ta._keys) return;
  const now = tagsOf(ta.value), nowKeys = now.map(normText), was = ta._keys, wasLabels = ta._labels;
  const gone = wasLabels.filter((l, i) => !nowKeys.includes(was[i])), fresh = now.filter((l, i) => !was.includes(nowKeys[i]));
  ta._keys = null;
  if (!gone.length && !fresh.length) { showPanels(); return; }
  let fn, label;
  if (gone.length === 1 && fresh.length === 1 && was.length === now.length) { fn = tagFns.replace(gone[0], fresh); label = ltf('Rename “{from}” to “{to}”', { from: gone[0], to: fresh[0] }); }
  else { const rem = tagFns.remove(gone), add = tagFns.add(fresh, 'end'); fn = (t) => add(gone.length ? rem(t) : t); label = gone.length && fresh.length ? ltn(gone.length, 'Remove {n} tag, add {more}', 'Remove {n} tags, add {more}', { more: fresh.length }) : gone.length ? ltn(gone.length, 'Remove {n} tag', 'Remove {n} tags') : ltf('Add {n}', { n: fresh.length }); }
  await applyBulk(label, list, 'tags', fn);
  showPanels();
}
function drawBulk() {
  const n = { selected: pickedEntries().length, filtered: state.entries.filter(e => !e.hide).length, all: state.entries.length };
  for (const k of ['selected', 'filtered', 'all']) { const b = $('bScope' + k[0].toUpperCase() + k.slice(1)); b.classList.toggle('on', bulkScope === k); b.textContent = k === 'selected' ? ltf('Selected ({n})', { n: n[k] }) : k === 'filtered' ? ltf('Filtered ({n})', { n: n[k] }) : ltf('All ({n})', { n: n[k] }); }
  const cap = bulkIn === 'caption';
  $('bInTags').classList.toggle('on', !cap); $('bInCap').classList.toggle('on', cap);
  $('bInTags').textContent = ltf('Tags ({ext})', { ext: extOf('tags') }); $('bInCap').textContent = ltf('Captions ({ext})', { ext: extOf('caption') });
  $('bulkAnchorRow').hidden = cap || $('bulkPos').value !== 'after';
  $('bulkPos').querySelector('[value=after]').hidden = cap; if (cap && $('bulkPos').value === 'after') $('bulkPos').value = 'end';
  for (const el of document.querySelectorAll('.tagsOnly')) el.hidden = cap;
  $('bulkAdd').placeholder = cap ? lt('words to add to each caption') : lt('tags to add, separated by commas');
  $('bulkRemove').placeholder = cap ? lt('a word or phrase to take out') : lt('tags to remove, separated by commas');
  $('bulkFrom').placeholder = cap ? lt('this word or phrase') : lt('this tag'); $('bulkTo').placeholder = cap ? lt('that') : lt('that (one tag or several)');
}
async function bulkRun(what) {
  const entries = bulkTargets(), kind = bulkIn === 'caption' ? 'caption' : 'tags', sure = bulkScope !== 'selected' || entries.length > 1, v = (id) => $(id).value.trim();
  if (!entries.length) { toast(lt('There are no images to change.'), true); return; }
  let fn, label;
  if (kind === 'tags') {
    if (what === 'add') { const tags = tagsOf(v('bulkAdd')), pos = $('bulkPos').value; if (!tags.length) return need('bulkAdd'); if (pos === 'after' && !v('bulkAnchor')) return need('bulkAnchor'); fn = tagFns.add(tags, pos, v('bulkAnchor')); label = ltf('Add {what}', { what: tags.length === 1 ? lq(tags[0]) : ltn(tags.length, '{n} tag', '{n} tags') }); }
    if (what === 'remove') { const tags = tagsOf(v('bulkRemove')); if (!tags.length) return need('bulkRemove'); fn = tagFns.remove(tags); label = ltf('Remove {what}', { what: tags.length === 1 ? lq(tags[0]) : ltn(tags.length, '{n} tag', '{n} tags') }); }
    if (what === 'replace') { const from = tagsOf(v('bulkFrom'))[0], to = tagsOf(v('bulkTo')); if (!from) return need('bulkFrom'); if (!to.length) return need('bulkTo'); fn = tagFns.replace(from, to); label = ltf('Replace “{from}”', { from }); }
    if (what === 'front') { const tags = tagsOf(v('bulkFront')); if (!tags.length) return need('bulkFront'); fn = tagFns.front(tags); label = lt('Move to the front'); }
    if (what === 'dedupe') { fn = tagFns.dedupe(); label = lt('Remove duplicate tags'); }
    if (what === 'redundant') { fn = tagFns.redundant(); label = lt('Remove redundant tags'); }
    if (what === 'implied') { fn = tagFns.implied(); label = lt('Remove implied tags'); }
    if (what === 'implyAdd') { fn = tagFns.implyAdd(); label = lt('Add implied tags'); }
  } else {
    if (what === 'add') { if (!v('bulkAdd')) return need('bulkAdd'); fn = capFns.add(v('bulkAdd'), $('bulkPos').value); label = lt('Add to captions'); }
    if (what === 'remove') { if (!v('bulkRemove')) return need('bulkRemove'); fn = capFns.remove(v('bulkRemove')); label = ltf('Remove “{words}” from captions', { words: v('bulkRemove') }); }
    if (what === 'replace') { if (!v('bulkFrom')) return need('bulkFrom'); fn = capFns.replace(v('bulkFrom'), v('bulkTo')); label = ltf('Replace “{words}” in captions', { words: v('bulkFrom') }); }
  }
  if (fn) await applyBulk(label, entries, kind, fn, sure);
}
function lowShown() { return S.lowTab === 'tags'; }
function need(id) { $(id).focus(); toast(lt('Fill in the highlighted box first.'), true); }
function drawDataTags(ready) {
  const total = state.entries.length, counts = ready ? tagCounts(state.entries) : new Map(), list = [...counts.values()];
  $('dataInfo').textContent = !lowShown() ? '' : ready ? String(list.length) : lt('Reading…'); $('dataInfo').title = ltn(total, '{count} different tags across {n} image', '{count} different tags across {n} images', { count: list.length });
  renderChips($('dataChips'), list, total, 'data', $('dataFind').value, $('dataSort').value);
  const chosen = list.filter(x => chipPick.data.has(x.key)), names = chosen.map(o => o.label), keys = new Set(chosen.map(o => o.key)), one = chosen.length === 1 ? chosen[0] : null, sel = pickedEntries();
  const has = chosen.length ? state.entries.filter(e => { const t = tagCounts([e]); return [...keys].some(k => t.has(k)); }) : [], what = one ? lq(one.label) : ltn(chosen.length, '{n} tag', '{n} tags');
  actBar($('dataAct'), chosen, one ? ltf('on {count} of {n}', { count: one.n, n: total }) : lt('Ctrl-click chooses more'), chosen.length ? [
    [sel.length > 1 ? ltf('Add to selected ({n})', { n: sel.length }) : sel.length ? lt('Add to this image') : '', one ? lt('Add this tag, at the end, to the selected images that do not have it.') : lt('Add these tags, at the end, to the selected images that do not have them.'), () => applyBulk(ltf('Add {what}', { what }), sel, 'tags', tagFns.add(names, 'end')), true],
    [one ? lt('Rename') : '', lt('Give this tag another name on every image that has it.'), () => renameTag(one.label, has, true)],
    [ltf('Remove from {n}', { n: has.length }), one ? lt('Remove this tag from every image that has it.') : lt('Remove these tags from every image that has any of them.'), () => applyBulk(ltf('Remove {what} everywhere', { what }), has, 'tags', tagFns.remove(names), true)],
    [lt('Filter by'), one ? lt('Add this tag to the filter of the image list.') : lt('Add these tags to the filter of the image list.'), () => filterBy(names)],
  ] : []);
}
function wirePanels() {
  $('bPmImage').onclick = () => setPanelMode('image'); $('bPmSel').onclick = () => setPanelMode('selected'); $('bPmBulk').onclick = () => setPanelMode('bulk');
  $('bLowHl').onclick = () => setSetting('lowTab', 'hl'); $('bLowTags').onclick = () => setSetting('lowTab', 'tags');
  for (const id of ['someFind', 'someSort', 'dataFind', 'dataSort']) $(id).oninput = showPanels;
  const ta = $('allText');
  ta.addEventListener('input', () => renderBackEl(ta)); ta.addEventListener('scroll', () => { ta.previousElementSibling.scrollTop = ta.scrollTop; });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ta.blur(); } else if (e.key === 'Escape') { e.stopPropagation(); ta._keys = null; ta.blur(); } });
  ta.addEventListener('blur', () => { if (ta._keys) commitAll(); else showPanels(); });
  for (const k of ['selected', 'filtered', 'all']) $('bScope' + k[0].toUpperCase() + k.slice(1)).onclick = () => { bulkScope = k; showPanels(); };
  $('bInTags').onclick = () => { bulkIn = 'tags'; showPanels(); }; $('bInCap').onclick = () => { bulkIn = 'caption'; showPanels(); };
  $('bulkPos').onchange = showPanels;
  for (const [id, what] of [['bBulkAdd', 'add'], ['bBulkRemove', 'remove'], ['bBulkReplace', 'replace'], ['bBulkFront', 'front'], ['bBulkDedupe', 'dedupe'], ['bBulkRedundant', 'redundant'], ['bBulkImplied', 'implied'], ['bBulkImplyAdd', 'implyAdd']]) $(id).onclick = () => bulkRun(what);
  for (const [id, btn] of [['bulkAdd', 'bBulkAdd'], ['bulkAnchor', 'bBulkAdd'], ['bulkRemove', 'bBulkRemove'], ['bulkFrom', 'bBulkReplace'], ['bulkTo', 'bBulkReplace'], ['bulkFront', 'bBulkFront']]) $(id).onkeydown = (e) => { if (e.key === 'Enter') $(btn).click(); };
  dragSize($('tgripAll'), 'allBoxH', 'y', 1, 50, 600); dragSize($('tgripSome'), 'someH', 'y', 1, 60, 900);
}

