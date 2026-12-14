// SPDX-License-Identifier: MIT
/* ============================================================ the pop-up text box */
/* Every field that can hold a lot of text has a small button in its top right corner. It opens the field in a
   window that floats over the page, to be moved and sized at will. Nothing is copied: the field itself is moved
   into the window and back, so its colours, its suggestions, its menu and its Undo are the ones it always has, and
   a note keeps its place meanwhile. One field at a time. The window does not take the page: the image and the
   panels stay in use beside it. */
const BIG_FIELDS = ['tagBox', 'capBox', 'allBox', 'acSystem', 'acUser', 'acNew', 'acLive', 'atSkipList', 'redunList', 'gnPrompt', 'gnNeg', '[data-k="convMine"]', '[data-k="redunScales"]'];
const BIG_ICON = '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>';
/* Some browsers draw their scroll bars over the content instead of beside it (Firefox on Windows 11, everything on
   macOS): the bar takes no room, and widens under the pointer over whatever is there. Where that is so, the page
   keeps room for it itself, at the right edge of everything that scrolls (--sb in the style sheet). */
const OVSB = (() => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;left:-999px;width:60px;height:60px;overflow:scroll'; document.body.append(d); const w = d.offsetWidth - d.clientWidth; d.remove(); if (!w) document.documentElement.classList.add('ovsb'); return !w; })();
let big = null, bigAt = null;            // while open: { el (what was moved), hole, watch }; where the window was last put
function bigField(el) { return el.classList.contains('tbox') ? el.querySelector('textarea') : el.querySelector('textarea') || el; }
/* The button keeps clear of a scroll bar that takes room, and the text keeps clear of the button. */
function bigPlace(wrap) {
  const ta = bigField(wrap), b = wrap.querySelector(':scope > .xbtn'); if (!b || !ta.offsetWidth) return;
  const s = getComputedStyle(ta), edges = (parseFloat(s.borderLeftWidth) || 0) + (parseFloat(s.borderRightWidth) || 0);
  const takes = Math.max(0, ta.offsetWidth - ta.clientWidth - edges);                 // a scroll bar that takes room of its own
  const over = !takes && OVSB ? 16 : 0;                                                // one drawn over the text: room is kept for it always
  const right = Math.round(takes + over + 3) + 'px';
  if (b.style.right !== right) b.style.right = right;
}
function bigName(wrap) { return bigField(wrap).getAttribute('aria-label') || ''; }
function bigOpen(wrap) {
  if (big && big.el === wrap) { bigClose(); return; }
  bigClose(); findClose(true);
  const win = $('bigText'), r = wrap.getBoundingClientRect(), hole = document.createElement('div');
  hole.className = 'bighole'; hole.style.height = r.height + 'px'; hole.textContent = lt('This text is open in the pop-up text box. Click to bring it back.'); hole.onclick = bigClose;
  wrap.before(hole); $('bigBody').append(wrap); wrap.classList.add('bigin');
  $('bigName').textContent = bigName(wrap);
  win.hidden = false;
  const w = clamp(S.bigW, 260, innerWidth - 16), h = clamp(S.bigH, 160, innerHeight - 16); win.style.width = w + 'px'; win.style.height = h + 'px';
  if (bigAt) bigMove(bigAt.x, bigAt.y); else bigBeside(r);
  big = { el: wrap, hole, watch: setInterval(() => { if (!hole.offsetParent) bigClose(); }, 300) };      // its place went out of sight: a tab, a pop-up or the workspace changed
  bigField(wrap).focus(); bigPlace(wrap);
  if (wrap.contains($('acLive'))) acLivePoll(!acRun);
}
function bigMove(x, y) { const win = $('bigText'); win.style.left = clamp(x, 0, Math.max(0, innerWidth - 80)) + 'px'; win.style.top = clamp(y, 0, Math.max(0, innerHeight - 40)) + 'px'; }
/* Beside the field: on its left where there is room (the right panel's fields), else on its right, else over it. */
function bigBeside(r) {
  const win = $('bigText'), w = win.offsetWidth, h = win.offsetHeight;
  const x = r.left - w - 12 >= 8 ? r.left - w - 12 : r.right + 12 + w <= innerWidth - 8 ? r.right + 12 : Math.max(8, (innerWidth - w) / 2);
  bigMove(x, clamp(r.top - 30, 8, Math.max(8, innerHeight - h - 8)));
}
function bigClose() {
  if (!big) return;
  findClose(true);
  const { el, hole, watch } = big, win = $('bigText'); big = null; clearInterval(watch);
  if (win.offsetWidth) { const w = Math.round(win.offsetWidth), h = Math.round(win.offsetHeight); if (w !== S.bigW) setSetting('bigW', w); if (h !== S.bigH) setSetting('bigH', h); }
  el.classList.remove('bigin'); hole.replaceWith(el); win.hidden = true; bigPlace(el);
  const ta = bigField(el); if (ta.offsetParent) ta.focus();
}
function wireBigText() {
  for (const sel of BIG_FIELDS) {
    let el = sel[0] === '[' ? document.querySelector(sel) : $(sel); if (!el) continue;
    if (!el.classList.contains('tbox')) { const wrap = document.createElement('div'); wrap.className = 'xwrap'; el.before(wrap); wrap.append(el); el = wrap; }
    const wrap = el, b = document.createElement('button'); b.type = 'button'; b.className = 'xbtn'; b.innerHTML = BIG_ICON; b.tabIndex = -1;
    b.title = lt('Open this text in the pop-up text box, which can be moved and made as large as you like. Press again, or Esc, to put it back.');
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); }); b.onclick = (e) => { e.stopPropagation(); bigOpen(wrap); };
    wrap.append(b); wrap.classList.add('haxbtn');
    const ta = bigField(wrap); for (const ev of ['input', 'focus', 'mouseenter']) ta.addEventListener(ev, () => bigPlace(wrap));
    try { new ResizeObserver(() => bigPlace(wrap)).observe(ta); } catch (e) {}
  }
  // Text put into a box by the program tells nobody: look now and then whether a scroll bar has come or gone.
  setInterval(() => { for (const w of document.querySelectorAll('.haxbtn')) if (w.offsetParent) bigPlace(w); }, 500);
  const bar = $('bigBar');
  bar.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; const win = $('bigText'), r = win.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; bar.setPointerCapture(e.pointerId);
    const move = (m) => { bigMove(m.clientX - dx, m.clientY - dy); bigAt = { x: win.offsetLeft, y: win.offsetTop }; }, up = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); };
    bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up); });
  bar.addEventListener('dblclick', (e) => { if (e.target.closest('button') || !big) return; bigAt = null; bigBeside(big.hole.getBoundingClientRect()); });
  $('bBigClose').onclick = bigClose;
  $('bigText').addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && $('tc').hidden) { e.preventDefault(); e.stopPropagation(); bigClose(); } });
}
