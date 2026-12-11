// SPDX-License-Identifier: MIT
/* ============================================================ lasso */
/* A closed outline -> how much of each pixel it covers (0..255). Non-zero winding, four sub-rows per pixel with exact
   horizontal coverage. Done here, not with a canvas, so values are exact in browsers that add noise to canvas readback. */
function rasterPolygon(pts, W, H) {
  const sel = new Uint8Array(W * H), n = pts.length; if (n < 3) return sel;
  const ex0 = [], ey0 = [], ey1 = [], eslope = [], edir = [];
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    if (a.y === b.y) continue;
    const up = a.y < b.y, lo = up ? a : b, hi = up ? b : a;
    ex0.push(lo.x); ey0.push(lo.y); ey1.push(hi.y); eslope.push((hi.x - lo.x) / (hi.y - lo.y)); edir.push(up ? 1 : -1);
    if (lo.y < minY) minY = lo.y; if (hi.y > maxY) maxY = hi.y;
  }
  const y0 = Math.max(0, Math.floor(minY)), y1 = Math.min(H - 1, Math.ceil(maxY)), acc = new Float32Array(W + 1), E = ex0.length;
  const xs = [], ds = [];
  for (let y = y0; y <= y1; y++) {
    let lo = W, hi = -1;
    for (let k = 0; k < 4; k++) {
      const sy = y + (k + 0.5) / 4; xs.length = 0; ds.length = 0;
      for (let e = 0; e < E; e++) if (sy >= ey0[e] && sy < ey1[e]) { xs.push(ex0[e] + (sy - ey0[e]) * eslope[e]); ds.push(edir[e]); }
      const order = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
      let wind = 0, prev = 0;
      for (const i of order) {
        if (wind !== 0) {
          let xa = Math.max(0, prev), xb = Math.min(W, xs[i]);
          if (xb > xa) {
            const ia = Math.floor(xa), ib = Math.floor(xb);
            if (ia === ib) acc[ia] += xb - xa;
            else { acc[ia] += ia + 1 - xa; for (let x = ia + 1; x < ib; x++) acc[x] += 1; acc[ib] += xb - ib; }
            if (ia < lo) lo = ia; if (ib > hi) hi = ib;
          }
        }
        wind += ds[i]; prev = xs[i];
      }
    }
    if (hi >= lo) { const row = y * W; for (let x = lo; x <= Math.min(hi, W - 1); x++) { const v = acc[x] * 63.75 + 0.5; sel[row + x] = v > 255 ? 255 : v | 0; } acc.fill(0, lo, hi + 1); }
  }
  return sel;
}
/* A smooth closed curve through the points (Catmull-Rom), as short straight pieces. */
function splinePoints(p) {
  const n = p.length; if (n < 3) return p.slice();
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n], d = p[(i + 2) % n];
    const steps = Math.max(6, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / 2));
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      out.push({ x: 0.5 * ((2 * b.x) + (-a.x + c.x) * t + (2 * a.x - 5 * b.x + 4 * c.x - d.x) * t2 + (-a.x + 3 * b.x - 3 * c.x + d.x) * t3),
                 y: 0.5 * ((2 * b.y) + (-a.y + c.y) * t + (2 * a.y - 5 * b.y + 4 * c.y - d.y) * t2 + (-a.y + 3 * b.y - 3 * c.y + d.y) * t3) });
    }
  }
  return out;
}
let lasso = null;                    // {mode, pts, erase, dragging, purpose: 'fill' | 'select', add}
function lassoOutline(l) { return l.mode === 'spline' ? splinePoints(l.pts) : l.pts; }
function cancelLasso() { if (lasso) { lasso = null; requestDraw(); } }
function lassoHint() {
  $('lassoHint').textContent = S.lassoMode === 'free' ? lt('Drag around an area. Right-drag erases it.')
    : lt('Click to place points; right-click the first point to erase instead. Enter or double-click closes · Backspace removes a point · Esc cancels.');
  $('selHint').textContent = lt({ rect: ltx('Drag a box.'), free: ltx('Drag around an area.'), poly: ltx('Click points; Enter or double-click closes.'), spline: ltx('Click points; Enter or double-click closes.'),
    objects: ltx('Click a masked area to select all of it.') }[S.selMode]) + ' ' + (S.selMode === 'objects' ? lt('Shift-click adds or removes one.') : lt('Shift adds another. Drag a selection or its handles to adjust it.'))
    + (S.selMode === 'poly' || S.selMode === 'spline' ? ' ' + lt('Click its outline to add a point; Alt-click a point to remove it.') : '') + ' ' + lt('Actions and SAM then apply only there.');
}
async function finishLasso() {
  const l = lasso, d = doc; lasso = null; requestDraw();
  if (!l || !d || l.pts.length < 3) return;
  if (l.purpose === 'select') { addShape(d, { kind: l.mode === 'free' ? 'free' : l.mode, pts: l.pts }, l.add); return; }
  await withBusy(lt('Filling…'), () => {
    let sel = rasterPolygon(lassoOutline(l), d.w, d.h);
    if (!S.lassoAA) for (let i = 0; i < sel.length; i++) sel[i] = sel[i] >= 128 ? 255 : 0;
    if (S.lassoFeather > 0) sel = gaussBlur(sel, d.w, d.h, S.lassoFeather);
    if (!applySelection(d, sel, l.erase ? 0 : S.grey, S.strength / 100, S.blend)) toast(lt('Nothing changed: that area already has this value.'));
  });
}
function lassoDown(p, right, e, mode, purpose, add) {
  mode = mode || S.lassoMode; purpose = purpose || 'fill';
  if (mode === 'free') { lasso = { mode: 'free', pts: [{ x: p.x, y: p.y }], erase: right, dragging: true, purpose, add }; return; }
  if (!lasso) { lasso = { mode, pts: [{ x: p.x, y: p.y }], erase: right, purpose, add }; requestDraw(); return; }
  const f = lasso.pts[0], near = Math.hypot((p.x - f.x) * view.scale, (p.y - f.y) * view.scale) < 9;
  if ((near || e.detail >= 2) && lasso.pts.length >= 3) { finishLasso(); return; }
  if (e.detail < 2) lasso.pts.push({ x: p.x, y: p.y });
  requestDraw();
}
function drawLasso(ox, oy, scale) {
  if (!lasso || !lasso.pts.length) return;
  const pts = lasso.pts.slice();
  if (!lasso.dragging && pointer.inside) pts.push({ x: (pointer.x - ox) / scale, y: (pointer.y - oy) / scale });   // the piece being placed
  const line = lasso.mode === 'spline' && pts.length >= 3 ? splinePoints(pts) : pts;
  ctx.beginPath(); line.forEach((q, i) => { const x = ox + q.x * scale, y = oy + q.y * scale; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  if (line.length > 2) ctx.closePath();
  ctx.fillStyle = lasso.purpose === 'select' ? 'rgba(127,227,255,0.12)' : lasso.erase ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.18)'; ctx.fill();
  ctx.lineWidth = 1; ctx.strokeStyle = '#000'; ctx.stroke(); ctx.setLineDash([5, 4]); ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.setLineDash([]);
  if (!lasso.dragging) for (const [i, q] of lasso.pts.entries()) { const x = ox + q.x * scale, y = oy + q.y * scale; const k = handleSize() - 1; ctx.fillStyle = i ? '#fff' : '#5aa9ff'; ctx.fillRect(x - k / 2, y - k / 2, k, k); ctx.strokeStyle = '#000'; ctx.strokeRect(x - k / 2 - 0.5, y - k / 2 - 0.5, k + 1, k + 1); }
}

