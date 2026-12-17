// SPDX-License-Identifier: MIT
/* ============================================================ tag autocomplete */
/* While a tag is being typed, a short list of tags that begin with it appears under it: first those the dataset
   already uses, then those of a general tag list (Danbooru's, e621's, both, or a file of the user's own), the most
   common first. A tag's other names are searched too. One key takes the top suggestion (Tab unless changed); the
   arrow keys choose another; anything else just keeps typing. Nothing is ever completed unasked. */
const tcLists = new Map();          // 'danbooru' | 'e621' | 'file' -> { names, kinds, counts, alias } or null while missing
const TC_KINDS = { danbooru: { 0: '', 1: ltx('artist'), 3: ltx('copyright'), 4: ltx('character'), 5: ltx('meta') }, e621: { 0: '', 1: ltx('artist'), 3: ltx('copyright'), 4: ltx('character'), 5: ltx('species'), 7: ltx('meta'), 8: ltx('lore') } };
const TC_BOXES = { tagText: true, allText: true, bulkAdd: true, bulkRemove: true, bulkTo: true, bulkFront: true, bulkFrom: false, bulkAnchor: false };   // true: takes several tags
let tcOpen = null, tcTimer = 0, tcInfo = null, tcMemo = null;
/* Read a list: lines of  name,category,count,"other,names"  (quotes doubled inside quotes), or simply one tag a line. */
function parseTagList(text, src) {
  const names = [], kinds = [], counts = [], alias = [], map = TC_KINDS[src] || TC_KINDS.danbooru, n = text.length;
  let i = text.charCodeAt(0) === 0xFEFF ? 1 : 0;
  while (i < n) {
    const row = [];
    for (;;) {
      let v;
      if (text[i] === '"') { let j = i + 1, out = ''; for (;;) { const k = text.indexOf('"', j); if (k < 0) { out += text.slice(j); j = n; break; } out += text.slice(j, k); if (text[k + 1] === '"') { out += '"'; j = k + 2; } else { j = k + 1; break; } } v = out; i = j; }
      else { let j = i; while (j < n && text[j] !== ',' && text[j] !== '\n') j++; v = text.slice(i, j); i = j; }
      row.push(v);
      if (text[i] === ',') { i++; continue; }
      break;
    }
    while (i < n && text[i] !== '\n') i++; i++;
    const name = row[0].trim().replace(/\r$/, ''); if (!name || (names.length === 0 && /^(tag|name)$/i.test(name))) continue;
    const c = parseInt(row[1], 10); names.push(name.toLowerCase()); kinds.push(isNaN(c) ? '' : c in map ? map[c] : ltx('other'));
    counts.push(parseInt(row[2], 10) || 0); alias.push((row[3] || '').replace(/\r$/, '').toLowerCase());
  }
  return { names, kinds, counts, alias };
}
function tcWanted() { return S.tcList === 'both' ? ['danbooru', 'e621'] : S.tcList === 'danbooru' || S.tcList === 'e621' || S.tcList === 'file' ? [S.tcList] : []; }
/* Bring the wanted lists into memory. A list that has not been downloaded is noted as missing, not fetched. */
async function tcLoad() {
  tcMemo = null;
  for (const id of tcWanted()) {
    if (id === 'file') { if (!MS) continue; tcLists.delete('file'); if (!String(S.tcFile).trim()) continue; }
    else if (tcLists.get(id)) continue;
    if (!MS) { if (id !== 'file') tcLists.set(id, null); continue; }
    try {
      const r = await fetch('/api/taglist?' + new URLSearchParams(id === 'file' ? { path: S.tcFile } : { id }), { headers: { 'X-MS-Token': MS.token } });
      if (r.status === 404) tcLists.set(id, null);
      else if (!r.ok) { tcLists.set(id, null); if (id === 'file') toast(ltf('Your tag list could not be read: {error}', { error: (await r.text()).slice(0, 200) }), true); }
      else { const text = await r.text(); tcLists.set(id, parseTagList(text, id)); memNote('tc:' + id, text.length, () => !!tcLists.get(id)); }
    } catch (e) { tcLists.set(id, null); }
  }
  tcShowSettings(); optHints();
}
/* A tag as it is written into the box: with spaces unless underscores are kept; faces such as ^_^ keep theirs. */
function tcWrite(name) { return S.tcSpaces && name.length > 3 && /[a-z0-9]{2}/i.test(name) ? name.replace(/_/g, ' ') : name; }
function tcCount(n) { return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n); }
/* Up to `most` suggestions for what has been typed. */
function tcFind(typed, most) {
  const q = normText(typed), qu = q.replace(/ /g, '_'), out = [], seen = new Set(), never = skipKeys(), take = (o) => { const k = normText(o.name); if (never.has(k)) return; if (k === q && !o.via) { seen.add(k); return; } if (!seen.has(k)) { seen.add(k); out.push(o); } };
  if (!q) return out;
  for (const o of trFind(typed, most)) { o.write = tcWrite(o.name); take(o); }
  if (!tcMemo || tcMemo.era !== textsEra || tcMemo.n !== texts.size) tcMemo = { era: textsEra, n: texts.size, tags: [...tagCounts(state.entries).values()].sort((a, b) => b.n - a.n) };
  const mine = tcMemo.tags, lists = tcWanted().map(id => tcLists.get(id)).filter(Boolean);
  for (const o of mine) { if (out.length >= Math.min(5, most)) break; if (o.key.startsWith(q)) take({ name: o.label, write: o.label, kind: 'here', count: o.n }); }
  const found = [];
  for (const L of lists) { let got = 0; for (let i = 0; i < L.names.length && got < most; i++) if (L.names[i].startsWith(qu)) { found.push({ name: L.names[i], kind: L.kinds[i], count: L.counts[i] }); got++; } }
  if (q.length >= 2) for (const L of lists) { let got = 0; const needle = ',' + qu; for (let i = 0; i < L.names.length && got < most; i++) { const a = L.alias[i]; if (a && (',' + a).includes(needle) && !L.names[i].startsWith(qu)) { const via = a.split(',').find(x => x.startsWith(qu)); found.push({ name: L.names[i], kind: L.kinds[i], count: L.counts[i], via }); got++; } } }
  found.sort((a, b) => (a.via ? 1 : 0) - (b.via ? 1 : 0) || b.count - a.count);
  for (const o of found) { if (out.length >= most) break; o.write = tcWrite(o.name); take(o); }
  if (out.length < most && q.length >= 3) {        // then tags that only contain it
    for (const o of mine) { if (out.length >= most) break; if (o.key.includes(q)) take({ name: o.label, write: o.label, kind: 'here', count: o.n }); }
    for (const L of lists) for (let i = 0; i < L.names.length && out.length < most; i++) if (L.names[i].includes(qu)) take({ name: L.names[i], write: tcWrite(L.names[i]), kind: L.kinds[i], count: L.counts[i] });
  }
  return out.slice(0, most);
}
/* What has just been typed in one go, without the caret being put elsewhere in between: { el, start, end }. It tells a
   tag being typed in front of another from a change made inside a tag that was already there. */
