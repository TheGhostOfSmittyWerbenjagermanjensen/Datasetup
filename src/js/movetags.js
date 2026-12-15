// SPDX-License-Identifier: MIT
/* ============================================================ moving tags: by dragging in the box, or one per line */
/* Where each tag of the Tags box sits: its place in the text and its rectangles on screen, taken from the coloured
   copy under the box, which is laid out exactly like it. */
function tagSpans(text) {
  const out = []; let at = 0;
  for (const part of text.split(/([,\n])/)) {
    if (part !== ',' && part !== '\n') { const lead = part.length - part.trimStart().length, body = part.trim(); if (body) out.push({ start: at + lead, end: at + lead + body.length, text: body }); }
    at += part.length;
  }
  return out;
}
function textRects(back, start, end) {
  const walk = document.createTreeWalker(back, NodeFilter.SHOW_TEXT), r = document.createRange(); let at = 0, n, a = null, b = null;
  while ((n = walk.nextNode())) { const len = n.data.length; if (!a && start <= at + len) a = [n, start - at]; if (end <= at + len) { b = [n, end - at]; break; } at += len; }
  if (!a || !b) return [];
  r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]);
  return [...r.getClientRects()].filter(q => q.width > 0);
}
function tagRects() { const ta = $('tagText'), back = ta.previousElementSibling; return tagSpans(ta.value).map(s => Object.assign(s, { rects: textRects(back, s.start, s.end) })); }
/* Put new text in the Tags box as one step for Undo, as if it had been typed. */
function setTagText(text, caret) {
  const e = curEntry(), ta = $('tagText'); if (!e || ta.readOnly || text === ta.value) return;
  const T = textState(e).tags; T.at = 0; T.caret = ta.selectionStart;
  ta.value = text; if (caret !== undefined) ta.setSelectionRange(caret, caret);
  onTextInput('tags'); T.at = 0;
}
let tagDrag = null, altUsed = false;
/* Selected text dragged the usual way, with no key held. The browser would move just those characters, leaving the
   commas and spaces wherever they fall. When the selection holds at least one whole tag, the drag is taken as a move
   of the tags it touches, and lands as Alt-drag does: between tags, with the commas put right. A selection inside
   one tag is left to the browser, to move part of a tag's wording. */
