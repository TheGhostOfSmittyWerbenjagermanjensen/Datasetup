// SPDX-License-Identifier: MIT
/* ============================================================ finding text in one box
   Ctrl+F with the cursor in one of the larger text boxes (those that have the pop-up button) opens a find bar
   joined to that box's lower edge, and searches that box alone; anywhere else Ctrl+F stays the browser's own search
   of the page. Every match is marked in the box by a layer laid over it that holds the same text in the same type,
   with only the matches painted; the current one is brighter. When the box is in the pop-up text box, the bar sits
   under it there. One box at a time. */
let find = null;            // while open: { wrap, ta, marks, hits, at, watch }
const FIND_MOST = 5000;     // matches marked at most: more than anyone steps through, and a long feed stays quick
function findWrapOf(el) { return el && el.tagName === 'TEXTAREA' ? el.closest('.haxbtn') : null; }
function findOpen(wrap) {
  const ta = bigField(wrap), bar = $('findBar'), q = $('findQ');
  if (!find || find.wrap !== wrap) {
    findClose(true);
    const marks = document.createElement('div'); marks.className = 'fmarks'; ta.after(marks);
    find = { wrap, ta, marks, hits: [], at: 0, len: 0, watch: 0 };
    const inBig = !!wrap.closest('#bigText');
    bar.style.marginTop = ''; bar.hidden = false; bar.classList.toggle('inbig', inBig);
    if (inBig) $('bigText').append(bar);
    else { wrap.after(bar); const gap = bar.getBoundingClientRect().top - wrap.getBoundingClientRect().bottom; bar.style.marginTop = (-gap - 1) + 'px'; }   // joined to the box, whatever spacing its place keeps
    wrap.classList.add('finding');
    find.onScroll = () => { marks.scrollTop = ta.scrollTop; }; find.onInput = () => findLook(true);
    ta.addEventListener('scroll', find.onScroll); ta.addEventListener('input', find.onInput);
    try { find.ro = new ResizeObserver(() => findFit()); find.ro.observe(ta); } catch (e) {}
    // text the program puts into a box (the live feed, another image's tags) tells nobody; and the box may go out of sight
    find.watch = setInterval(() => { if (!find) return; if (!ta.offsetParent || !bar.offsetParent) { findClose(true); return; } if (ta.value !== find.text) findLook(true); }, 400);
  }
  const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd); if (sel && !/\n/.test(sel) && sel.length < 200) q.value = sel;
  q.focus(); q.select(); findLook();
}
/* The layer of marks takes the box's own type, padding and width, less a scroll bar that takes room of its own. */
function findFit() {
  if (!find) return; const { ta, marks } = find, s = getComputedStyle(ta);
  for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'tabSize', 'textAlign', 'paddingTop', 'paddingLeft', 'paddingBottom', 'borderTopWidth', 'borderLeftWidth', 'borderBottomWidth', 'borderRightWidth', 'wordBreak', 'overflowWrap', 'textIndent', 'wordSpacing']) marks.style[k] = s[k];
  const bar = ta.offsetWidth - ta.clientWidth - (parseFloat(s.borderLeftWidth) || 0) - (parseFloat(s.borderRightWidth) || 0);
  marks.style.paddingRight = ((parseFloat(s.paddingRight) || 0) + Math.max(0, bar)) + 'px';
  marks.style.left = ta.offsetLeft + 'px'; marks.style.top = ta.offsetTop + 'px'; marks.style.width = ta.offsetWidth + 'px'; marks.style.height = ta.offsetHeight + 'px';
  marks.scrollTop = ta.scrollTop;
}
function findLook(keep) {
  if (!find) return; const { ta } = find, exact = $('findCase').classList.contains('on'), want = exact ? $('findQ').value : $('findQ').value.toLowerCase();
  const text = find.text = ta.value, hay = exact ? text : text.toLowerCase(); find.hits = []; find.len = want.length;
  if (want && hay.length === text.length) for (let i = hay.indexOf(want); i >= 0 && find.hits.length < FIND_MOST; i = hay.indexOf(want, i + want.length)) find.hits.push(i);
  if (!keep) { const from = ta.selectionStart || 0, i = find.hits.findIndex(h => h >= from); find.at = i < 0 ? 0 : i; }
  find.at = clamp(find.at, 0, Math.max(0, find.hits.length - 1));
  findPaint(); if (!keep) findShow();
}
function findPaint() {
  if (!find) return; const { marks, hits, text, len } = find; marks.textContent = '';
  let from = 0; hits.forEach((h, i) => { if (h > from) marks.append(text.slice(from, h)); const m = document.createElement('mark'); if (i === find.at) m.className = 'now'; m.textContent = text.slice(h, h + len); marks.append(m); from = h + len; });
  marks.append(text.slice(from) + '\n'); findFit();
  const n = $('findN'), has = !!$('findQ').value;
  n.textContent = !has ? '' : hits.length ? ltf('{i} of {n}', { i: find.at + 1, n: hits.length >= FIND_MOST ? FIND_MOST + '+' : hits.length }) : lt('No matches');
  n.classList.toggle('none', has && !hits.length);
}
/* Bring the current match into view, a third of the way down the box. */
function findShow() {
  if (!find) return; const { ta, marks } = find, m = marks.querySelector('mark.now'); if (!m) return;
  const top = m.offsetTop, h = ta.clientHeight; if (top < ta.scrollTop + 4 || top + m.offsetHeight > ta.scrollTop + h - 4) ta.scrollTop = Math.max(0, top - h / 3);
  marks.scrollTop = ta.scrollTop;
}
function findStep(d) { if (!find || !find.hits.length) return; find.at = (find.at + d + find.hits.length) % find.hits.length; findPaint(); findShow(); }
function findClose(quiet) {
  if (!find) return; const { wrap, ta, marks, hits, at, len, watch, ro } = find, find_s = find.onScroll, find_i = find.onInput; find = null; clearInterval(watch);
  ta.removeEventListener('scroll', find_s); ta.removeEventListener('input', find_i); if (ro) ro.disconnect(); marks.remove(); wrap.classList.remove('finding');
  $('findBar').hidden = true; document.body.append($('findBar'));
  if (!quiet && ta.offsetParent) { ta.focus(); if (hits.length && len) { ta.setSelectionRange(hits[at], hits[at] + len); } }
}
const ICON_FIND = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>';
/* A button for the find bar above each box, beside its Copy button where it has one: in the row of buttons over the
   box, or under it (the live feed), or else at the end of the line of words that stands over it. */
