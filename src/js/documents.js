// SPDX-License-Identifier: MIT
/* ============================================================ documents */
/* createImageBitmap with options where the browser takes them, without where it does not. */
async function bitmap(blob, opts) {
  if (opts) { try { return await createImageBitmap(blob, opts); } catch (e) {} }
  return createImageBitmap(blob);
}
async function inflate(u8) {
  const ds = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(ds).arrayBuffer());
}
/* A PNG read directly, without a canvas: exact values whatever the browser's privacy settings do to canvas
   pixels (Brave and Firefox can add noise there). -> {w, h, data} as brightness with see-through counted as
   black, or null for a file this cannot read (not PNG, interlaced). */
async function decodePngMask(buf) {
  const b = new Uint8Array(buf), sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (b.length < 33 || typeof DecompressionStream === 'undefined') return null;
  for (let i = 0; i < 8; i++) if (b[i] !== sig[i]) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 8, w = 0, h = 0, depth = 0, ct = 0, il = 0, pal = null, trns = null, total = 0; const idat = [];
  while (p + 12 <= b.length) {
    const len = dv.getUint32(p), type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]), d = b.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); depth = b[p + 16]; ct = b[p + 17]; il = b[p + 20]; }
    else if (type === 'PLTE') pal = d; else if (type === 'tRNS') trns = d;
    else if (type === 'IDAT') { idat.push(d); total += d.length; } else if (type === 'IEND') break;
    p += 12 + len;
  }
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct];
  if (!w || !h || il !== 0 || !ch || (ct === 3 && !pal)) return null;
  const all = new Uint8Array(total); let o = 0; for (const d of idat) { all.set(d, o); o += d.length; }
  const raw = await inflate(all), bits = ch * depth, bpp = Math.max(1, bits >> 3), rowBytes = Math.ceil(w * bits / 8);
  if (raw.length < (rowBytes + 1) * h) return null;
  const out = new Uint8Array(w * h), step = depth === 16 ? 2 : 1, maxv = (1 << depth) - 1;
  const key = (trns && ct === 0 && trns.length >= 2) ? ((trns[0] << 8) | trns[1]) : -1;
  let prev = new Uint8Array(rowBytes);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (rowBytes + 1)], cur = raw.subarray(y * (rowBytes + 1) + 1, (y + 1) * (rowBytes + 1));
    if (f === 1) { for (let i = bpp; i < rowBytes; i++) cur[i] = (cur[i] + cur[i - bpp]) & 255; }
    else if (f === 2) { for (let i = 0; i < rowBytes; i++) cur[i] = (cur[i] + prev[i]) & 255; }
    else if (f === 3) { for (let i = 0; i < rowBytes; i++) cur[i] = (cur[i] + (((i >= bpp ? cur[i - bpp] : 0) + prev[i]) >> 1)) & 255; }
    else if (f === 4) {
      for (let i = 0; i < rowBytes; i++) {
        const a = i >= bpp ? cur[i - bpp] : 0, bb = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
        const pp = a + bb - c, pa = Math.abs(pp - a), pb = Math.abs(pp - bb), pc = Math.abs(pp - c);
        cur[i] = (cur[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? bb : c)) & 255;
      }
    }
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let lum, a = 255;
      if (ct === 0 || ct === 3) {
        let v;
        if (depth >= 8) v = depth === 16 ? ((cur[x * 2] << 8) | cur[x * 2 + 1]) : cur[x];
        else { const bit = x * depth; v = (cur[bit >> 3] >> (8 - depth - (bit & 7))) & maxv; }
        if (ct === 3) { lum = (pal[v * 3] * 299 + pal[v * 3 + 1] * 587 + pal[v * 3 + 2] * 114) / 1000; if (trns && v < trns.length) a = trns[v]; }
        else { if (v === key) a = 0; lum = depth === 16 ? v >> 8 : depth === 8 ? v : v * 255 / maxv; }
      } else {
        const i = x * ch * step;
        if (ct === 4) { lum = cur[i]; a = cur[i + step]; }
        else { lum = (cur[i] * 299 + cur[i + step] * 587 + cur[i + 2 * step] * 114) / 1000; if (ct === 6) a = cur[i + 3 * step]; }
      }
      out[row + x] = (lum * a / 255 + 0.5) | 0;
    }
    prev = cur;
  }
  return { w, h, data: out };
}
function resampleGray(src, sw, sh, dw, dh) {
  if (sw === dw && sh === dh) return src;
  const out = new Uint8Array(dw * dh), fx = sw / dw, fy = sh / dh;
  for (let y = 0; y < dh; y++) {
    const gy = clamp((y + 0.5) * fy - 0.5, 0, sh - 1), y0 = gy | 0, y1 = Math.min(sh - 1, y0 + 1), ty = gy - y0;
    for (let x = 0; x < dw; x++) {
      const gx = clamp((x + 0.5) * fx - 0.5, 0, sw - 1), x0 = gx | 0, x1 = Math.min(sw - 1, x0 + 1), tx = gx - x0;
      const a = src[y0 * sw + x0] * (1 - tx) + src[y0 * sw + x1] * tx, b = src[y1 * sw + x0] * (1 - tx) + src[y1 * sw + x1] * tx;
      out[y * dw + x] = (a * (1 - ty) + b * ty + 0.5) | 0;
    }
  }
  return out;
}
/* Does this browser hand back the canvas pixels it was given? Privacy protections may add noise. */
let canvasExactMemo = null;
function canvasExact() {
  if (canvasExactMemo !== null) return canvasExactMemo;
  try {
    const c = new OffscreenCanvas(16, 16), g = c.getContext('2d', { willReadFrequently: true }), img = g.createImageData(16, 16);
    for (let i = 0; i < 256; i++) { img.data[i * 4] = i; img.data[i * 4 + 1] = 255 - i; img.data[i * 4 + 2] = (i * 7) & 255; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    const back = g.getImageData(0, 0, 16, 16).data; let same = true;
    for (let i = 0; i < back.length; i++) if (back[i] !== img.data[i]) { same = false; break; }
    canvasExactMemo = same;
  } catch (e) { canvasExactMemo = false; }
  return canvasExactMemo;
}
let warnedInexact = false;
async function readMaskFile(file, w, h) {
  const png = await decodePngMask(await file.arrayBuffer()).catch(() => null);
  if (png) return resampleGray(png.data, png.w, png.h, w, h);
  if (!canvasExact() && !warnedInexact) { warnedInexact = true; toast(lt('This mask is not a plain PNG, and this browser adds privacy noise to pictures read that way: its values may be off by a level or two. Save it once here and it becomes exact.'), true); }
  const bmp = await bitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, w, h); bmp.close();
  const px = g.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < m.length; i++, p += 4) {
    const lum = 0.299 * px[p] + 0.587 * px[p + 1] + 0.114 * px[p + 2];
    m[i] = (lum * px[p + 3] / 255 + 0.5) | 0;            // a transparent part counts as black
  }
  return m;
}

