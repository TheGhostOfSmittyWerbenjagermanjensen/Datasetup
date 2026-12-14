// SPDX-License-Identifier: MIT
/* ============================================================ tags that may be redundant */
/* A tag is redundant ("sure") when all its words end a longer tag of the same image: "dress" beside "red dress".
   Two tags are only possibly redundant ("maybe") when the longer one just strengthens the other ("long hair" beside
   "very long hair": both may be right, for two people), or when they give the same thing two values of one scale
   ("medium hair" and "long hair"). The sure ones can be removed in bulk; the others are only marked. A pair the user
   has said is fine (S.redunOk) is never marked. */
const INTENS = new Set(['very', 'extremely', 'absurdly', 'slightly', 'really', 'quite']);
/* The scales and the colour words are settings (S.redunScales, one scale to a line; S.redunColours; S.redunColourOf),
   read into these whenever one of them changes. */
let SCALES = [], COLOURS = [], COLOUR_OF = new Set();
function wordList(text) { return [...new Set(String(text || '').split(/[,\n]/).map(normText).filter(Boolean))]; }
function readScales() {
  SCALES = String(S.redunScales || '').split('\n').map(wordList).filter(g => g.length > 1);
  COLOURS = wordList(S.redunColours); COLOUR_OF = new Set(wordList(S.redunColourOf));
}
/* What is kept for one image alone (a dismissed pair, a tag never to suggest) follows the image to a new name. */
function rekeyHere(was, now) {
  if (was === now) return;
  const root = (MS && MS.folder ? MS.folder : state.dir ? state.dir.name : '') + '|';
  for (const k of ['atSkipHere', 'redunHere']) if (S[k] && S[k][root + was]) { const all = Object.assign({}, S[k]); all[root + now] = all[root + was]; delete all[root + was]; setSetting(k, all); }
}
function pairKey(a, b) { return [normText(a), normText(b)].sort().join('|'); }
function hereKey(e) { return (MS && MS.folder ? MS.folder : state.dir ? state.dir.name : '') + '|' + e.rel; }
/* `only`: 'implied' for the marks of implications alone, 'classic' for the others alone. */
function redundancy(tags, e, only) {
  const w = tags.map(t => normText(t).split(' ')), out = tags.map(() => null), ok = new Set((S.redunOk || []).concat(e && S.redunHere ? S.redunHere[hereKey(e)] || [] : []));
  const rank = { maybe: 1, implied: 2, sure: 3 }, set = (i, kind, other) => { if (!out[i] || rank[kind] > rank[out[i].kind]) out[i] = { kind, other }; };
  const classic = only !== 'implied';
  if (only !== 'classic') impMarks(tags).forEach((j, i) => { if (j >= 0 && !ok.has(pairKey(tags[i], tags[j]))) set(i, 'implied', j); });
  if (classic) for (let i = 0; i < w.length; i++) for (let j = 0; j < w.length; j++) {
    if (i === j || ok.has(pairKey(tags[i], tags[j]))) continue;
    const a = w[i], b = w[j];
    if (a.length < b.length && a.every((x, k) => x === b[b.length - a.length + k])) {         // a ends b
      if (b.slice(0, b.length - a.length).every(x => INTENS.has(x))) { set(i, 'maybe', j); set(j, 'maybe', i); } else set(i, 'sure', j);
    } else if (i < j && a.length > 1 && b.length > 1 && a[a.length - 1] === b[b.length - 1]) {
      const ma = a.slice(0, -1).join(' '), mb = b.slice(0, -1).join(' '), head = a[a.length - 1];
      if (ma !== mb && (SCALES.some(g => g.includes(ma) && g.includes(mb)) || (COLOUR_OF.has(head) && COLOURS.includes(ma) && COLOURS.includes(mb)))) { set(i, 'maybe', j); set(j, 'maybe', i); }
    }
  }
  return out;
}
/* The marks to show, by what is switched on: the underlining of redundant tags, the list of implications, or both. */
function marksOn() { return !!S.redunMark || impActive(); }
function shownMarks(tags, e) { return !marksOn() ? tags.map(() => null) : redundancy(tags, e, S.redunMark ? (impActive() ? '' : 'classic') : 'implied'); }
function showRedunList() { const el = $('redunList'); if (el && document.activeElement !== el) el.value = (S.redunOk || []).map(k => k.replace('|', ' | ')).join('\n'); }
/* A right-click on a marked tag: what can be done about it. Shift with the right-click gives the browser's own menu. */
function redunMenu(e) {
  const ta = $('tagText'); if (e.shiftKey || ta.readOnly) return;
  const tags = tagRects(), hit = tags.findIndex(t => t.rects.some(q => e.clientX >= q.left - 2 && e.clientX <= q.right + 2 && e.clientY >= q.top && e.clientY <= q.bottom));
  redunMenuAt(e, tags, hit);
}
/* The same for tag number `hit` of `tags` ([{text}]), which is how the one-per-line view asks. The menu opens on
   any tag: for an underlined one, what can be done about the pair comes first; then what can be done with the tag
   itself, in this image, in many, or in what is suggested. */
