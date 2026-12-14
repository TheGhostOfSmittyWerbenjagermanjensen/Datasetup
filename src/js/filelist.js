// SPDX-License-Identifier: MIT
/* ============================================================ file list */
let thumbObserver = null; const thumbQueue = []; let thumbBusy = 0;
function buildList() {
  const list = $('list'); list.textContent = ''; thumbQueue.length = 0; thumbAhead = 0;
  if (thumbObserver) thumbObserver.disconnect();
  thumbObserver = new IntersectionObserver((items) => {
    for (const it of items) if (it.isIntersecting) { thumbObserver.unobserve(it.target); thumbQueue.push(it.target._entry); pumpThumbs(); }
  }, { root: list, rootMargin: '200px' });
  state.entries.forEach((e, i) => {
    const row = document.createElement('div'); row.className = 'row'; row._entry = e;
    const c = document.createElement('canvas'); c.width = c.height = thumbPx();
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = e.rel; nm.title = e.rel;
    const tags = document.createElement('div'); tags.className = 'tags';
    const pk = document.createElement('input'); pk.type = 'checkbox'; pk.className = 'pk tk'; pk.title = lt('Select this image along with the others that are ticked, or take it out of the selection.'); pk.setAttribute('aria-label', e.rel);
    pk.addEventListener('click', (ev) => { ev.stopPropagation(); rowClick(state.entries.indexOf(e), { ctrlKey: true }); paintPicked(); });
    row.append(c, pk, nm, tags); e.row = row; e.thumb = c; e.pk = pk;
    row.addEventListener('click', (ev) => rowClick(state.entries.indexOf(e), ev));
    row.addEventListener('contextmenu', (ev) => revealMenu(ev, e));
    list.append(row); thumbObserver.observe(row); updateRow(e);
  });
  applyFilter(); setTimeout(pumpThumbs, 300);
}
/* Up to thumbMany images are read and shrunk at a time. A row that has scrolled out of sight before its turn came
   is put back on watch rather than drawn, so that scrolling far down a long list does not wait for all it passed. */
const thumbMany = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) >> 1));
function thumbNear(e) {
  if (!e.row || !e.row.isConnected) return false;
  const a = e.row.getBoundingClientRect(), b = $('list').getBoundingClientRect();
  return a.bottom > b.top - 400 && a.top < b.bottom + 400;
}
function pumpThumbs() {
  while (thumbBusy < thumbMany && thumbQueue.length) {
    const e = thumbQueue.shift();
    if (!e.row || !e.row.isConnected || e.row._asked) continue;
    if (!thumbNear(e)) { if (thumbObserver) thumbObserver.observe(e.row); continue; }
    thumbStart(e);
  }
  /* With nothing in sight left to draw, the rest of the folder is drawn ahead, two images at a time, so that
     scrolling later finds the thumbnails there. It can be switched off in Settings, and stops after thumbCfg.ahead images, or once the kept copies
     fill half their allowance, so that a very large folder is not read from end to end. */
  while (S.thumbAhead && thumbBusy < 2 && !thumbQueue.length && thumbAhead < thumbCfg.ahead && thumbBytes < thumbCap / 2) {
    const e = state.entries.find(x => x.row && !x.row._asked && !x.hide);
    if (!e) break;
    thumbAhead++; thumbStart(e);
  }
}
const thumbCfg = { ahead: 1000 }; let thumbAhead = 0;
function thumbStart(e) {
  e.row._asked = true; thumbBusy++;
  drawThumb(e, e.thumb, S.listMode === 'grid').then(() => { thumbBusy--; pumpThumbs(); });
}
function isDirty(d) { return !!d && d.stateId !== d.savedId; }
function anyDirty() { if (inpPending) return true; for (const d of docs.values()) if (isDirty(d)) return true; for (const rel of texts.keys()) if (textDirty(rel)) return true; return false; }
function updateRow(e) {
  if (!e.row) return;
  const tags = e.row.querySelector('.tags'); tags.textContent = '';
  const d = docs.get(e.rel);
  /* One badge per thing an image has. Green: its file is there and saved. Orange with a dot: unsaved changes.
     The things of the other workspace are shown only while they are unsaved. */
  const badge = (label, dirty, tip) => { const s = document.createElement('span'); s.className = 'tag ' + (dirty ? 'dirty' : 'mask'); s.textContent = (dirty ? '• ' : '') + label; s.title = tip; tags.append(s); };
  const T = texts.get(e.rel), md = isDirty(d), td = !!T && T.tags.text !== T.tags.saved, cd = !!T && T.caption.text !== T.caption.saved;
  if (md || (ws !== 'tags' && e.hasMask)) badge(lt('mask'), md, md ? lt('Unsaved changes to the mask.') : lt('This image has a mask file.'));
  if (td || (ws === 'tags' && e.has && e.has.tags)) badge(lt('tags'), td, td ? lt('Unsaved changes to the tags.') : lt('This image has a tags file.'));
  if (cd || (ws === 'tags' && e.has && e.has.caption)) badge(lt('caption'), cd, cd ? lt('Unsaved changes to the caption.') : lt('This image has a caption file.'));
  e.tokShown = false;
  if (tokLongOn()) { const over = tokOver(e); if (over) for (const kind in over) if (over[kind]) { const k = document.createElement('span'); k.className = 'tag over'; k.textContent = kind === 'tags' ? ltf('tags {n}', { n: over[kind] }) : ltf('caption {n}', { n: over[kind] }); k.title = kind === 'tags' ? ltf('Its tags are {n} tokens, above the {max} set in Settings.', { n: over[kind], max: tokLimit() }) : ltf('Its caption is {n} tokens, above the {max} set in Settings.', { n: over[kind], max: tokLimit() }); tags.append(k); e.tokShown = true; } }
  if (dupKeeps(e)) { const k = document.createElement('span'); k.className = 'tag keep'; k.textContent = lt('keep'); k.title = lt('The one proposed to stay when the others of its set are put away.'); tags.append(k); }
  e.row.classList.toggle('cur', state.entries[state.cur] === e);
  e.row.classList.toggle('sel', manyPicked() && picked.has(e.rel));
}
/* The switches under "Filter by name": any number may be on, and an image is listed only if it passes every one.
   Which are on offer depends on the workspace, and "over the token limit" on tokens being counted. */