async function loadDoc(entry) {
  let d = docs.get(entry.rel);
  const bmp = await bitmap(await backend.readImage(entry));
  if (!d) {
    const iw = bmp.width, ih = bmp.height;
    const s = S.maxSide > 0 ? Math.min(1, S.maxSide / Math.max(iw, ih)) : 1;
    const w = Math.max(1, Math.round(iw * s)), h = Math.max(1, Math.round(ih * s));
    let mask = new Uint8Array(w * h);
    if (entry.hasMask) {
      try { mask = await readMaskFile(await backend.readMask(entry), w, h); }
      catch (e) { console.error(e); toast(ltf('Could not read {name}; starting from an empty mask.', { name: entry.maskName }), true); }
    }
    d = { entry, w, h, iw, ih, mask, bmp: null, rgba: null, samBlob: null, undo: [], redo: [], bytes: 0,
          stateId: 0, savedId: 0, lastPt: null, view: null, used: 0, box: null };
    docs.set(entry.rel, d);
  }
  d.bmp = bmp; d.used = ++useCounter;
  return d;
}
function closeDoc() {
  if (!doc) return;
  endStroke(); lasso = null; edit = null; selDrag = null;
  if (doc.bmp) { doc.bmp.close(); doc.bmp = null; }
  doc.rgba = null; doc.samBlob = null; doc = null;
}

let navToken = 0;
async function gotoIndex(i) {
  if (i < 0 || i >= state.entries.length || i === state.cur) return;
  if (inpPending) { toast(lt('Keep or discard the erased picture first.'), true); return; }
  const token = ++navToken;
  const prev = state.entries[state.cur];
  const entry = state.entries[i];
  closeDoc();
  state.cur = i;
  if (!picked.has(entry.rel)) { picked.clear(); picked.add(entry.rel); pickAnchor = i; }
  paintPicked();
  if (prev) updateRow(prev);
  updateRow(entry);
  entry.row.scrollIntoView({ block: 'nearest' });
  let d;
  try { d = await loadDoc(entry); }
  catch (e) { if (token === navToken) { toast(ltf('Could not open {name}: {error}', { name: entry.rel, error: e.message || e }), true); updateUi(); requestDraw(); } return; }
  if (token !== navToken) { if (d.bmp) { d.bmp.close(); d.bmp = null; } return; }
  doc = d;
  ovCanvas.width = d.w; ovCanvas.height = d.h;
  if (!d.view) fitView(); else { reseat(d); view = d.view; }
  rebuildOverlay();
  enforceBudget();
  updateUi(); requestDraw();
  showTexts();
}

