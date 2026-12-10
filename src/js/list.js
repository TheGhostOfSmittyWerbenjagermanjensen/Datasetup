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
  for (const e of state.entries) if (e.row) { e.row.classList.toggle('sel', many && picked.has(e.rel)); e.row.classList.toggle('cur', e === curEntry()); }
  const bar = $('selBar'); bar.hidden = !many;
  if (many) {
    const list = pickedEntries(), at = list.indexOf(curEntry());
    $('selCount').textContent = showAll ? `${list.length} selected` : `${at + 1} of ${list.length} selected`;
    $('selName').textContent = showAll ? 'click one to open it on its own' : (curEntry() || {}).rel || '';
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
      tile.append(c, nm); tile.onclick = () => { showAll = false; paintPicked(); gotoIndex(state.entries.indexOf(e)); };
      grid.append(tile); jobs.push([e, c]);
    }
    dupDress(grid);
    (async () => { for (const [e, c] of jobs) { if (era !== thumbEra) return; await drawThumb(e, c, true); } })();
  }
  for (const t of grid.children) t.classList.toggle('cur', t._entry === curEntry());
}
let thumbEra = 0;
async function drawThumb(e, c, contain) {
  try {
    const px = c.width, bmp = await bitmap(await backend.readImage(e), { resizeWidth: Math.max(80, px), resizeQuality: px > 80 ? 'medium' : 'low' });
    const s = contain ? Math.min(px / bmp.width, px / bmp.height) : Math.max(px / bmp.width, px / bmp.height);
    const g = c.getContext('2d'); g.clearRect(0, 0, px, px);
    g.drawImage(bmp, (px - bmp.width * s) / 2, (px - bmp.height * s) / 2, bmp.width * s, bmp.height * s); bmp.close();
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
function parseQuery(q) {
  const terms = []; let cur = '', quoted = false;
  for (const ch of String(q)) { if (ch === '"') quoted = !quoted; else if ((ch === ',' || ch === '\n') && !quoted) { terms.push(cur); cur = ''; } else cur += ch; }
  terms.push(cur);
  const inc = [], exc = [];
  for (let t of terms) { t = t.trim(); const neg = t.length > 1 && t[0] === '-'; if (neg) t = t.slice(1); t = normText(t); if (t) (neg ? exc : inc).push(t); }
  return { inc, exc };
}
function normText(s) { return String(s).toLowerCase().replace(/_/g, ' ').replace(/\s+/g, ' ').trim(); }
const wordRes = new Map();
function wordRe(term) {
  let re = wordRes.get(term);
  if (!re) { re = new RegExp('(?<![\\p{L}\\p{N}])' + term.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'u'); if (wordRes.size > 500) wordRes.clear(); wordRes.set(term, re); }
  return re;
}
function textMatch(e, q) {
  const t = texts.get(e.rel);
  const tagList = t && t.tags.loaded ? t.tags.text.toLowerCase().replace(/_/g, ' ').split(/[,\n]/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean) : [];
  const tagText = tagList.join(', '), cap = t && t.caption.loaded ? normText(t.caption.text) : '';
  const hit = S.filtMatch === 'part' ? (term) => tagText.includes(term) || cap.includes(term)
    : S.filtMatch === 'word' ? (term) => wordRe(term).test(tagText) || wordRe(term).test(cap)
    : (term) => tagList.includes(term) || wordRe(term).test(cap);
  if (q.exc.some(hit)) return false;
  if (!q.inc.length) return true;
  return S.filtMode === 'any' ? q.inc.some(hit) : q.inc.every(hit);
}
/* Read every text file once, so the filter can look through them. */
function loadAllTexts() {
  if (allTextsState) return allTextsPromise;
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
          if (e.has && (e.has.tags || e.has.caption)) { try { await loadTexts(e); } catch (err) {} if (++n % 25 === 0) $('tfCount').textContent = `Reading text files… ${n}`; }
          else { const t = textState(e); for (const kind in TEXT_KINDS) t[kind].loaded = true; }
        }
      }
      if (era === textsEra) allTextsState = 2;
    } catch (err) { console.error(err); if (era === textsEra) { allTextsState = 0; toast('Could not read the text files for the filter: ' + (err.message || err), true); } }
  })();
  return allTextsPromise;
}
function filterCount() {
  const el = $('tfCount'); if (!el) return;
  if (allTextsState === 1) { if (!/^Reading/.test(el.textContent)) el.textContent = 'Reading text files…'; return; }
  const vis = state.entries.filter(e => !e.hide).length;
  el.textContent = state.entries.length ? `${vis}/${state.entries.length}` : ''; el.title = el.textContent ? `${vis} of the ${state.entries.length} images are listed.` : '';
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

