// SPDX-License-Identifier: MIT
/* ============================================================ distance transform, grow/shrink, blur */
const INF = 1e20;
function edt1d(f, n, d, v, z) {
  let k = -1;
  for (let q = 0; q < n; q++) {
    if (f[q] >= INF) continue;
    if (k < 0) { k = 0; v[0] = q; z[0] = -Infinity; z[1] = Infinity; continue; }
    let p = v[k], s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p);
    while (s <= z[k]) { k--; p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); }
    k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  if (k < 0) { for (let q = 0; q < n; q++) d[q] = INF; return; }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + f[p]; }
}
/* Squared distance from every pixel to the nearest pixel where set[i] is non-zero. */
function distSq(set, W, H) {
  const D = new Float32Array(W * H), n = Math.max(W, H);
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) f[y] = set[y * W + x] ? 0 : INF;
    edt1d(f, H, d, v, z);
    for (let y = 0; y < H; y++) D[y * W + x] = d[y];
  }
  for (let y = 0; y < H; y++) {
    const o = y * W;
    for (let x = 0; x < W; x++) f[x] = D[o + x];
    edt1d(f, W, d, v, z);
    for (let x = 0; x < W; x++) D[o + x] = d[x];
  }
  return D;
}
/* Grey-level dilation by a disc of radius N whose rim fades over `soft` pixels (centred on N). */
function growCore(src, W, H, N, soft) {
  const n = W * H, hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) hist[src[i]]++;
  let levels = []; for (let v = 1; v < 256; v++) if (hist[v]) levels.push(v);
  if (!levels.length) return src.slice();
  if (levels.length > 12) { const mx = levels[levels.length - 1]; levels = []; for (let k = 1; k <= 12; k++) { const t = Math.round(k * 255 / 12); if (t <= mx) levels.push(t); } if (!levels.length) levels.push(mx); }
  const out = src.slice(), set = new Uint8Array(n);
  const lo = Math.max(0, N - soft / 2), hi = N + soft / 2, hard = soft <= 0, lim = hard ? (N + 0.5) * (N + 0.5) : hi * hi;
  for (const t of levels) {
    let any = false;
    for (let i = 0; i < n; i++) { const s = src[i] >= t ? 1 : 0; set[i] = s; any = any || s; }
    if (!any) continue;
    const D = distSq(set, W, H);
    for (let i = 0; i < n; i++) {
      const d2 = D[i]; if (d2 === 0 || d2 >= lim) continue;
      let k = 1;
      if (!hard) { const d = Math.sqrt(d2); if (d > lo) { const u = (d - lo) / (hi - lo); k = 1 - u * u * (3 - 2 * u); } }
      const v = (t * k + 0.5) | 0; if (v > out[i]) out[i] = v;
    }
  }
  return out;
}
function growArr(m, W, H, N, soft, shrink) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) if (m[o + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; } }
  const res = m.slice();
  if (x1 < 0) return res;
  const pad = Math.ceil(N + soft / 2) + 2;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, region = extract(m, W, x0, y0, w, h);
  let out;
  if (shrink) { for (let i = 0; i < region.length; i++) region[i] = 255 - region[i]; out = growCore(region, w, h, N, soft); for (let i = 0; i < out.length; i++) out[i] = 255 - out[i]; }
  else out = growCore(region, w, h, N, soft);
  blit(res, W, x0, y0, w, h, out);
  return res;
}
function growShrink(d, N, soft, shrink) { return applyPure(d, (m, W, H) => growArr(m, W, H, N, soft, shrink), true); }
function boxBlur(src, dst, W, H, r, horizontal) {
  const L = horizontal ? W : H, lines = horizontal ? H : W, stride = horizontal ? 1 : W, win = 2 * r + 1;
  for (let l = 0; l < lines; l++) {
    const base = horizontal ? l * W : l; let sum = 0;
    for (let k = -r; k <= r; k++) sum += src[base + clamp(k, 0, L - 1) * stride];
    for (let i = 0; i < L; i++) {
      dst[base + i * stride] = (sum / win + 0.5) | 0;
      sum += src[base + Math.min(L - 1, i + r + 1) * stride] - src[base + Math.max(0, i - r) * stride];
    }
  }
}
function gaussBlur(u8, W, H, radius) {
  const r = Math.max(1, Math.round(radius / 2)); let a = u8.slice(), b = new Uint8Array(u8.length);
  for (let pass = 0; pass < 3; pass++) { boxBlur(a, b, W, H, r, true); boxBlur(b, a, W, H, r, false); }
  return a;
}
async function maskOp(label, pure, spreads, nothing) {
  if (!doc) return;
  endStroke();
  const d = doc;
  await withBusy(label, () => { if (!applyPure(d, pure, spreads)) toast(nothing || lt('Nothing changed.')); });
}

/* Smooth the outline of every grey level: blur each level's shape, then cut it back to a clean edge at the same
   50% line, so straight edges stay where they are while dents fill and bumps and stair-steps go. */
function smoothCore(src, W, H, radius, edge) {
  const n = W * H, hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) hist[src[i]]++;
  let levels = []; for (let v = 1; v < 256; v++) if (hist[v]) levels.push(v);
  if (!levels.length) return src.slice();
  if (levels.length > 12) { const mx = levels[levels.length - 1]; levels = []; for (let k = 1; k <= 12; k++) { const t = Math.round(k * 255 / 12); if (t <= mx) levels.push(t); } if (!levels.length) levels.push(mx); }
  const out = new Uint8Array(n), set = new Uint8Array(n);
  const sigma = Math.max(1, Math.round(radius / 2)) + 0.5;                 // what gaussBlur's three box passes come to
  const gain = Math.max(1, sigma * 2.5066 / Math.max(0.75, edge));        // steepness that gives an `edge`-pixel fade
  for (const t of levels) {
    for (let i = 0; i < n; i++) set[i] = src[i] >= t ? 255 : 0;
    const b = gaussBlur(set, W, H, radius);
    for (let i = 0; i < n; i++) {
      const k = edge <= 0 ? (b[i] >= 128 ? 1 : 0) : 0.5 + (b[i] / 255 - 0.5) * gain;
      if (k <= 0) continue;
      const v = k >= 1 ? t : (t * k + 0.5) | 0; if (v > out[i]) out[i] = v;
    }
  }
  return out;
}
function smoothArr(m, W, H, radius, edge) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) if (m[o + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; } }
  const res = m.slice();
  if (x1 < 0) return res;
  const pad = Math.ceil(radius * 2) + 4;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  blit(res, W, x0, y0, w, h, smoothCore(extract(m, W, x0, y0, w, h), w, h, radius, edge));
  return res;
}
function smoothEdges(d, radius, edge) { return applyPure(d, (m, W, H) => smoothArr(m, W, H, radius, edge), true); }

