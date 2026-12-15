// SPDX-License-Identifier: MIT
/* ============================================================ tags and captions */
/* The second workspace. Each image can have two text files beside it: its tags (".txt") and its caption
   (".caption"); both endings are settings. A file is read when its image is first shown, kept in memory with its
   own undo history like a mask, and written only by Save. Text that becomes empty removes the file. */
const TEXT_KINDS = { tags: 'tagExt', caption: 'capExt' };
const TEXT_EXT_NO = ['.bak', '.part', '.py', '.bat', '.cmd', '.sh', '.exe', '.html', '.js'];
const HL_COLORS = ['#c4a7ff', '#ffb454', '#6cb6ff', '#7ee787', '#ff8ac4', '#56d4dd', '#f2e05a', '#ff7b72', '#b8e986', '#ffa8a8', '#8fd3ff', '#e0b0ff', '#ffd28a', '#9be7c4', '#f7a1d1', '#c9d1d9'];
const texts = new Map();           // rel -> { tags, caption }, each { text, saved, exists, loaded, undo, redo, at, caret, backedUp }
let ws = 'masks', toolBefore = 'brush', textToken = 0, lastTextKind = 'tags', hlCache = null;
function extOf(kind) {
  let x = String(S[TEXT_KINDS[kind]] || '').trim().toLowerCase();
  if (x && !x.startsWith('.')) x = '.' + x;
  return /^\.[a-z0-9_-]{1,16}$/.test(x) && !IMG_EXT.includes(x) && !TEXT_EXT_NO.includes(x) ? x : FACTORY[TEXT_KINDS[kind]];
}
function textExts() { return [extOf('tags'), extOf('caption')]; }
function textState(e) {
  let t = texts.get(e.rel);
  if (!t) { t = {}; for (const k in TEXT_KINDS) t[k] = { text: '', saved: '', exists: false, loaded: false, undo: [], redo: [], at: 0, caret: 0, backedUp: false }; texts.set(e.rel, t); }
  return t;
}
function textDirty(rel) { const t = texts.get(rel); return !!t && (t.tags.text !== t.tags.saved || t.caption.text !== t.caption.saved); }
function entryDirty(e) { return isDirty(docs.get(e.rel)) || textDirty(e.rel); }
function dirtyEntries() { return state.entries.filter(entryDirty); }
function curEntry() { return state.cur >= 0 ? state.entries[state.cur] : null; }
function textBox(kind) { return $(kind === 'tags' ? 'tagText' : 'capText'); }

async function loadTexts(e) {
  const t = textState(e);
  for (const kind in TEXT_KINDS) {
    const T = t[kind]; if (T.loaded) continue;
    const r = await backend.readText(e, extOf(kind));
    T.text = T.saved = r.text; T.exists = r.exists; T.loaded = true;
    if (r.guessed) toast(ltf('{name} is not UTF-8 text, so some characters may be shown wrongly. Saving it will write UTF-8.', { name: e.stem + extOf(kind) }), true);
  }
  return t;
}
async function showTexts() {
  if (ws !== 'tags') return;
  const e = curEntry(), token = ++textToken;
  for (const kind in TEXT_KINDS) textBox(kind).readOnly = true;     // not disabled: the caret stays in the box from one image to the next
  if (e) { try { await loadTexts(e); } catch (err) { console.error(err); if (token === textToken) toast(ltf('Could not read the text files of {name}: {error}', { name: e.rel, error: err.message || err }), true); } }
  if (token !== textToken) return;
  const t = e && texts.get(e.rel);
  for (const kind in TEXT_KINDS) {
    const ta = textBox(kind), T = t && t[kind], ok = !!(T && T.loaded);
    ta.value = ok ? T.text : ''; ta.readOnly = !ok; ta.scrollTop = 0;
    renderBack(kind); textInfo(kind);
  }
  updateUi(); showPanels();
}
function textInfo(kind) {
  const e = curEntry(), T = e && texts.get(e.rel) && texts.get(e.rel)[kind], el = $(kind === 'tags' ? 'tagInfo' : 'capInfo');
  if (!T || !T.loaded) { el.textContent = ''; return; }
  const n = kind === 'tags' ? T.text.split(/[,\n]/).filter(p => p.trim()).length : (T.text.trim() ? T.text.trim().split(/\s+/).length : 0);
  el.textContent = `${e.stem}${extOf(kind)} · ` + (kind === 'tags' ? ltn(n, '{n} tag', '{n} tags') : ltn(n, '{n} word', '{n} words'));
  el.insertAdjacentHTML('beforeend', tokNote(T.text));
  el.append(`${T.exists ? '' : T.text ? ' · ' + lt('new file') : ' · ' + lt('no file yet')}${T.text !== T.saved ? ' · ' + lt('unsaved') : ''}`);
}