let tcRun = null;
function tcTyped(el, e) {
  const c = el.selectionStart, n = e && e.inputType === 'insertText' && e.data ? e.data.length : 0;
  if (n) { if (tcRun && tcRun.el === el && tcRun.end === c - n) tcRun.end = c; else tcRun = { el, start: c - n, end: c }; }
  else if (e && /^deleteContent/.test(e.inputType || '') && tcRun && tcRun.el === el && c >= tcRun.start && c <= tcRun.end) tcRun.end = c;
  else tcRun = null;
}
/* The tag being typed in `el`: from the last comma or line break to the caret. Usually nothing but space may follow
   it before the next comma. In a box that takes several tags, a tag typed from its first letter straight in front of
   another one counts too (`mid`): "tag1, ha|tag2" is the tag "ha" being added before tag2. */
function tcToken(el) {
  const v = el.value, c = el.selectionStart; if (c !== el.selectionEnd || el.readOnly) return null;
  let a = Math.max(v.lastIndexOf(',', c - 1), v.lastIndexOf('\n', c - 1)) + 1; while (a < c && v[a] === ' ') a++;
  let b = c; while (b < v.length && v[b] !== ',' && v[b] !== '\n') b++;
  if (v.slice(c, b).trim()) {
    if (!(TC_BOXES[el.id] && tcRun && tcRun.el === el && tcRun.end === c && a >= tcRun.start && c > a)) return null;
    return { start: a, end: c, tail: c, text: v.slice(a, c), mid: true };
  }
  return { start: a, end: c, tail: b, text: v.slice(a, c) };
}
function tcClose() { clearTimeout(tcTimer); if (tcOpen) { tcOpen = null; $('tc').hidden = true; } }
function tcLook(el) {
  clearTimeout(tcTimer);
  if (!S.tcOn || (el.id.startsWith('bulk') && bulkIn !== 'tags')) return tcClose();
  tcTimer = setTimeout(() => {
    if (document.activeElement !== el) return tcClose();
    const t = tcToken(el); if (t && t.text.trim().length >= 2 && !optTyped) { optTyped = true; optHints(); }
    if (!t || t.text.trim().length < (/[^\u0000-\u024F]/.test(t.text) ? 1 : 2)) return tcClose();      // one character says much in Japanese or Chinese
    const items = tcFind(t.text, 8); if (!items.length) return tcClose();
    tcOpen = { el, items, sel: 0 }; tcDraw(t);
  }, 70);
}
function tcKind(k) { return lt(k); }                  // a kind's name as shown; tcDraw has a t of its own
function tcDraw(t) {
  const box = $('tc'), o = tcOpen; box.textContent = '';
  o.items.forEach((it, i) => {
    const row = document.createElement('div'); row.className = 'tcrow' + (i === o.sel ? ' on' : '') + (it.kind ? ' k-' + it.kind : '');
    const name = document.createElement('span'); name.className = 'tcname'; name.textContent = it.write; row.append(name);
    if (it.via) { const via = document.createElement('span'); via.className = 'tcvia'; via.textContent = '← ' + tcWrite(it.via); row.append(via); }
    else { const w = trOf(it.name); if (w) { const via = document.createElement('span'); via.className = 'tcvia'; via.textContent = w.split(', ')[0]; row.append(via); } }
    const info = document.createElement('i'); info.textContent = it.kind === 'here' ? ltf('in {n} here', { n: it.count }) : (it.kind ? tcKind(it.kind) + ' · ' : '') + (it.count ? tcCount(it.count) : ''); row.append(info);
    row.onmousedown = (e) => { e.preventDefault(); o.sel = i; tcAccept(); };
    box.append(row);
  });
  box.hidden = false;
  if (t) {
    let x, y; const r = o.el.getBoundingClientRect();
    const back = o.el.tagName === 'TEXTAREA' && o.el.previousElementSibling && o.el.previousElementSibling.classList.contains('tback') ? o.el.previousElementSibling : null;
    const rects = back ? textRects(back, t.start, Math.max(t.end, t.start + 1)) : [];
    if (rects.length) { x = rects[0].left; y = rects[rects.length - 1].bottom + 3; } else { x = r.left; y = r.bottom + 2; }
    const w = box.offsetWidth, h = box.offsetHeight;
    if (y + h > innerHeight - 4) y = Math.max(4, (rects.length ? rects[0].top : r.top) - h - 3);
    box.style.left = Math.max(4, Math.min(x, innerWidth - w - 4)) + 'px'; box.style.top = y + 'px';
  }
}
/* Put the chosen suggestion in place of what was typed. */
function tcAccept() {
  const o = tcOpen; if (!o) return; const el = o.el, t = tcToken(el), it = o.items[o.sel]; tcClose(); if (!t || !it) return;
  const v = el.value, more = TC_BOXES[el.id] && !v.slice(t.end).trim();        // several tags may go here, and this is the last: be ready for the next
  const put = it.write + (more ? ', ' : t.mid ? (v[t.end] === ' ' ? ',' : ', ') : ''), text = v.slice(0, t.start) + put + v.slice(more ? t.tail : t.end), caret = t.start + put.length + (t.mid && v[t.end] === ' ' ? 1 : 0);      // in front of another tag: a comma sets them apart
  tcRun = null;
  if (el.id === 'tagText') setTagText(text, caret);
  else { el.value = text; el.setSelectionRange(caret, caret); el.dispatchEvent(new Event('input', { bubbles: true })); }
}
function tcKeys() { return String(S.tcKey || 'Tab').split('|'); }
function tcKeyDown(e) {
  if (!tcOpen || e.isComposing) return;
  const o = tcOpen, stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { stop(); o.sel = (o.sel + (e.key === 'ArrowDown' ? 1 : o.items.length - 1)) % o.items.length; tcDraw(null); return; }
  if (e.key === 'Escape') { stop(); tcClose(); return; }
  if (tcKeys().includes(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) { stop(); tcAccept(); return; }
  if (e.key === 'Enter' || e.key === 'Tab') tcClose();
}
/* ----- the settings: which list, and fetching it */
function tcShowSettings() {
  const line = $('tcState'); if (!line) return;
  const want = tcWanted(), lists = (tcInfo && tcInfo.lists) || {}, missing = want.filter(id => id !== 'file' && !tcLists.get(id));
  $('tcFileRow').style.display = S.tcList === 'file' ? '' : 'none'; $('bTcFile').hidden = !MS; $('tcFilePick').hidden = !!MS; document.querySelector('[data-k="tcFile"]').hidden = !MS;
  const have = want.filter(id => tcLists.get(id)).map(id => ltf('{n} tags', { n: tcLists.get(id).names.length.toLocaleString('en') }) + (want.length > 1 ? ` (${id})` : ''));
  line.textContent = !S.tcOn ? '' : S.tcList === 'none' ? lt('Suggestions come from the tags your dataset already uses.')
    : S.tcList === 'file' ? (tcLists.get('file') ? ltf('Your list is in use: {tags}.', { tags: have[0] }) : MS ? (String(S.tcFile).trim() ? lt('That file could not be read.') : lt('Choose your file.')) : lt('Choose your file; it is kept until this page is closed.'))
    : !MS ? lt('The Danbooru and e621 lists are fetched by Datasetup’s server. Without it, suggestions come from your dataset’s tags, or a file of your own.')
    : missing.length ? lt('Not downloaded yet. Until then, suggestions come from your dataset’s tags.') : ltf('In use: {lists}.', { lists: have.join(', ') });
  $('bTcGet').style.display = MS && missing.length ? '' : 'none';
  $('bTcGet').textContent = missing.length > 1 ? ltf('Download the lists ({mb} MB)', { mb: missing.reduce((a, id) => a + ((lists[id] || {}).mb || 0), 0).toFixed(1) }) : ltf('Download the list ({mb} MB)', { mb: missing.reduce((a, id) => a + ((lists[id] || {}).mb || 0), 0).toFixed(1) });
}
async function tcGet() {
  const missing = tcWanted().filter(id => id !== 'file' && !tcLists.get(id)), lists = (tcInfo && tcInfo.lists) || {}; if (!MS || !missing.length) return;
  const mb = missing.reduce((a, id) => a + ((lists[id] || {}).mb || 0), 0).toFixed(1);
  const q = missing.length > 1 ? ltf('Download the Danbooru and e621 tag lists ({mb} MB) for autocomplete? They come from DraconicDragon’s archive on GitHub, which is released into the public domain (the Unlicense). The tags, their counts and their other names were gathered from Danbooru and e621, and include adult terms. They are kept beside Datasetup’s server and used only on this computer.', { mb })
    : ltf('Download the {site} tag list ({mb} MB) for autocomplete? It comes from DraconicDragon’s archive on GitHub, which is released into the public domain (the Unlicense). The tags, their counts and their other names were gathered from {site}, and include adult terms. It is kept beside Datasetup’s server and used only on this computer.', { mb, site: missing[0] === 'e621' ? 'e621' : 'Danbooru' });
  if (await ask(q, [['yes', lt('Download'), true], ['no', lt('Cancel')]]) !== 'yes') return;
  $('popSettings').hidden = false; secReveal('bTcGet');
  await withDownload(async () => { for (const id of missing) tcInfo = await (await api('/api/taglist/get?id=' + id, { method: 'POST' })).json(); await tcLoad(); });
  toast(lt('The tag list is ready.'));
}
function wireComplete() {
  for (const id in TC_BOXES) { const el = $(id); el.addEventListener('input', (e) => { tcTyped(el, e); tcLook(el); }); el.addEventListener('keydown', tcKeyDown, true); el.addEventListener('blur', () => setTimeout(() => { if (tcOpen && tcOpen.el === el) tcClose(); }, 120)); el.addEventListener('click', tcClose); }
  $('bTcGet').onclick = tcGet;
  $('bTcFile').onclick = async () => { try { const j = await samApi('/api/pick?what=taglist&start=', 'POST'); if (j.path) setSetting('tcFile', j.path); else if (j.unavailable) toast(lt('No file window could be shown here. Type or paste the path instead.')); } catch (e) { toast(lt('Type or paste the path instead.')); } };
  $('tcFilePick').onchange = async () => { const f = $('tcFilePick').files[0]; if (!f) return; const text = await f.text(); tcLists.set('file', parseTagList(text, 'file')); memNote('tc:file', text.length, () => !!tcLists.get('file')); tcMemo = null; tcShowSettings(); toast(lt('Your list is in use until this page is closed.')); };
  (async () => { if (MS) { try { tcInfo = await samApi('/api/taglists'); } catch (e) {} } await tcLoad(); })();
}