let tagDrop = null;
function tagDropStart(e) {
  const ta = $('tagText'), s0 = ta.selectionStart, s1 = ta.selectionEnd; tagDrop = null;
  if (ta.readOnly || s1 <= s0) return;
  const tags = tagRects(); if (!tags.some(t => t.start >= s0 && t.end <= s1)) return;
  const a = tags.findIndex(t => t.end > s0), b = tags.length - 1 - [...tags].reverse().findIndex(t => t.start < s1);
  tagDrop = { tags, a, b, at: -1 }; $('tagBox').classList.add('moving');
  try { e.dataTransfer.effectAllowed = 'copyMove'; } catch (err) {}
}
function tagDropEnd() { if (!tagDrop) return; tagDrop = null; $('tagBar').hidden = true; $('tagBox').classList.remove('moving'); }
/* Hold Alt and drag a tag to another place in the box. With text selected, every tag the selection touches moves. */
function tagDragStart(e) {
  const ta = $('tagText'); if (!e.altKey || e.button !== 0 || ta.readOnly) return;
  const tags = tagRects(), hit = tags.findIndex(t => t.rects.some(q => e.clientX >= q.left - 2 && e.clientX <= q.right + 2 && e.clientY >= q.top && e.clientY <= q.bottom));
  if (hit < 0) return;
  e.preventDefault();
  let a = hit, b = hit; const s0 = ta.selectionStart, s1 = ta.selectionEnd;
  if (s1 > s0 && tags[hit].end > s0 && tags[hit].start < s1) { a = tags.findIndex(t => t.end > s0); b = tags.length - 1 - [...tags].reverse().findIndex(t => t.start < s1); }
  tagDrag = { tags, a, b, at: -1, id: e.pointerId }; altUsed = true;
  ta.setPointerCapture(e.pointerId); $('tagBox').classList.add('moving'); tagDragMove(e);
}
function tagDragMove(e) {
  const drag = tagDrag || tagDrop; if (!drag) return;
  const { tags } = drag, bar = $('tagBar'), box = $('tagBox').getBoundingClientRect();
  let best = null;
  for (let i = 0; i < tags.length; i++) for (const q of tags[i].rects) {
    const dy = e.clientY < q.top ? q.top - e.clientY : e.clientY > q.bottom ? e.clientY - q.bottom : 0, dx = e.clientX < q.left ? q.left - e.clientX : e.clientX > q.right ? e.clientX - q.right : 0, d = dy * 1000 + dx;
    if (!best || d < best.d) best = { d, i, q, after: e.clientX > (q.left + q.right) / 2 };
  }
  if (!best) return;
  drag.at = best.i + (best.after ? 1 : 0);
  const q = best.q; bar.hidden = false;
  bar.style.left = Math.round((best.after ? q.right + 2 : q.left - 3) - box.left) + 'px'; bar.style.top = Math.round(q.top - box.top) + 'px'; bar.style.height = Math.round(q.height) + 'px';
}
function tagDragEnd(e, cancel) {
  if (!tagDrag) return;
  const { tags, a, b, at } = tagDrag, ta = $('tagText');
  tagDrag = null; $('tagBar').hidden = true; $('tagBox').classList.remove('moving');
  try { ta.releasePointerCapture(e.pointerId); } catch (err) {}
  if (cancel) return;
  tagMoved(tags, a, b, at);
}
/* Tags a to b of `tags` put before tag `at`, as one step for Undo. */
function tagMoved(tags, a, b, at) {
  const ta = $('tagText');
  if (at < 0 || (at >= a && at <= b + 1)) return;            // dropped on itself: nothing moves
  const names = tags.map(t => t.text), moved = names.slice(a, b + 1), rest = names.slice(0, a).concat(names.slice(b + 1)), to = at > b ? at - moved.length : at;
  rest.splice(to, 0, ...moved);
  const text = joinTags(rest), caret = joinTags(rest.slice(0, to + moved.length)).length;
  setTagText(text, caret); ta.focus();
}

