// SPDX-License-Identifier: MIT
/* ============================================================ clean up */
/* Fill holes and enclosed gaps up to `size` pixels wide. Background that has a spot deeper than size/2 from the
   mask is "open" and left alone; any background not connected to such a spot is a hole.
   A hole is filled to the level of the solid mask around it, and so is the fainter fringe that rings it: mask pixels
   below that level that join the hole, lie within `size` pixels of it, and are nearer to it than to open background
   (so the mask's own outer edge keeps its softness). A hole in an evenly grey area is therefore filled with that grey.
   Faint dimples are caught the same way: the search is repeated at each level that makes up a real share of the mask
   (white, or the grey of an evenly grey area), where anything fainter than that level counts as background. */
function holesArr(m, W, H, size) {
  const n = W * H, hist = new Uint32Array(256); let total = 0;
  for (let i = 0; i < n; i++) if (m[i] >= 128) { hist[m[i]]++; total++; }
  if (!total) return m.slice();
  const levels = [];
  for (let v = 129; v < 256; v++) if (hist[v] >= total * 0.01) levels.push(v);
  levels.sort((p, q) => hist[q] - hist[p]); levels.length = Math.min(levels.length, 6); levels.sort((p, q) => p - q);
  let out = holesAt(m, W, H, size, 128);
  for (const t of levels) out = holesAt(out, W, H, size, t);
  return out;
}
function holesAt(m, W, H, size, t) {
  const n = W * H, fg = new Uint8Array(n); let any = false;
  for (let i = 0; i < n; i++) if (m[i] >= t) { fg[i] = 1; any = true; }
  if (!any) return m.slice();
  const D = distSq(fg, W, H), lim = (size / 2) * (size / 2), out = m.slice(), open = new Uint8Array(n), hole = new Uint8Array(n);
  let stack = new Int32Array(1 << 16), top = 0;
  const push = (i, mark) => { if (top === stack.length) { const t = new Int32Array(stack.length * 2); t.set(stack); stack = t; } mark[i] = 1; stack[top++] = i; };
  const spread = (mark) => { while (top) { const i = stack[--top], x = i % W;
    if (x > 0 && !fg[i - 1] && !mark[i - 1]) push(i - 1, mark); if (x < W - 1 && !fg[i + 1] && !mark[i + 1]) push(i + 1, mark);
    if (i >= W && !fg[i - W] && !mark[i - W]) push(i - W, mark); if (i < n - W && !fg[i + W] && !mark[i + W]) push(i + W, mark); } };
  let anyOpen = false, anyHole = false;
  for (let i = 0; i < n; i++) if (!fg[i] && !open[i] && D[i] > lim) { push(i, open); spread(open); anyOpen = true; }
  for (let i = 0; i < n; i++) if (!fg[i] && !open[i]) { hole[i] = 1; anyHole = true; }
  if (!anyHole) return out;
  const DH = distSq(hole, W, H), DO = anyOpen ? distSq(open, W, H) : null, reach = size * size, seen = new Uint8Array(n), list = [];
  for (let s = 0; s < n; s++) {
    if (!hole[s] || seen[s]) continue;
    list.length = 0; let level = 0;
    push(s, seen);
    while (top) {
      const i = stack[--top], x = i % W; list.push(i);
      for (let k = 0; k < 4; k++) {
        const j = k === 0 ? (x > 0 ? i - 1 : -1) : k === 1 ? (x < W - 1 ? i + 1 : -1) : k === 2 ? (i >= W ? i - W : -1) : (i < n - W ? i + W : -1);
        if (j < 0 || seen[j]) continue;
        if (hole[j]) { push(j, seen); continue; }
        if (!fg[j]) continue;
        if (m[j] > level) level = m[j];
        if (m[j] < 255 && DH[j] <= reach && (!DO || DH[j] < DO[j])) push(j, seen);
      }
    }
    if (!level) level = 255;
    for (const j of list) if (out[j] < level) out[j] = level;
  }
  return out;
}
/* Remove isolated dots and thin lines up to `size` pixels wide. A mask area is kept whole if any part of it is
   deeper than size/2 from its edge; areas with no such part are removed. Kept areas are not changed at all. */
function specksArr(m, W, H, size) {
  const n = W * H, bg = new Uint8Array(n); let any = false;
  for (let i = 0; i < n; i++) if (m[i] < 128) { bg[i] = 1; any = true; }
  if (!any) return m.slice();
  const D = distSq(bg, W, H), lim = (size / 2) * (size / 2), keep = new Uint8Array(n);
  let stack = new Int32Array(1 << 16), top = 0;
  const push = (i) => { if (top === stack.length) { const t = new Int32Array(stack.length * 2); t.set(stack); stack = t; } keep[i] = 1; stack[top++] = i; };
  for (let s = 0; s < n; s++) {
    if (keep[s] || bg[s] || D[s] <= lim) continue;
    push(s);
    while (top) { const i = stack[--top], x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (!keep[j] && m[j]) push(j); } }
  }
  const out = m.slice();
  for (let i = 0; i < n; i++) if (!keep[i]) out[i] = 0;
  return out;
}

