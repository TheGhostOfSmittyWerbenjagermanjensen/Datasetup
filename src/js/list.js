// SPDX-License-Identifier: MIT
/* ============================================================ list or grid, choosing several images, the text filter */
/* The image list can be shown as rows or as a grid of thumbnails, in either workspace. In Tags & captions several
   images can be chosen together (Ctrl-click, Shift-click, Ctrl+A); the one on screen is always among them. */
const picked = new Set();          // rels chosen together
let pickAnchor = -1, showAll = false, textsEra = 0, allTextsState = 0, allTextsPromise = null, gridTimer = 0;
function pickedEntries() { return state.entries.filter(e => picked.has(e.rel)); }
function manyPicked() { return ws === 'tags' && picked.size > 1; }
function rowClick(i, ev) {
  const e = state.entries[i], extend = ws === 'tags' && (ev.ctrlKey || ev.metaKey || ev.shiftKey);
  if (!extend) { picked.clear(); picked.add(e.rel); pickAnchor = i; showAll = false; }
  else if (ev.shiftKey && pickAnchor >= 0) {
    picked.clear();
    for (let k = Math.min(pickAnchor, i); k <= Math.max(pickAnchor, i); k++) if (!state.entries[k].hide) picked.add(state.entries[k].rel);
    picked.add(e.rel);
  } else if (picked.has(e.rel)) {
    if (picked.size > 1) { picked.delete(e.rel); if (state.cur === i) { paintPicked(); gotoIndex(state.entries.findIndex(x => picked.has(x.rel))); return; } paintPicked(); }
    return;
  } else { const c = curEntry(); if (c) picked.add(c.rel); picked.add(e.rel); pickAnchor = i; }
  paintPicked(); gotoIndex(i);
}
function pickAll() {
  const vis = state.entries.filter(e => !e.hide); if (!vis.length) return;
  picked.clear(); for (const e of vis) picked.add(e.rel);
  paintPicked();
  if (!picked.has((curEntry() || {}).rel)) gotoIndex(state.entries.indexOf(vis[0]));
}
function pickOnly() { const c = curEntry(); picked.clear(); if (c) picked.add(c.rel); showAll = false; paintPicked(); }
function paintPicked() {
  const many = manyPicked();
  for (const e of state.entries) if (e.row) { e.row.classList.toggle('sel', many && picked.has(e.rel)); e.row.classList.toggle('cur', e === curEntry()); if (e.pk) e.pk.checked = picked.has(e.rel); }
  $('bPickNone').disabled = !many;
  const bar = $('selBar'); bar.hidden = !many;
  if (many) {
    const list = pickedEntries(), at = list.indexOf(curEntry());
    $('selCount').textContent = showAll ? ltf('{n} selected', { n: list.length }) : ltf('{i} of {n} selected', { i: at + 1, n: list.length });
    $('selName').textContent = showAll ? lt('click one to open it on its own') : (curEntry() || {}).rel || '';
    $('bSelPrev').disabled = showAll || at <= 0; $('bSelNext').disabled = showAll || at >= list.length - 1;
    $('bShowOne').classList.toggle('on', !showAll); $('bShowAll').classList.toggle('on', showAll);
  } else showAll = false;
  const grid = $('selGrid'), want = many && showAll;
  if (want) renderSelGrid(); else { grid.hidden = true; grid.textContent = ''; grid._key = ''; }
  if (crop) cropShow();
  setInset(); filterCount(); showPanels();
}
/* The chosen images side by side in the middle. The tiles are as large as lets them all fit; past that, it scrolls. */
function renderSelGrid() {
  const grid = $('selGrid'), list = pickedEntries(), key = list.map(e => e.rel).join('\n') + dupSelKey();
  grid.hidden = false;
  const W = grid.clientWidth - 24, H = grid.clientHeight - 24, n = list.length;
  let cols = 1;
  for (; cols < n; cols++) { const w = (W - (cols - 1) * 10) / cols; if (Math.ceil(n / cols) * (w + 10) - 10 <= H || w < 170) break; }
  grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
  if (grid._key !== key) {
    grid._key = key; grid.textContent = '';
    const era = ++thumbEra, px = Math.min(1024, Math.round(Math.max(170, W / cols) * Math.min(2, dpr || 1)));
    const jobs = [];
    for (const e of list) {
      const tile = document.createElement('div'); tile.className = 'tile'; tile._entry = e;
      const c = document.createElement('canvas'); c.width = c.height = px;
      const nm = document.createElement('span'); nm.textContent = e.rel;
      tile.append(c, nm); tile.addEventListener('contextmenu', (ev) => revealMenu(ev, e)); tile.onclick = () => { showAll = false; paintPicked(); gotoIndex(state.entries.indexOf(e)); };
      grid.append(tile); jobs.push([e, c]);
    }
    dupDress(grid);
    (async () => { for (const [e, c] of jobs) { if (era !== thumbEra) return; await drawThumb(e, c, true); } })();
  }
  for (const t of grid.children) t.classList.toggle('cur', t._entry === curEntry());
}
let thumbEra = 0;
/* Small copies of the images already made, so that a list drawn again (list to grid and back, a new sort, a new
   thumbnail size) does not read and decode every full image once more. One per image, the largest asked for so far;
   the least recently used go once the copies together pass thumbCap bytes. */