/* Highlight groups: named lists of words, each with its own colour. A word is found whole, in any letter case, with
   a space and an underscore counting as the same thing. The longest word wins where two could start together. */
function hlWords() {
  if (hlCache) return hlCache;
  const color = new Map(), words = [];
  for (const g of S.hlGroups) {
    if (g.on === false) continue;
    for (const raw of String(g.words || '').split(/[,\n]/)) {
      const w = raw.trim().toLowerCase().replace(/[ _]+/g, ' ');
      if (w && !color.has(w)) { color.set(w, g.color); words.push(w); }
    }
  }
  words.sort((a, b) => b.length - a.length);
  const esc = (w) => w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/ /g, '[ _]+');
  let re = null;
  if (words.length) { try { re = new RegExp('(?<![\\p{L}\\p{N}_])(?:' + words.map(esc).join('|') + ')(?![\\p{L}\\p{N}_])', 'giu'); } catch (e) { re = null; } }
  return (hlCache = { re, color });
}
function escHtml(s) { return s.replace(/[&<>]/g, c => c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'); }
/* The coloured copy of the text that sits under a text box: the box itself is see-through apart from its caret. */
function renderBack(kind) { renderBackEl(textBox(kind)); if (kind === 'tags') impShowMiss(); }
function renderBackEl(ta) {
  if (ta.id === 'tagText' && linesOn() && !linesBusy) renderLines();
  const back = ta.previousElementSibling, text = ta.value, { re, color } = hlWords();
  const cuts = [];                                           // [start, end, colour or '', underline class or '']
  if (re) {
    re.lastIndex = 0; let m;
    while ((m = re.exec(text))) {
      if (!m[0]) { re.lastIndex++; continue; }
      const c = color.get(m[0].toLowerCase().replace(/[ _]+/g, ' '));
      if (c) cuts.push([m.index, m.index + m[0].length, c, '']);
    }
  }
  if (ta.id === 'tagText' && marksOn()) { const spans = tagSpans(text), marks = shownMarks(spans.map(t => t.text), curEntry()); marks.forEach((k, i) => { if (k) cuts.push([spans[i].start, spans[i].end, '', k.kind]); }); }
  const runs = new Set(ta.id === 'tagText' || ta.id === 'capText' ? tokRuns(text) : []);      // where a further run of 75 tokens begins
  const edges = [...new Set([0, text.length, ...runs, ...cuts.flatMap(c => [c[0], c[1]])])].sort((x, y) => x - y);
  let out = '';
  for (let i = 0; i < edges.length - 1; i++) {
    const p = edges[i], q = edges[i + 1], piece = escHtml(text.slice(p, q));
    let col = '', cls = '';
    for (const c of cuts) if (c[0] <= p && c[1] >= q) { if (c[2]) col = c[2]; if (c[3]) cls = c[3]; }
    if (runs.has(p)) out += '<i class="trun"></i>';
    out += col || cls ? `<span${cls ? ` class="rd ${cls}"` : ''}${col ? ` style="color:${col}"` : ''}>${piece}</span>` : piece;
  }
  back.innerHTML = out + (text.endsWith('\n') ? ' ' : '');
  back.scrollTop = ta.scrollTop;
}
function renderBacks() { for (const kind in TEXT_KINDS) renderBack(kind); renderBackEl($('allText')); showPanels(); }

function onTextInput(kind) {
  const e = curEntry(); if (!e) return;
  const T = textState(e)[kind], ta = textBox(kind), now = performance.now();
  if (ta.value === T.text) return;
  if (!T.undo.length || now - T.at > 800) { T.undo.push({ text: T.text, c: T.caret }); if (T.undo.length > 300) T.undo.shift(); }
  T.redo.length = 0; T.at = now; T.text = ta.value;
  renderBack(kind); textInfo(kind); updateRow(e); updateUi(); showPanels(); tokEdited(e);
}
/* Undo in a text box takes back the last change to that image's text. When that change was an action on many
   images (from Bulk, or from a tag's menu), the whole action goes, as it does on the other tabs. */
function bulkIsNext(kind, redo) {
  const ops = redo ? bulkRedo : bulkUndo, op = ops[ops.length - 1], e = curEntry(); if (!op || !e || op.items.length < 2) return false;
  const it = op.items.find(i => i.e === e && i.kind === kind); return !!it && textState(e)[kind].text === (redo ? it.before : it.after);
}
function textUndo(kind, redo) {
  if (bulkIsNext(kind, redo)) return bulkStep(redo);
  const e = curEntry(), T = e && texts.get(e.rel) && texts.get(e.rel)[kind]; if (!T) return;
  const from = redo ? T.redo : T.undo, to = redo ? T.undo : T.redo; if (!from.length) return;
  const ta = textBox(kind), s = from.pop();
  to.push({ text: T.text, c: ta.selectionStart });
  T.text = ta.value = s.text; T.at = 0;
  ta.focus(); ta.setSelectionRange(s.c, s.c);
  renderBack(kind); textInfo(kind); updateRow(e); updateUi(); showPanels(); tokEdited(e);
}

/* What Save writes for a tag file: by default one separator between tags, nothing at the ends, no tag twice. */
function tidyTags(text) {
  if (S.txtExact) return text;
  let parts = text.split(S.txtTidy ? /[,\n]/ : ',');
  if (S.txtTidy) parts = parts.map(p => p.trim().replace(/\s+/g, ' ')).filter(Boolean);
  if (S.txtDedupe) { const seen = new Set(); parts = parts.filter(p => { const k = p.trim(); if (!k) return true; if (seen.has(k)) return false; seen.add(k); return true; }); }
  return parts.join(S.txtTidy ? (String(S.txtSep).includes(',') ? S.txtSep : ', ') : ',');
}
async function saveTexts(e) {
  const t = texts.get(e.rel), names = []; if (!t) return names;
  for (const kind in TEXT_KINDS) {
    const T = t[kind]; if (!T.loaded || T.text === T.saved) continue;
    const out = kind === 'tags' ? tidyTags(T.text) : (S.txtExact ? T.text : T.text.trim());
    const r = await backend.writeText(e, extOf(kind), out, !!S.backup && !T.backedUp);
    T.backedUp = true;
    if (out !== T.text) { T.undo.push({ text: T.text, c: T.caret }); T.redo.length = 0; T.at = 0; }
    T.text = T.saved = out; T.exists = r.exists; e.has[kind] = r.exists;
    names.push(r.exists ? e.stem + extOf(kind) : ltf('{name} (removed: it is empty)', { name: e.stem + extOf(kind) }));
  }
  if (e === curEntry() && ws === 'tags') {
    for (const kind in TEXT_KINDS) { const ta = textBox(kind), T = t[kind]; if (ta.value !== T.text) { const c = Math.min(ta.selectionStart, T.text.length); ta.value = T.text; ta.setSelectionRange(c, c); } renderBack(kind); textInfo(kind); }
  }
  updateRow(e); showPanels();
  return names;
}
/* A text file ending was changed in Settings: files already read under the old ending are forgotten, unless they
   have unsaved changes, and the folder is asked again which images have the new files. */
async function textExtChanged() {
  if (extOf('tags') === extOf('caption')) toast(lt('Tag files and caption files need different endings.'), true);
  for (const [rel, t] of texts) if (!textDirty(rel)) texts.delete(rel);
  textsEra++; allTextsState = 0; bulkUndo.length = bulkRedo.length = 0;
  if (!backend) return;
  try {
    const fresh = new Map((await backend.list()).map(e => [e.rel, e]));
    for (const e of state.entries) { const f = fresh.get(e.rel); if (f) { e.has = f.has; e.textNames = f.textNames; } updateRow(e); }
  } catch (err) { console.error(err); }
  applyFilter(); showTexts();
}

function setWorkspace(w) {
  if (w !== 'tags') w = 'masks';
  if (w === ws) return;
  endStroke(); cancelLasso(); closePops();
  ws = w; S.workspace = w; saveSettings();
  document.body.classList.toggle('tags', w === 'tags');
  $('bWsMasks').classList.toggle('on', w === 'masks'); $('bWsTags').classList.toggle('on', w === 'tags');
  if (w === 'tags') { toolBefore = tool; setTool('pan'); } else setTool(toolBefore);
  kindOptions(); fitHeader();
  for (const e of state.entries) updateRow(e);
  if (w === 'tags') renderHl(); else pickOnly();
  paintPicked();
  applyFilter(); showTexts(); updateUi(); requestDraw();
}

/* A group's word box is one line while shut and grows to fit its words while the caret is in it. `g.open` keeps
   it grown; `g.h` is a height set by dragging its corner, kept until the group is shut again. */
function renderHl() {
  const list = $('hlList'); list.textContent = '';
  const changed = () => { hlCache = null; saveSettings(); renderBacks(); };
  S.hlGroups.forEach((g, i) => {
    const row = document.createElement('div'); row.className = 'hl';
    const grip = document.createElement('button'); grip.className = 'ic2 grip'; grip.innerHTML = ICON_GRIP; grip.title = lt('Drag to move this group up or down. With the keyboard: the up and down arrows.');
    grip.addEventListener('pointerdown', (e) => hlDrag(e, i, row)); grip.addEventListener('keydown', (e) => { const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (d) { e.preventDefault(); hlMove(i, i + d, true); } });
    const on = document.createElement('input'); on.type = 'checkbox'; on.checked = g.on !== false; on.title = lt('Colour this group’s words in the text boxes.');
    const col = document.createElement('button'); col.className = 'swatch'; col.style.background = g.color; col.title = lt('This group’s colour.');
    const name = document.createElement('input'); name.type = 'text'; name.value = g.name || ''; name.placeholder = lt('Group name'); name.title = lt('A name for this group, for your own reference.');
    const words = document.createElement('textarea'); words.value = g.words || ''; words.spellcheck = false; words.placeholder = lt('words or tags, separated by commas'); words.rows = 1;
    words.title = lt('The words to colour. Whole words are matched in any letter case, in both the tags and the caption; a space and an underscore count as the same. The box grows while you type in it; drag its corner to set a height of your own.');
    const tog = document.createElement('button'); tog.className = 'ic2 tog'; tog.innerHTML = ICON_DOWN;
    const del = document.createElement('button'); del.className = 'ic2'; del.innerHTML = ICON_X; del.title = lt('Remove this group.');
    let set = 0;                                              // the height last given to the box, to tell a drag of its corner from it
    const size = () => {
      const shut = !g.open && !g.h;
      row.classList.toggle('shut', shut);
      tog.title = shut ? lt('Keep this group’s words open.') : lt('Shut this group’s words to one line.');
      if (!words.offsetParent) return;
      if (g.h) words.style.height = g.h + 'px';
      else if (shut && document.activeElement !== words) words.style.height = '27px';
      else { words.style.height = 'auto'; words.style.height = Math.min(400, Math.max(27, words.scrollHeight + 2)) + 'px'; }
      set = words.offsetHeight;
    };
    on.onchange = () => { g.on = on.checked; changed(); };
    col.onclick = () => openColorPicker(col, g.color, (hex) => { g.color = hex; col.style.background = hex; changed(); });
    name.oninput = () => { g.name = name.value; saveSettings(); };
    words.oninput = () => { g.words = words.value; changed(); size(); };
    words.onfocus = size; words.onblur = () => setTimeout(size, 180);      // not at once: shutting moves the rows, and a click in progress would miss what it aimed at
    words.addEventListener('pointerup', () => { if (set && Math.abs(words.offsetHeight - set) > 2) { g.h = words.offsetHeight; saveSettings(); size(); } });
    tog.onclick = () => { if (g.open || g.h) { g.open = false; delete g.h; } else g.open = true; saveSettings(); size(); };
    del.onclick = async () => {
      if (String(g.words || '').trim() && await ask(ltf('Remove the highlight group “{name}” and its words?', { name: g.name || lt('unnamed') }), [['yes', lt('Remove'), true], ['no', lt('Cancel')]]) !== 'yes') return;
      S.hlGroups.splice(i, 1); changed(); renderHl();
    };
    row.append(grip, on, col, name, words, tog, del); list.append(row); size();
  });
  $('hlNone').hidden = S.hlGroups.length > 0;
}
const ICON_GRIP = '<svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/></svg>';
/* Put group `from` where group `to` is; `focus` leaves the keyboard on its grip. */
function hlMove(from, to, focus) {
  to = clamp(to, 0, S.hlGroups.length - 1); if (to === from) return;
  const g = S.hlGroups.splice(from, 1)[0]; S.hlGroups.splice(to, 0, g); hlCache = null; saveSettings(); renderHl(); renderBacks();
  if (focus) { const b = $('hlList').children[to]; if (b) b.querySelector('.grip').focus(); }
}
/* Dragging a group by its grip: a line shows where it would go, and letting go puts it there. */
function hlDrag(e, i, row) {
  if (e.button) return; e.preventDefault();
  const list = $('hlList'), grip = e.currentTarget, rows = [...list.children]; let to = i;
  grip.setPointerCapture(e.pointerId); row.classList.add('moving');
  const mark = (at) => rows.forEach((r, k) => { r.classList.toggle('dropbefore', k === at && at <= i && at !== i); r.classList.toggle('dropafter', k === at && at > i); });
  const move = (m) => {
    const lr = list.getBoundingClientRect(); if (m.clientY < lr.top + 18) list.scrollTop -= 12; else if (m.clientY > lr.bottom - 18) list.scrollTop += 12;      // near an edge, the list scrolls under the pointer
    to = rows.length - 1; for (let k = 0; k < rows.length; k++) { const r = rows[k].getBoundingClientRect(); if (m.clientY < r.top + r.height / 2) { to = k > i ? k - 1 : k; break; } }
    mark(to);
  };
  const end = (u) => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end); row.classList.remove('moving'); mark(-1); if (u.type === 'pointerup') hlMove(i, to); };
  grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
}
/* The browser's own spelling check in the boxes that hold a caption, which a page can switch on or off and no more:
   the words it knows are the browser's. */
function capSpellShow() { for (const id of ['capText', 'acNew']) $(id).spellcheck = !!S.capSpell; }
function hlAll(open) { for (const g of S.hlGroups) { g.open = open; delete g.h; } saveSettings(); renderHl(); }
function addHlGroup() {
  S.hlGroups.push({ name: '', color: HL_COLORS[S.hlGroups.length % HL_COLORS.length], words: '', on: true });
  hlCache = null; saveSettings(); renderHl();
  const rows = $('hlList').querySelectorAll('.hl'); rows[rows.length - 1].querySelector('input[type=text]').focus();
}