const filt = new Set();
const FILT_NAMES = { mask: ltx('With mask'), nomask: ltx('No mask'), notags: ltx('No tags'), nocap: ltx('No caption'), dirty: ltx('Unsaved'), long: () => ltf('Over {max} tokens', { max: tokLimit() }), dupes: ltx('Duplicates'),
  small: () => ltf('Much too small for {size}', { size: ovSizeWords() }), odd: ltx('Unusual shape'), thin: () => ltf('Under {tags} tags or {words} caption words', { tags: ovThinTags(), words: ovThinWords() }), rare: ltx('A tag used once') };
const FILT_OV = ['small', 'odd', 'thin', 'rare'];       // switched on from the overview only, and shown in the row while they are on
function filtOffered(k) { if (FILT_OV.includes(k)) return filt.has(k) && (k === 'small' || k === 'odd' || ws === 'tags'); return ws === 'tags' ? (k === 'notags' || k === 'nocap' || k === 'dirty' || k === 'dupes' || (k === 'long' && !!tokKind())) : (k === 'mask' || k === 'nomask' || k === 'dirty'); }
function filtOn(k) { return filt.has(k) && filtOffered(k); }
function setFilters(list) { filt.clear(); for (const k of list) filt.add(k); kindOptions(); applyFilter(); }
function filtToggle(k) {
  if (filt.has(k)) filt.delete(k); else { filt.add(k); if (k === 'mask') filt.delete('nomask'); if (k === 'nomask') filt.delete('mask'); }      // those two together would list nothing
  kindOptions(); applyFilter();
}
/* Show the switches on offer, which of them are on, and a line naming those. */
function kindOptions() {
  const on = [];
  for (const b of document.querySelectorAll('#fChips .fc')) { const k = b.dataset.f, offered = filtOffered(k); b.hidden = !offered; b.classList.toggle('on', offered && filt.has(k)); b.setAttribute('aria-pressed', offered && filt.has(k) ? 'true' : 'false'); if (offered && filt.has(k)) on.push(k); }
  $('fcGap').hidden = ws !== 'tags'; $('fSumRow').hidden = !on.length;
  const sum = $('fSum'); sum.textContent = '';
  on.forEach((k, i) => { if (i) sum.append(' · '); const b = document.createElement('b'); b.textContent = typeof FILT_NAMES[k] === 'function' ? FILT_NAMES[k]() : lt(FILT_NAMES[k]); if (k === 'dupes') b.className = 'mode'; sum.append(b); });
  sum.title = on.length ? lt('Listed: the images for which all of this holds.') + ' ' + sum.textContent : '';
}
function wireFilters() { for (const b of document.querySelectorAll('#fChips .fc')) b.onclick = () => filtToggle(b.dataset.f); $('fcClear').onclick = () => setFilters([]); kindOptions(); }
function applyFilter() {
  const q = $('fText').value.trim().toLowerCase();
  const tq = ws === 'tags' ? parseQuery($('tFilter').value) : null, byText = !!tq && (tq.inc.length + tq.exc.length > 0);
  if (byText && allTextsState !== 2) loadAllTexts().then(() => { if (allTextsState === 2) applyFilter(); });
  const dupes = filtOn('dupes') ? dupReady() : null;         // null: another filter; false: still looking
  const long = filtOn('long') ? tokLongReady() : null;
  const over = ovFilterOn() ? ovReady() : null;               // and for the overview's four       // the same for "Over the token limit"
  for (const e of state.entries) {
    let ok = !q || e.rel.toLowerCase().includes(q);
    if (ok && dupes !== null) ok = dupes && dup.inSet.has(e.rel);
    if (ok && long !== null) ok = long && !!tokOver(e);
    if (ok && over !== null) ok = over && (!filtOn('small') || ovSmall(e)) && (!filtOn('odd') || ovOdd(e)) && (!filtOn('thin') || ovThin(e)) && (!filtOn('rare') || ovRare(e));
    if (ok && filtOn('mask')) ok = e.hasMask;
    if (ok && filtOn('nomask')) ok = !e.hasMask;
    if (ok && filtOn('dirty')) ok = entryDirty(e);
    if (ok && filtOn('notags')) ok = !(e.has && e.has.tags);
    if (ok && filtOn('nocap')) ok = !(e.has && e.has.caption);
    if (ok && byText && allTextsState === 2) ok = textMatch(e, tq);
    e.hide = !ok;
    if (e.row) e.row.style.display = ok ? '' : 'none';
    if (long !== null || e.tokShown) updateRow(e);
  }
  dupArrange();
  filterCount(); if (panelMode === 'bulk') showPanels();
}