function findButtons() {
  for (const wrap of document.querySelectorAll('.haxbtn')) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ic findbtn'; b.innerHTML = ICON_FIND; b.title = lt('Find in this box (Ctrl+F).');
    b.onclick = () => { if (find && find.wrap === wrap) { findClose(); return; } bigField(wrap).focus(); findOpen(wrap); };
    const over = wrap.previousElementSibling, under = wrap.nextElementSibling;
    if (over && over.classList.contains('thead')) { const c = over.querySelector('.cpy, #bTagCopy, #bCapCopy'); if (c) c.before(b); else over.append(b); }
    else if (under && under.classList.contains('brow') && under.querySelector('.cpy')) under.querySelector('.cpy').before(b);
    else if (over && (over.classList.contains('lbl') || over.classList.contains('note'))) { b.classList.add('afloat'); over.prepend(b); }
    else { const row = document.createElement('div'); row.className = 'thead'; const g = document.createElement('span'); g.className = 'note'; row.append(g, b); wrap.before(row); }
  }
}
function wireFind() {
  findButtons();
  // before the browser's own search, and before anything else that listens for keys
  window.addEventListener('keydown', (e) => {
    const f = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'f';
    if (f) { const el = document.activeElement, wrap = el === $('findQ') && find ? find.wrap : findWrapOf(el); if (wrap) { e.preventDefault(); e.stopPropagation(); findOpen(wrap); } return; }
    if (!find) return;
    if (e.key === 'F3') { e.preventDefault(); e.stopPropagation(); findStep(e.shiftKey ? -1 : 1); }
  }, true);
  $('findQ').addEventListener('input', () => findLook());
  $('findBar').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); findStep(e.shiftKey ? -1 : 1); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); findClose(); }
    else if (!(e.ctrlKey || e.metaKey)) e.stopPropagation();          // typing here is typing, not the page's keys
  });
  $('findCase').onclick = () => { const on = $('findCase').classList.toggle('on'); $('findCase').setAttribute('aria-pressed', on); findLook(true); $('findQ').focus(); };
  $('findPrev').onclick = () => findStep(-1); $('findNext').onclick = () => findStep(1); $('findClose').onclick = () => findClose();
}