const thumbs = new Map(); let thumbBytes = 0; const thumbCap = 256 * 1024 * 1024;
function thumbDrop(e) { const t = thumbs.get(e); if (!t) return; thumbs.delete(e); thumbBytes -= t.bytes; try { t.bmp.close(); } catch (err) {} }
function thumbClear() { for (const e of [...thumbs.keys()]) thumbDrop(e); }
async function thumbOf(e, need) {
  let t = thumbs.get(e);
  if (t && t.w >= need) { thumbs.delete(e); thumbs.set(e, t); return t.bmp; }
  const bmp = await bitmap(await backend.readImage(e), { resizeWidth: need, resizeQuality: need > 80 ? 'medium' : 'low' });
  if (!state.entries.includes(e)) return bmp;               // the folder changed meanwhile: draw it, do not keep it
  thumbDrop(e); t = { bmp, w: need, bytes: bmp.width * bmp.height * 4 }; thumbs.set(e, t); thumbBytes += t.bytes;
  for (const old of thumbs.keys()) { if (thumbBytes <= thumbCap || old === e) break; thumbDrop(old); }
  return bmp;
}
async function drawThumb(e, c, contain) {
  try {
    const px = c.width, bmp = await thumbOf(e, Math.max(80, px));
    const s = contain ? Math.min(px / bmp.width, px / bmp.height) : Math.max(px / bmp.width, px / bmp.height);
    const g = c.getContext('2d'); g.clearRect(0, 0, px, px); g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, (px - bmp.width * s) / 2, (px - bmp.height * s) / 2, bmp.width * s, bmp.height * s);
    if (!thumbs.has(e) || thumbs.get(e).bmp !== bmp) bmp.close();
    memPaintSoon();
  } catch (err) {}
}
function thumbPx() { return S.listMode === 'grid' ? Math.min(512, Math.round(S.gridSize * Math.min(2, window.devicePixelRatio || 1))) : 40; }
function applyListMode(rebuild) {
  const grid = S.listMode === 'grid';
  $('list').classList.toggle('grid', grid); $('list').style.setProperty('--ts', clamp(S.gridSize, 56, 320) + 'px');
  $('bList').classList.toggle('on', !grid); $('bGrid').classList.toggle('on', grid); $('gridSize').style.visibility = grid ? 'visible' : 'hidden';
  if (rebuild && state.entries.length) { buildList(); const c = curEntry(); if (c && c.row) c.row.scrollIntoView({ block: 'nearest' }); }
}

/* The filter of Tags & captions: words and tags separated by commas. A term with a minus in front must be absent;
   a term in double quotes may hold a comma. It looks in the tags and in the caption, unsaved edits included. */