/* One tag per line: the same text, shown as a row for each tag with a grip to drag it by. */
let linesBusy = false;
function linesOn() { return !!S.tagLines; }
function showLines() {
  const on = linesOn(), ta = $('tagText');
  $('tagLines').hidden = !on; ta.hidden = on; ta.previousElementSibling.hidden = on; $('bTagLines').classList.toggle('on', on);
  if (on) renderLines();
}
function lineValues() { return [...$('tagLines').querySelectorAll('.tl:not(.add) input')].map(i => i.value.trim().replace(/\s+/g, ' ')); }
function commitLines(step) {
  linesBusy = true;
  try { if (step) { const e = curEntry(); if (e) textState(e).tags.at = 0; } const ta = $('tagText'), text = joinTags(lineValues().filter(Boolean)); if (text !== ta.value) { ta.value = text; onTextInput('tags'); } }
  finally { linesBusy = false; }
}
/* The underlines of tags that may be redundant, as in the other view: wavy, red for sure and orange for maybe. */
function markLines() {
  const inputs = [...$('tagLines').querySelectorAll('.tl:not(.add) input')], marks = marksOn() ? shownMarks(inputs.map(i => i.value.trim()), curEntry()) : [];
  inputs.forEach((inp, i) => { const m = marks[i]; inp.classList.toggle('rd', !!m); inp.classList.toggle('sure', !!m && m.kind === 'sure'); inp.classList.toggle('maybe', !!m && m.kind === 'maybe'); inp.classList.toggle('implied', !!m && m.kind === 'implied'); });
}
function renderLines(focus) {
  const box = $('tagLines'), ta = $('tagText'), ro = ta.readOnly, tags = tagsOf(ta.value);
  box.textContent = '';
  const live = () => [...box.querySelectorAll('.tl:not(.add) input')];
  const row = (value, add) => {
    const r = document.createElement('div'); r.className = 'tl' + (add ? ' add' : '');
    const grip = document.createElement('span'); grip.className = 'grip'; grip.textContent = add ? '+' : '⋮⋮'; if (!add) grip.title = lt('Drag to move this tag.');
    const inp = document.createElement('input'); inp.type = 'text'; inp.value = value; inp.spellcheck = false; inp.readOnly = ro; inp.title = add ? lt('Type a tag to add. Several may be given, separated by commas.') : lt('This tag. Enter adds one after it; emptying it removes it.');
    if (add) inp.placeholder = lt('add a tag…'); else { const c = chipColor(value); if (c) inp.style.color = c; }
    r.append(grip, inp);
    if (!add) { const del = document.createElement('button'); del.className = 'ic2'; del.innerHTML = ICON_X; del.title = lt('Remove this tag.'); del.disabled = ro; del.onclick = () => { r.remove(); commitLines(true); renderLines(); }; r.append(del); }
    const rows = () => [...box.querySelectorAll('.tl')];
    inp.addEventListener('input', () => {
      if (inp.value.includes(',')) { const at = rows().indexOf(r), parts = tagsOf(inp.value); if (add) { r.classList.remove('add'); } inp.value = parts.join(','); spreadRow(r, parts); commitLines(true); renderLines(at + parts.length); return; }
      if (!add) { inp.style.color = chipColor(inp.value) || ''; commitLines(false); markLines(); }
    });
    if (!add) inp.addEventListener('contextmenu', (e) => { const all = live(); redunMenuAt(e, all.map(i => ({ text: i.value.trim() })), all.indexOf(inp)); });
    inp.addEventListener('keydown', (e) => {
      const list = rows(), at = list.indexOf(r), c = comboOf(e);
      if (c === 'ctrl+z' || c === 'ctrl+y' || c === 'ctrl+shift+z') { e.preventDefault(); textUndo('tags', c !== 'ctrl+z'); renderLines(Math.min(at, tagsOf(ta.value).length)); return; }
      if (e.key === 'Enter') { e.preventDefault(); if (add) { if (inp.value.trim()) { r.classList.remove('add'); commitLines(true); renderLines(at + 1); } } else if (inp.value.trim()) { const n = row('', false); r.after(n); n.querySelector('input').focus(); } }
      else if (e.key === 'Backspace' && !inp.value && !add) { e.preventDefault(); r.remove(); commitLines(true); renderLines(Math.max(0, at - 1)); }
      else if (e.key === 'ArrowUp' && at > 0) { e.preventDefault(); list[at - 1].querySelector('input').focus(); }
      else if (e.key === 'ArrowDown' && at < list.length - 1) { e.preventDefault(); list[at + 1].querySelector('input').focus(); }
    });
    inp.addEventListener('blur', () => { if (add && inp.value.trim()) { r.classList.remove('add'); commitLines(true); setTimeout(() => { if (!box.contains(document.activeElement)) renderLines(); }, 0); } else if (!add && !inp.value.trim() && box.contains(r)) setTimeout(() => { if (!box.contains(document.activeElement)) { commitLines(true); renderLines(); } }, 0); });
    if (!add && !ro) grip.addEventListener('pointerdown', (e) => lineDrag(e, r));
    return r;
  };
  const spreadRow = (r, parts) => { r.querySelector('input').value = parts[0] || ''; let last = r; for (const p of parts.slice(1)) { const n = row(p, false); last.after(n); last = n; } };
  for (const t of tags) box.append(row(t, false));
  if (!ro) box.append(row('', true));
  markLines();
  if (focus !== undefined) { const list = box.querySelectorAll('.tl input'), el = list[Math.min(focus, list.length - 1)]; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
}
function lineDrag(e, r) {
  e.preventDefault(); const box = $('tagLines'), grip = e.currentTarget; grip.setPointerCapture(e.pointerId); r.classList.add('drag');
  let target = null, after = false;
  const clear = () => { for (const x of box.querySelectorAll('.over-a, .over-b')) x.classList.remove('over-a', 'over-b'); };
  const move = (m) => {
    clear(); target = null;
    const el = document.elementFromPoint(m.clientX, m.clientY), row = el && el.closest('#tagLines .tl:not(.add)');
    if (!row || row === r) return;
    const q = row.getBoundingClientRect(); after = m.clientY > q.top + q.height / 2; target = row; row.classList.add(after ? 'over-b' : 'over-a');
  };
  let last = e;
  const follow = (m) => { last = m; move(m); };
  const creep = setInterval(() => {                           // near the top or bottom edge, the list scrolls under the pointer
    const q = box.getBoundingClientRect(), d = last.clientY < q.top + 22 ? -14 : last.clientY > q.bottom - 22 ? 14 : 0;
    if (d) { const was = box.scrollTop; box.scrollTop += d; if (box.scrollTop !== was) move(last); }
  }, 30);
  const up = () => {
    clearInterval(creep);
    grip.removeEventListener('pointermove', follow); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
    clear(); r.classList.remove('drag');
    if (target) { if (after) target.after(r); else target.before(r); commitLines(true); renderLines(); }
  };
  grip.addEventListener('pointermove', follow); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
}
function wireMoves() {
  const ta = $('tagText');
  ta.addEventListener('dragstart', tagDropStart);
  ta.addEventListener('dragover', (e) => { if (!tagDrop) return; e.preventDefault(); try { e.dataTransfer.dropEffect = 'move'; } catch (err) {} tagDragMove(e); });
  ta.addEventListener('drop', (e) => { if (!tagDrop) return; e.preventDefault(); const { tags, a, b, at } = tagDrop; tagDropEnd(); tagMoved(tags, a, b, at); });
  ta.addEventListener('dragend', tagDropEnd);
  ta.addEventListener('beforeinput', (e) => { if (tagDrop && (e.inputType === 'deleteByDrag' || e.inputType === 'insertFromDrop')) e.preventDefault(); });      // the browser's own move of the characters
  ta.addEventListener('pointerdown', tagDragStart); ta.addEventListener('pointermove', tagDragMove);
  ta.addEventListener('pointerup', (e) => tagDragEnd(e, false)); ta.addEventListener('pointercancel', (e) => tagDragEnd(e, true));
  window.addEventListener('keydown', (e) => { if (e.key === 'Alt') document.body.classList.add('alt'); if (e.key === 'Escape' && tagDrag) { e.stopPropagation(); tagDragEnd({ pointerId: tagDrag.id }, true); } }, true);
  window.addEventListener('keyup', (e) => { if (e.key === 'Alt') { document.body.classList.remove('alt'); if (altUsed) { e.preventDefault(); altUsed = false; } } }, true);   // or the browser's menu would take the Alt
  window.addEventListener('blur', () => document.body.classList.remove('alt'));
  $('bTagLines').onclick = () => setSetting('tagLines', !S.tagLines);
  ta.addEventListener('contextmenu', redunMenu);
  document.addEventListener('pointerdown', (e) => { if (!$('ctx').hidden && !e.target.closest('#ctx')) $('ctx').hidden = true; }, true);
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('ctx').hidden) { $('ctx').hidden = true; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  $('bRedunScalesReset').onclick = () => { resetKeys(['redunScales', 'redunColours', 'redunColourOf']); toast(lt('The built-in scales and colours are back.')); };
  $('bRedunReset').onclick = () => { const n = Object.keys(S.redunHere || {}).length; setSetting('redunHere', {}); toast(n ? ltn(n, 'Forgotten for {n} image.', 'Forgotten for {n} images.') : lt('There were none.')); };
  $('redunList').onchange = () => { const list = []; for (const line of $('redunList').value.split('\n')) { const [a, b] = line.split('|'); if (a && b && normText(a) && normText(b)) list.push(pairKey(a, b)); } setSetting('redunOk', [...new Set(list)]); };
  showRedunList();
  showLines();
}

