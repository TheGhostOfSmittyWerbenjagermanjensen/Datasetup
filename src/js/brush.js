// SPDX-License-Identifier: MIT
/* ============================================================ brush engine */
let tool = 'brush', brushLut = null, stroke = null, panning = null, spaceDown = false;
const LUT_N = 1024;
function getLut() {
  if (brushLut) return brushLut;
  const R = Math.max(0.5, S.size / 2);
  let inner = R * (1 - S.soft / 100);
  if (R - inner < 1) inner = Math.max(0, R - 1);          // at least a one-pixel fade, so hard edges are not jagged
  const lut = new Uint8Array(LUT_N + 1);
  for (let i = 0; i <= LUT_N; i++) {
    const d = Math.sqrt(i / LUT_N) * R;
    let a = 1;
    if (d > inner) { const t = clamp((d - inner) / (R - inner), 0, 1); a = 1 - t * t * (3 - 2 * t); }
    lut[i] = Math.round(a * 255);
  }
  if (R <= 0.75) lut[0] = 255;
  return (brushLut = lut);
}
function beginStroke(x, y, erase, shift) {
  const d = doc, n = d.w * d.h;
  if (!d._base || d._base.length !== n) { d._base = new Uint8Array(n); d._cov = new Uint8Array(n); }
  d._base.set(d.mask);
  stroke = { erase, x, y, x0: d.w, y0: d.h, x1: -1, y1: -1 };
  if (shift && d.lastPt) { stroke.x = d.lastPt.x; stroke.y = d.lastPt.y; strokeTo(x, y); }
  else { stamp(x, y); flushStroke(); }
}
function stamp(cx, cy) {
  const d = doc, W = d.w, H = d.h, m = d.mask, base = d._base, cov = d._cov, lut = getLut();
  const R = Math.max(0.5, S.size / 2), R2 = R * R, inv = LUT_N / R2;
  const target = stroke.erase ? 0 : S.grey, k = S.strength / 100 / 255, blend = S.blend;
  const xa = Math.max(0, Math.floor(cx - R)), xb = Math.min(W - 1, Math.ceil(cx + R));
  const ya = Math.max(0, Math.floor(cy - R)), yb = Math.min(H - 1, Math.ceil(cy + R));
  if (xb < xa || yb < ya) return;
  for (let y = ya; y <= yb; y++) {
    const dy = y + 0.5 - cy, dy2 = dy * dy; let i = y * W + xa;
    for (let x = xa; x <= xb; x++, i++) {
      const dx = x + 0.5 - cx, d2 = dx * dx + dy2;
      if (d2 >= R2) continue;
      const a = lut[(d2 * inv) | 0];
      if (a <= cov[i]) continue;
      cov[i] = a;
      const b = base[i]; let v = b + (target - b) * a * k;
      if (blend === 'lighten' && v < b) v = b; else if (blend === 'darken' && v > b) v = b;
      m[i] = (v + 0.5) | 0;
    }
  }
  if (xa < stroke.x0) stroke.x0 = xa; if (ya < stroke.y0) stroke.y0 = ya;
  if (xb > stroke.x1) stroke.x1 = xb; if (yb > stroke.y1) stroke.y1 = yb;
  if (!stroke.dirty) stroke.dirty = { x0: xa, y0: ya, x1: xb, y1: yb };
  else { const q = stroke.dirty; if (xa < q.x0) q.x0 = xa; if (ya < q.y0) q.y0 = ya; if (xb > q.x1) q.x1 = xb; if (yb > q.y1) q.y1 = yb; }
}
function strokeTo(x, y) {
  const dx = x - stroke.x, dy = y - stroke.y, dist = Math.hypot(dx, dy);
  const spacing = Math.max(0.5, S.size / 2 * 0.15), n = Math.max(1, Math.ceil(dist / spacing));
  for (let i = 1; i <= n; i++) stamp(stroke.x + dx * i / n, stroke.y + dy * i / n);
  stroke.x = x; stroke.y = y; flushStroke();
}
function flushStroke() {
  const q = stroke.dirty; if (!q) return;
  rebuildOverlay(q.x0, q.y0, q.x1, q.y1); stroke.dirty = null; requestDraw();
}
function endStroke() {
  if (!stroke || !doc) { stroke = null; return; }
  const s = stroke, d = doc; stroke = null;
  d.lastPt = { x: s.x, y: s.y };
  if (s.x1 < 0) return;
  commit(d, d._base, s, true, d._cov);
  for (let y = s.y0; y <= s.y1; y++) d._cov.fill(0, y * d.w + s.x0, y * d.w + s.x1 + 1);
}

