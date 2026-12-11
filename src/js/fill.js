// SPDX-License-Identifier: MIT
/* ============================================================ fill */
function imageRgba(d) {
  if (d.rgba) return d.rgba;
  const c = new OffscreenCanvas(d.w, d.h), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(d.bmp, 0, 0, d.w, d.h);
  return (d.rgba = g.getImageData(0, 0, d.w, d.h).data);
}
function floodSelect(d, sx, sy) {
  const W = d.w, H = d.h, n = W * H, sel = new Uint8Array(n), thr = S.fillThr;
  let match;
  if (S.fillSrc === 'image') {
    const px = imageRgba(d), p = (sy * W + sx) * 4, r = px[p], g = px[p + 1], b = px[p + 2], a = px[p + 3], tr = !!S.fillTransp;
    if (!tr && a < 128) return null;
    if (S.fillStop && d.mask[sy * W + sx] >= 128) return null;
    const wall = S.fillStop ? d.mask : null;                // a fuzzy fill may be told not to run through mask already there
    match = (i) => {
      if (wall && wall[i] >= 128) return false;
      const q = i * 4, A = px[q + 3];
      if (!tr && A < 128) return false;
      if (tr && A < 8 && a < 8) return true;               // fully see-through pixels match each other whatever colour they hide
      return Math.abs(px[q] - r) <= thr && Math.abs(px[q + 1] - g) <= thr && Math.abs(px[q + 2] - b) <= thr && Math.abs(A - a) <= thr;
    };
  } else {
    const m = d.mask, s = m[sy * W + sx];
    match = (i) => Math.abs(m[i] - s) <= thr;
  }
  if (!S.fillContig) { for (let i = 0; i < n; i++) if (match(i)) sel[i] = 255; return sel; }
  let stack = new Int32Array(1 << 16), top = 0;
  const push = (v) => { if (top === stack.length) { const t = new Int32Array(stack.length * 2); t.set(stack); stack = t; } stack[top++] = v; };
  push(sy * W + sx);
  while (top) {
    const i0 = stack[--top];
    if (sel[i0] || !match(i0)) continue;
    const y = (i0 / W) | 0, row = y * W;
    let xl = i0 - row, xr = xl;
    while (xl > 0 && !sel[row + xl - 1] && match(row + xl - 1)) xl--;
    while (xr < W - 1 && !sel[row + xr + 1] && match(row + xr + 1)) xr++;
    sel.fill(255, row + xl, row + xr + 1);
    for (const ny of [y - 1, y + 1]) {
      if (ny < 0 || ny >= H) continue;
      const nrow = ny * W; let inRun = false;
      for (let x = xl; x <= xr; x++) {
        const j = nrow + x, ok = !sel[j] && match(j);
        if (ok && !inRun) push(j);
        inRun = ok;
      }
    }
  }
  return sel;
}
/* "Fill up to the mask": widen a fill so that it meets the mask around it with no faint seam.
   1. From the filled area, climb any faded edge next to it: a neighbour that is at least as strong as the pixel it
      is reached from, and still fainter than the fill, joins the fill. The climb ends at the top of the edge (the
      solid middle of a brushed border), so it never runs down the far side.
   2. Whatever fainter-than-the-fill pixels are then left wholly within `reach` pixels of the fill (stray holes and
      pixels along a rough edge, small dips the climb could not cross) join it too. Anything that runs on beyond that
      distance, such as the open background outside a border, is left alone. */
function solidSelect(d, sel, target, reach) {
  const W = d.w, H = d.h, n = W * H, m = d.mask, out = sel.slice();
  let stack = new Int32Array(1 << 16), top = 0;
  const push = (v) => { if (top === stack.length) { const t = new Int32Array(stack.length * 2); t.set(stack); stack = t; } stack[top++] = v; };
  const around = (i, f) => { const x = i % W; if (x > 0) f(i - 1); if (x < W - 1) f(i + 1); if (i >= W) f(i - W); if (i < n - W) f(i + W); };
  let any = false;
  for (let i = 0; i < n; i++) if (out[i]) { any = true; let edge = false; around(i, j => { if (!out[j]) edge = true; }); if (edge) push(i); }
  if (!any) return out;
  while (top) { const i = stack[--top], v = m[i]; around(i, j => { if (!out[j] && m[j] > 0 && m[j] >= v && m[j] < target) { out[j] = 255; push(j); } }); }
  if (!(reach > 0)) return out;
  const D = distSq(out, W, H), lim = reach * reach, seen = new Uint8Array(n), list = [];
  for (let s = 0; s < n; s++) {
    if (out[s] || seen[s] || m[s] >= target || D[s] > lim) continue;
    list.length = 0; let far = false; seen[s] = 1; push(s);
    while (top) { const i = stack[--top]; list.push(i);
      around(i, j => { if (out[j] || seen[j] || m[j] >= target) return; if (D[j] > lim) { far = true; return; } seen[j] = 1; push(j); }); }
    if (!far) for (const i of list) out[i] = 255;
  }
  return out;
}
function applySelection(d, sel, target, strength, blend) {
  const m = d.mask, before = m.slice(), k = strength / 255;
  for (let i = 0; i < m.length; i++) {
    const a = sel[i]; if (!a) continue;
    const b = m[i]; let v = b + (target - b) * a * k;
    if (blend === 'lighten' && v < b) v = b; else if (blend === 'darken' && v > b) v = b;
    m[i] = (v + 0.5) | 0;
  }
  return commit(d, before, null, true, sel);
}
let lastFill = null;                 // the latest fill click: changing a fill setting right after re-does it
const FILL_LIVE = ['fillThr', 'fillFeather', 'fillContig', 'fillSrc', 'fillTransp', 'fillStop', 'fillSolid'];
async function doFill(x, y, black) {
  const d = doc; x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= d.w || y >= d.h) return;
  await withBusy(lt('Filling…'), () => {
    lastFill = { d, x, y, black, applied: false, id: d.stateId };
    let sel = floodSelect(d, x, y);
    if (!sel) { toast(S.fillStop && S.fillSrc === 'image' && d.mask[y * d.w + x] >= 128 ? lt('That spot is already masked, and “Stop at existing mask” is on.') : lt('That spot is see-through in the image. Tick “Fill transparent areas” to fill it.')); return; }
    const solid = S.fillSolid && !black;
    if (solid) sel = solidSelect(d, sel, S.grey, S.cleanPx);
    if (S.fillFeather > 0) { const soft = gaussBlur(sel, d.w, d.h, S.fillFeather);
      if (solid) { for (let i = 0; i < sel.length; i++) if (soft[i] > sel[i]) sel[i] = soft[i]; } else sel = soft; }   // a solid fill fades outward only
    lastFill.applied = applySelection(d, sel, black ? 0 : S.grey, S.strength / 100, S.blend);
    lastFill.id = d.stateId;
    if (!lastFill.applied) toast(lt('Nothing changed: that area already has this value.'));
  });
}
/* A fill setting changed. If the last thing done to this image was a fill, take it back and fill again from the
   same spot with the new setting, so the threshold can be tuned while watching the result. */
let refillBusy = false, refillAgain = false;
async function refill() {
  const f = lastFill;
  if (!f || tool !== 'fill' || doc !== f.d || doc.stateId !== f.id) return;
  if (refillBusy) { refillAgain = true; return; }
  refillBusy = true;
  try { if (f.applied) undo(); await doFill(f.x, f.y, f.black); }
  finally { refillBusy = false; if (refillAgain) { refillAgain = false; refill(); } }
}

