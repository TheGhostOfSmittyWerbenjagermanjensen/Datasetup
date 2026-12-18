// SPDX-License-Identifier: MIT
/* ============================================================ tools and pointer */
const TOOL_KEYS = { brush: ['size', 'soft', 'strength', 'grey', 'blend'], eraser: ['size', 'soft', 'strength', 'grey', 'blend'],
  fill: ['fillThr', 'fillSrc', 'fillFeather', 'fillContig', 'fillTransp', 'fillStop', 'fillSolid', 'grey', 'strength'], sam: ['samInc', 'samExc', 'samThr', 'samMode', 'samConnected', 'samGap', 'samStop', 'samHoles'],
  inpaint: ['inpSize', 'inpGrow', 'inpShape'], select: ['selMode'], lasso: ['lassoMode', 'lassoAA', 'lassoFeather', 'grey', 'strength'], pan: [] };
/* The brush and eraser draw their own ring in place of the pointer, but only once there is an image to draw on. */
function updateCursor() { canvas.style.cursor = !doc ? 'default' : tool === 'pan' ? 'grab' : (tool === 'brush' || tool === 'eraser' || (tool === 'inpaint' && S.inpShape === 'brush')) ? 'none' : 'crosshair'; }
function setTool(t) {
  if (t !== tool) cancelLasso();
  tool = t; if (typeof updateUi === 'function' && typeof state !== 'undefined') { try { updateUi(); } catch (e) {} }
  if (t === 'sam' && MS && MS.samSetup && !MS.sam && !samAsked) { samAsked = true; setTimeout(openSam, 0); }   // first use: say how to set SAM up
  document.querySelectorAll('button.tool').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  document.querySelectorAll('.og').forEach(g => g.classList.toggle('on', g.dataset.for.split(' ').includes(t)));
  $('bResetTool').style.visibility = TOOL_KEYS[t].length ? 'visible' : 'hidden';
  updateCursor();
  if (typeof inpShow === 'function') inpShow();
  requestDraw();
}
function toMask(e) { const r = canvas.getBoundingClientRect(); return { cx: e.clientX - r.left, cy: e.clientY - r.top, x: (e.clientX - r.left - view.ox) / view.scale, y: (e.clientY - r.top - view.oy) / view.scale }; }
let busyClick = false;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', async (e) => {
  if (!doc) return;
  canvas.setPointerCapture(e.pointerId);
  const p = toMask(e);
  if (e.button === 1 || spaceDown || tool === 'pan') { panning = { x: e.clientX, y: e.clientY, ox: view.ox, oy: view.oy }; canvas.style.cursor = 'grabbing'; e.preventDefault(); return; }
  if (e.button !== 0 && e.button !== 2) return;
  const right = e.button === 2 || (tool === 'sam' && e.button === 0 && e.shiftKey && (e.ctrlKey || e.altKey));   // Firefox always opens its menu on Shift+right-click
  if (tool === 'inpaint') inpDown(p, right, e);
  else if (tool === 'brush' || tool === 'eraser') beginStroke(p.x, p.y, (tool === 'eraser') !== right, e.shiftKey || straight);
  else if (tool === 'sam' && !right && grabSelection(doc, p, true)) { /* adjusting the selection by a handle */ }
  else if (tool === 'select') selectDown(p, right, e);
  else if (tool === 'lasso') lassoDown(p, right, e);
  else if (tool === 'sam' && samCollect) samPoint(p.x, p.y, right);
  else if (!busyClick) {
    busyClick = true;
    try { if (tool === 'fill') await doFill(p.x, p.y, right); else if (tool === 'sam') await samClick(p.x, p.y, right, e.shiftKey); }
    finally { busyClick = false; }
  }
});
canvas.addEventListener('pointermove', (e) => {
  const p = toMask(e); pointer = { x: p.cx, y: p.cy, inside: true };
  if (panning) { view.ox = panning.ox + e.clientX - panning.x; view.oy = panning.oy + e.clientY - panning.y; requestDraw(); return; }
  if (edit) { moveEdit(p); return; }
  if (selDrag) { selDrag.x1 = p.x; selDrag.y1 = p.y; }
  if (lasso && lasso.dragging) { const q = lasso.pts[lasso.pts.length - 1]; if (Math.hypot(p.x - q.x, p.y - q.y) * view.scale >= 1.5) lasso.pts.push({ x: p.x, y: p.y }); }
  if (inpStroke) { const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; for (const ev of (evs.length ? evs : [e])) inpMove(toMask(ev)); }
  if (stroke) {
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of (evs.length ? evs : [e])) { const q = toMask(ev); strokeTo(q.x, q.y); }
  }
  if (doc) {
    const x = Math.floor(p.x), y = Math.floor(p.y);
    $('sPos').innerHTML = (x >= 0 && y >= 0 && x < doc.w && y < doc.h) ? ltf('x <b>{x}</b> y <b>{y}</b> value <b>{v}</b>', { x, y, v: doc.mask[y * doc.w + x] }) : '';
  }
  requestDraw();
});
function pointerEnd() {
  if (panning) { panning = null; setTool(tool); }
  if (stroke) endStroke();
  if (inpStroke) inpUp();
  if (edit) { const e = edit; edit = null; e.done(); }
  if (selDrag && doc) { const b = selDrag; selDrag = null; if (Math.abs(b.x1 - b.x0) >= 4 && Math.abs(b.y1 - b.y0) >= 4) addShape(doc, { kind: 'rect', x0: Math.min(b.x0, b.x1), y0: Math.min(b.y0, b.y1), x1: Math.max(b.x0, b.x1), y1: Math.max(b.y0, b.y1) }, b.add); requestDraw(); }
  selDrag = null;
  if (lasso && lasso.dragging) finishLasso();
}
canvas.addEventListener('pointerup', pointerEnd);
canvas.addEventListener('pointercancel', pointerEnd);
canvas.addEventListener('pointerleave', () => { pointer.inside = false; requestDraw(); });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const up = e.deltaY < 0;
  if ((e.altKey || e.ctrlKey || e.metaKey) && tool === 'inpaint') { setSetting('inpSize', clamp(Math.round(S.inpSize * (up ? 1.12 : 1 / 1.12) + (up ? 1 : -1)), 1, 2000)); return; }
  if (e.altKey || e.ctrlKey || e.metaKey) { setSetting('size', clamp(Math.round(S.size * (up ? 1.12 : 1 / 1.12) + (up ? 1 : -1)), 1, 2000)); return; }
  if (e.shiftKey) { setSetting('soft', clamp(S.soft + (up ? 5 : -5), 0, 100)); return; }
  const r = canvas.getBoundingClientRect();
  zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)));
}, { passive: false });