/* The text filter's language. Commas (or lines) separate conditions, joined by All or Any. Within one condition,
   "|" or the word OR gives alternatives and the word AND joins terms, AND binding tighter; a minus or the word NOT
   in front means absent. The words count as such only in capitals. "*" stands for any run of characters and "?"
   for one. Inside double quotes everything is taken as written: commas, these words, and the two signs.
   -> { parts: [[[{ text, neg, wild }]]] (conditions > alternatives > terms), inc, exc (all terms, for counting) } */
function parseQuery(q) {
  const kept = []; let masked = '', cur = '', quoted = false;
  for (const ch of String(q)) {
    if (ch === '"') { if (quoted) { masked += '\u0001' + kept.length + '\u0001'; kept.push(cur); } else { masked += cur; } cur = ''; quoted = !quoted; }
    else cur += ch;
  }
  masked += cur;                                           // a quote left open counts as not there
  const parts = [], inc = [], exc = [];
  for (const cond of masked.split(/[,\n]/)) {
    const alts = [];
    for (const alt of cond.split(/\||(?<=^|\s)OR(?=\s|$)/)) {
      const terms = [];
      for (let raw of alt.split(/(?<=^|\s)AND(?=\s|$)/)) {
        raw = raw.trim(); let neg = false;
        if (/^NOT\s/.test(raw)) { neg = true; raw = raw.slice(3).trim(); } else if (raw.length > 1 && raw[0] === '-') { neg = true; raw = raw.slice(1); }
        const literal = raw.includes('\u0001'), text = normText(raw.replace(/\u0001(\d+)\u0001/g, (m, n) => kept[+n]));
        if (!text) continue;
        const t = { text, neg, wild: !literal && /[*?]/.test(text) }; terms.push(t); (neg ? exc : inc).push(text);
      }
      if (terms.length) alts.push(terms);
    }
    if (alts.length) parts.push(alts);
  }
  return { parts, inc, exc };
}
function normText(s) { return String(s).toLowerCase().replace(/_/g, ' ').replace(/\s+/g, ' ').trim(); }
const wordRes = new Map();
function wordRe(term) {
  let re = wordRes.get(term);
  if (!re) { re = new RegExp('(?<![\\p{L}\\p{N}])' + term.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'u'); if (wordRes.size > 500) wordRes.clear(); wordRes.set(term, re); }
  return re;
}
/* A term with * or ? as a pattern: "whole" for a whole tag, "word" between word boundaries, "part" anywhere. */
function wildRe(term, how) {
  const key = how + '\n' + term; let re = wordRes.get(key);
  if (!re) {
    const body = term.replace(/[.+^${}()|[\]\\\/]/g, '\\$&').replace(/\*/g, '[^,]*').replace(/\?/g, '[^,]');
    re = new RegExp(how === 'whole' ? '^' + body + '$' : how === 'word' ? '(?<![\\p{L}\\p{N}])' + body + '(?![\\p{L}\\p{N}])' : body, 'u');
    if (wordRes.size > 500) wordRes.clear(); wordRes.set(key, re);
  }
  return re;
}
function textMatch(e, q) {
  const t = texts.get(e.rel);
  const tagList = t && t.tags.loaded ? t.tags.text.toLowerCase().replace(/_/g, ' ').split(/[,\n]/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean) : [];
  const tagText = tagList.join(', '), cap = t && t.caption.loaded ? normText(t.caption.text) : '', how = S.filtMatch;
  const plain = how === 'part' ? (term) => tagText.includes(term) || cap.includes(term)
    : how === 'word' ? (term) => wordRe(term).test(tagText) || wordRe(term).test(cap)
    : (term) => tagList.includes(term) || wordRe(term).test(cap);
  const wild = how === 'part' ? (term) => wildRe(term, 'part').test(tagText) || wildRe(term, 'part').test(cap)
    : how === 'word' ? (term) => wildRe(term, 'word').test(tagText) || wildRe(term, 'word').test(cap)
    : (term) => { const re = wildRe(term, 'whole'); return tagList.some(x => re.test(x)) || wildRe(term, 'word').test(cap); };
  const holds = (alts) => alts.some(terms => terms.every(x => (x.wild ? wild(x.text) : plain(x.text)) !== x.neg));
  /* A condition that is one absent term must hold whether All or Any is chosen, as it always has. */
  const bans = q.parts.filter(a => a.length === 1 && a[0].length === 1 && a[0][0].neg), rest = q.parts.filter(a => !bans.includes(a));
  if (!bans.every(holds)) return false;
  if (!rest.length) return true;
  return S.filtMode === 'any' ? rest.some(holds) : rest.every(holds);
}
/* Read every text file once, so the filter can look through them. */
function loadAllTexts() {
  if (allTextsState) return allTextsPromise;
  if (!backend) { allTextsState = 2; return allTextsPromise = Promise.resolve(); }      // no folder is open, so there is nothing to read
  allTextsState = 1;
  const era = textsEra;
  allTextsPromise = (async () => {
    try {
      if (backend.kind === 'http') {
        const j = await (await api('/api/texts?sub=' + (S.subfolders ? 1 : 0) + '&skip=' + encodeURIComponent(skipDirs().join('|')) + '&exts=' + encodeURIComponent(textExts().join(',')))).json();
        if (era !== textsEra) return;
        for (const e of state.entries) {
          const got = j.texts[e.rel] || {}, t = textState(e);
          for (const kind in TEXT_KINDS) { const T = t[kind], ext = extOf(kind); if (T.loaded) continue; if (ext in got) { T.text = T.saved = got[ext]; T.exists = true; T.loaded = true; } else if (!(e.has && e.has[kind])) T.loaded = true; }
        }
      } else {
        let n = 0;
        for (const e of state.entries) {
          if (era !== textsEra) return;
          if (e.has && (e.has.tags || e.has.caption)) { try { await loadTexts(e); } catch (err) {} if (++n % 25 === 0) $('tfCount').textContent = lt('Reading text files…') + ' ' + n; }
          else { const t = textState(e); for (const kind in TEXT_KINDS) t[kind].loaded = true; }
        }
      }
      if (era === textsEra) allTextsState = 2;
    } catch (err) { console.error(err); if (era === textsEra) { allTextsState = 0; toast(ltf('Could not read the text files for the filter: {error}', { error: err.message || err }), true); } }
  })();
  return allTextsPromise;
}
function filterCount() {
  const el = $('tfCount'); if (!el) return;
  if (allTextsState === 1) { if (!el.textContent.startsWith(lt('Reading text files…'))) el.textContent = lt('Reading text files…'); return; }
  const vis = state.entries.filter(e => !e.hide).length;
  el.textContent = state.entries.length ? `${vis}/${state.entries.length}` : ''; el.title = el.textContent ? ltf('{shown} of the {n} images are listed.', { shown: vis, n: state.entries.length }) : '';
}
function wireList() {
  $('bList').onclick = () => setSetting('listMode', 'list'); $('bGrid').onclick = () => setSetting('listMode', 'grid');
  $('bFiltAll').onclick = () => setSetting('filtMode', 'all'); $('bFiltAny').onclick = () => setSetting('filtMode', 'any');
  $('tFilter').oninput = applyFilter;
  $('bSelPrev').onclick = () => stepImage(-1); $('bSelNext').onclick = () => stepImage(1);
  $('bShowOne').onclick = () => { showAll = false; paintPicked(); }; $('bShowAll').onclick = () => { showAll = true; paintPicked(); };
  dragSize($('fgripW'), 'filesW', 'x', 1, 170, 900);
  new ResizeObserver(() => { if (!$('selGrid').hidden) renderSelGrid(); }).observe($('selGrid'));
  /* A click on the image takes the caret out of whatever box it was in, so that keys act on the images again. */
  $('stage').addEventListener('pointerdown', () => { const el = document.activeElement; if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) el.blur(); }, true);
  applyListMode(false); showFiltMode();
}
function showFiltMode() { $('bFiltAll').classList.toggle('on', S.filtMode !== 'any'); $('bFiltAny').classList.toggle('on', S.filtMode === 'any'); }

