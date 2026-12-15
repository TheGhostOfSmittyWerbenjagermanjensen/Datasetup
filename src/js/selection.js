// SPDX-License-Identifier: MIT
/* ============================================================ selection: where the panel's actions apply */
/* doc.sel is null (everything), {type:'region', shapes, inv, cov} (inside the outlines, or outside when inverted),
   or {type:'objects', cov} (whole connected mask areas, picked by clicking them). */
let selDrag = null, antsPhase = 0;
function selChanged(d) { if (d.sel) d.sel.outline = null; if (d === doc) { rebuildOverlay(); updateUi(); requestDraw(); } }
/* The moving outline: while something is selected and the option is on, the dashes step along a few times a second. */
setInterval(() => { if (S.selAnts && doc && (doc.sel || selDrag) && !document.hidden) { antsPhase = (antsPhase + 1) % 10; requestDraw(); } }, 110);
/* The outline of the selected mask areas, as closed loops of mask-pixel corners: every edge between a selected pixel and
   an unselected one, joined end to end with straight runs merged. Kept on the selection until it changes. */
function areaOutline(d) {
  const sel = d.sel; if (sel.outline) return sel.outline;
  const W = d.w, H = d.h, c = sel.cov, V = W + 1, next = new Map();
  const edge = (a, b) => { const e = next.get(a); if (e === undefined) next.set(a, b); else if (typeof e === 'number') next.set(a, [e, b]); else e.push(b); };
  for (let y = 0; y < H; y++) for (let x = 0, i = y * W; x < W; x++, i++) {
    if (!c[i]) continue;                                      // edges run clockwise round each selected pixel
    if (y === 0 || !c[i - W]) edge(y * V + x, y * V + x + 1);
    if (x === W - 1 || !c[i + 1]) edge(y * V + x + 1, (y + 1) * V + x + 1);
    if (y === H - 1 || !c[i + W]) edge((y + 1) * V + x + 1, (y + 1) * V + x);
    if (x === 0 || !c[i - 1]) edge((y + 1) * V + x, y * V + x);
  }
  const take = (a) => { const e = next.get(a); if (e === undefined) return -1; if (typeof e === 'number') { next.delete(a); return e; } const b = e.pop(); if (!e.length) next.delete(a); return b; };
  const path = new Path2D(); let segments = 0, loops = 0;
  for (const start of Array.from(next.keys())) {
    let a = start, b = take(a); if (b < 0) continue;
    path.moveTo(a % V, (a / V) | 0);
    let dir = b - a;
    while (b >= 0) {
      const nb = take(b);
      if (nb < 0 || nb - b !== dir) { path.lineTo(b % V, (b / V) | 0); segments++; }     // a corner, or the end: the run stops here
      if (nb < 0) break;
      dir = nb - b; a = b; b = nb;
    }
    path.closePath(); loops++;
  }
  return (sel.outline = { path, segments, loops });
}
function drawAreaOutline(d, ox, oy, scale) {
  const o = areaOutline(d);
  ctx.save(); ctx.translate(ox, oy); ctx.scale(scale, scale); ctx.lineJoin = 'miter';
  ctx.lineWidth = 3 / scale; ctx.strokeStyle = '#000'; ctx.stroke(o.path);
  ctx.lineWidth = 1.5 / scale; ctx.setLineDash([6 / scale, 4 / scale]); ctx.lineDashOffset = -antsPhase / scale; ctx.strokeStyle = '#fff'; ctx.stroke(o.path);
  ctx.restore();
}
function selectNone() { if (doc && doc.sel) { doc.sel = null; selChanged(doc); } }
function addShape(d, shape, add) {
  if (!add || !d.sel || d.sel.type !== 'region') d.sel = { type: 'region', shapes: [], inv: false, cov: null };
  d.sel.shapes.push(shape); d.sel.cov = null; selChanged(d);
}
function selectionCov(d) {
  const sel = d.sel;
  if (sel.type === 'objects') return sel.cov;
  if (!sel.cov) {
    let c = null;
    for (const sh of sel.shapes) { const r = rasterPolygon(shapeOutline(sh), d.w, d.h); if (!c) c = r; else for (let i = 0; i < c.length; i++) if (r[i] > c[i]) c[i] = r[i]; }
    if (!c) c = new Uint8Array(d.w * d.h);
    if (sel.inv) for (let i = 0; i < c.length; i++) c[i] = 255 - c[i];
    sel.cov = c;
  }
  return sel.cov;
}
function invertSelection() {
  const d = doc; if (!d) return;
  if (!d.sel) { toast(lt('Nothing is selected yet. Use the Select tool first.')); return; }
  if (d.sel.type === 'region') { d.sel.inv = !d.sel.inv; d.sel.cov = null; }
  else { const c = d.sel.cov, m = d.mask; let any = false; for (let i = 0; i < c.length; i++) { c[i] = m[i] && !c[i] ? 255 : 0; if (c[i]) any = true; } if (!any) d.sel = null; }
  selChanged(d);
}
/* Click a masked area to select all of it; with Shift, add it to (or take it out of) what is selected. */
/* Select the mask area under the pointer. An area is what is joined at half strength or more (128+), so two areas
   whose faint soft edges merely touch, or that a near-invisible trace connects, stay separate. Each area takes its
   own soft edge with it: the fainter pixels reached from it by going downhill only. */