function redunMenuAt(e, tags, hit) {
  if (e.shiftKey || $('tagText').readOnly || hit < 0 || !tags[hit].text) return;
  const mark = marksOn() ? shownMarks(tags.map(t => t.text), curEntry())[hit] : null;
  e.preventDefault();
  const me = tags[hit].text, menu = $('ctx'); menu.textContent = '';
  const item = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { menu.hidden = true; fn(); }; menu.append(b); };
  const drop = (name) => setTagText(joinTags(tags.map(t => t.text).filter(t => t !== name)));
  if (mark) {
    const other = tags[mark.other].text;
    const head = document.createElement('div'); head.className = 'note'; head.textContent = mark.kind === 'implied' ? ltf('“{a}” is implied by “{b}”.', { a: me, b: other }) : mark.kind === 'sure' ? ltf('“{a}” is already said by “{b}”.', { a: me, b: other }) : ltf('“{a}” and “{b}” may say the same thing.', { a: me, b: other }); menu.append(head);
    item(ltf('Remove “{tag}”', { tag: me }), () => drop(me)); item(ltf('Remove “{tag}”', { tag: other }), () => drop(other));
    item(lt('Both are right in this image'), () => { const k = hereKey(curEntry()), all = Object.assign({}, S.redunHere); all[k] = (all[k] || []).concat(pairKey(me, other)); setSetting('redunHere', all); });
    item(lt('Never underline this pair, in any image'), () => setSetting('redunOk', (S.redunOk || []).concat(pairKey(me, other))));
    menu.append(document.createElement('hr'));
  }
  tagMenuItems(menu, me, mark ? null : () => drop(me));
  clipItems(menu, e.target, me, () => drop(me));
  ctxAt(e, menu);
}
/* Cut, Copy and Paste for a menu of ours that takes the place of the browser's on a text box. They act on what is
   selected in the box; with nothing selected, Cut and Copy take the tag the menu was opened on (`cut` removes it). */
function clipItems(menu, field, tag, cut) {
  const item = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { menu.hidden = true; fn(); }; menu.append(b); };
  const box = field && /^(TEXTAREA|INPUT)$/.test(field.tagName) && !field.readOnly ? field : null, picked = () => box && box.selectionEnd > box.selectionStart ? box.value.slice(box.selectionStart, box.selectionEnd) : '';
  const put = (text) => navigator.clipboard.writeText(text).catch(() => toast(lt('The browser did not allow the clipboard to be used.'), true));
  menu.append(document.createElement('hr'));
  if (box && cut) item(lt('Cut'), () => { const sel = picked(); if (sel) { put(sel); box.focus(); if (!document.execCommand('delete')) { box.setRangeText(''); box.dispatchEvent(new Event('input', { bubbles: true })); } } else { put(tag); cut(); } });
  item(lt('Copy'), () => put(picked() || tag));
  if (box) item(lt('Paste'), async () => {
    let text; try { text = await navigator.clipboard.readText(); } catch (err) { toast(lt('The browser did not allow the clipboard to be read. Paste with Ctrl+V instead.'), true); return; }
    if (!text) return;
    box.focus(); if (!document.execCommand('insertText', false, text)) { box.setRangeText(text, box.selectionStart, box.selectionEnd, 'end'); box.dispatchEvent(new Event('input', { bubbles: true })); }
  });
}
function ctxAt(e, menu) {
  menu.hidden = false;
  menu.style.left = Math.max(6, Math.min(e.clientX, innerWidth - menu.offsetWidth - 6)) + 'px'; menu.style.top = Math.max(6, Math.min(e.clientY, innerHeight - menu.offsetHeight - 6)) + 'px';
}
/* What can be done with one tag wherever it is shown: taken out of this image (`here` does that, where there is a
   "this image"), out of the selected images, the listed ones or all of them, and kept out of what is suggested. */
function tagMenuItems(menu, tag, here) {
  const item = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { menu.hidden = true; fn(); }; menu.append(b); };
  const head = document.createElement('div'); head.className = 'note'; head.textContent = lq(tag); menu.append(head);
  const from = (list) => applyBulk(ltf('Remove “{tag}”', { tag }), list, 'tags', tagFns.remove([tag]), true);
  const all = state.entries, chosen = pickedEntries(), listed = all.filter(x => !x.hide);
  if (here) item(lt('Remove from this image'), here);
  if (chosen.length > 1 && chosen.length < all.length) item(ltn(chosen.length, 'Remove from the {n} selected image', 'Remove from the {n} selected images'), () => from(chosen));
  if (listed.length && listed.length < all.length) item(ltn(listed.length, 'Remove from the {n} listed image', 'Remove from the {n} listed images'), () => from(listed));
  if (all.length > 1) item(ltn(all.length, 'Remove from all {n} image in the folder', 'Remove from all {n} images in the folder'), () => from(all));
  menu.append(document.createElement('hr'));
  const key = normText(tag);
  if (skipKeys().has(key)) item(ltf('Suggest “{tag}” again', { tag }), () => { skipChange([key], false); toast(ltf('“{tag}” is suggested again.', { tag })); });
  else item(ltf('Never suggest “{tag}”', { tag }), () => { skipChange([key], true); toast(ltf('“{tag}” is no longer suggested. The list is under Settings → Tag help.', { tag })); });
}
/* A right-click on a tag's chip, in Selected or Dataset tags: the same, without a "this image". */
function chipMenu(e, tag) { if (e.shiftKey) return; e.preventDefault(); const menu = $('ctx'); menu.textContent = ''; tagMenuItems(menu, tag, null); clipItems(menu, null, tag, null); ctxAt(e, menu); }