function pickObject(d, p, add) {
  const W = d.w, H = d.h, m = d.mask, x = Math.floor(p.x), y = Math.floor(p.y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  if (!m[y * W + x]) { if (!add) selectNone(); return; }
  const comp = new Uint8Array(W * H); let stack = new Int32Array(1 << 16), top = 0;
  const push = (i) => { if (top === stack.length) { const t = new Int32Array(stack.length * 2); t.set(stack); stack = t; } comp[i] = 1; stack[top++] = i; };
  const around = (i, each) => { const cx = i % W, cy = (i / W) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = cx + dx, ny = cy + dy; if ((dx || dy) && nx >= 0 && ny >= 0 && nx < W && ny < H) each(ny * W + nx); } };
  let start = y * W + x;
  if (m[start] < 128) {                                       // clicked on a soft edge: find the solid area it belongs to
    const seen = new Uint8Array(W * H), queue = [start]; seen[start] = 1; let found = -1;
    for (let q = 0; q < queue.length && q < 60000 && found < 0; q++) around(queue[q], (j) => { if (found < 0 && !seen[j] && m[j]) { if (m[j] >= 128) found = j; else { seen[j] = 1; queue.push(j); } } });
    if (found >= 0) start = found;
  }
  if (m[start] >= 128) {
    push(start);
    const solid = [];
    while (top) { const i = stack[--top]; solid.push(i); around(i, (j) => { if (!comp[j] && m[j] >= 128) push(j); }); }
    for (const i of solid) push(i);                          // then its own soft edge, downhill from the solid part
    while (top) { const i = stack[--top]; around(i, (j) => { if (!comp[j] && m[j] && m[j] < 128 && m[j] <= m[i]) push(j); }); }
  } else {                                                    // a faint area with no solid part: all of it
    push(start);
    while (top) { const i = stack[--top]; around(i, (j) => { if (!comp[j] && m[j] && m[j] < 128) push(j); }); }
  }
  if (!d.sel || d.sel.type !== 'objects') d.sel = { type: 'objects', cov: new Uint8Array(W * H) };
  const c = d.sel.cov, remove = add && c[y * W + x];
  if (!add) c.fill(0);
  let any = false;
  for (let i = 0; i < c.length; i++) { if (comp[i]) c[i] = remove ? 0 : 255; if (c[i]) any = true; }
  if (!any) d.sel = null;
  selChanged(d);
}
/* Start moving or resizing a selection shape under the pointer. In SAM click only the handles grab, so a click
   inside the selection is still a click. */
function grabSelection(d, p, handlesOnly, alt) {
  if (!d.sel || d.sel.type !== 'region') return false;
  for (let i = d.sel.shapes.length - 1; i >= 0; i--) {
    let hit = hitShape(d.sel.shapes[i], p, handlesOnly);
    if (hit && hit.part === 'point' && alt) {                  // Alt-click a point: take it out (a shape keeps at least three)
      const sh = d.sel.shapes[i];
      if (sh.pts.length > 3) { sh.pts.splice(hit.idx, 1); d.sel.cov = null; d.samBlob = null; selChanged(d); }
      else toast(lt('A shape needs at least three points.'));
      return true;
    }
    if (hit && hit.part === 'edge') {                          // a click on the outline: a new point there, already held for dragging
      const sh = d.sel.shapes[i];
      sh.pts.splice(hit.after + 1, 0, { x: hit.x, y: hit.y }); d.sel.cov = null; d.samBlob = null;
      hit = { part: 'point', idx: hit.after + 1 }; selChanged(d);
    }
    if (hit) { const sel = d.sel; beginEdit(sel.shapes[i], hit, p, (sh) => { sel.shapes[i] = sh; sel.cov = null; d.samBlob = null; }, () => selChanged(d)); return true; }
  }
  return false;
}
function selectDown(p, right, e) {
  const d = doc;
  if (lasso) { lassoDown(p, false, e, S.selMode, 'select', lasso.add); return; }       // a lines / curve outline being placed
  if (right) { if (!selPointMenu(d, p, e)) selectNone(); return; }
  const add = !!e.shiftKey !== selAdd;                  // the New / Add switch on the bar; Shift flips it while held
  if (S.selMode === 'objects') { pickObject(d, p, add); return; }
  if (!e.shiftKey && grabSelection(d, p, selAdd, e.altKey && !selAdd)) return;      // with Add on, only the handles grab: a click inside a shape starts another
  if (S.selMode === 'rect') selDrag = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, add };
  else lassoDown(p, false, e, S.selMode, 'select', add);
}
/* Apply an action to the mask, limited to the selection. `pure(mask, W, H)` returns the changed mask.
   Region: the result is used inside the region only. Mask areas: actions that spread (grow, smooth, ...) run on
   the selected areas alone and are laid back over the rest; the others change the selected areas' own pixels. */
function applyPure(d, pure, spreads) {
  const W = d.w, H = d.h, m = d.mask, before = m.slice(), sel = d.sel, n = m.length;
  if (!sel) m.set(pure(before, W, H));
  else if (sel.type === 'objects') {
    const c = sel.cov;
    if (spreads) {
      const obj = new Uint8Array(n), rest = new Uint8Array(n);
      for (let i = 0; i < n; i++) { if (c[i]) obj[i] = before[i]; else rest[i] = before[i]; }
      const res = pure(obj, W, H);
      for (let i = 0; i < n; i++) { m[i] = res[i] > rest[i] ? res[i] : rest[i]; c[i] = res[i] ? 255 : 0; }
    } else {
      const res = pure(before, W, H);
      for (let i = 0; i < n; i++) if (c[i]) { m[i] = res[i]; if (!res[i]) c[i] = 0; }
    }
  } else {
    const c = selectionCov(d), res = pure(before, W, H);
    for (let i = 0; i < n; i++) { const k = c[i]; if (k) m[i] = k === 255 ? res[i] : (before[i] + (res[i] - before[i]) * k / 255 + 0.5) | 0; }
  }
  const changed = commit(d, before);
  if (sel && sel.type === 'objects') { if (!sel.cov.some(v => v)) d.sel = null; selChanged(d); }
  return changed;
}

