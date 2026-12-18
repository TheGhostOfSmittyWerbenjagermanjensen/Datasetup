// SPDX-License-Identifier: MIT
/* ============================================================ history */
let histBytes = 0, idCounter = 0;
function rleEncode(u8) {
  const n = u8.length; let runs = 0;
  for (let i = 0; i < n;) { const v = u8[i]; let j = i + 1; while (j < n && u8[j] === v && j - i < 65535) j++; runs++; i = j; if (runs * 3 > n) return null; }
  const out = new Uint8Array(runs * 3); let o = 0;
  for (let i = 0; i < n;) { const v = u8[i]; let j = i + 1; while (j < n && u8[j] === v && j - i < 65535) j++; const L = j - i; out[o++] = v; out[o++] = L & 255; out[o++] = L >> 8; i = j; }
  return out;
}
function rleDecode(rle, n) {
  const out = new Uint8Array(n); let o = 0;
  for (let i = 0; i < rle.length; i += 3) { const L = rle[i + 1] | (rle[i + 2] << 8); out.fill(rle[i], o, o + L); o += L; }
  return out;
}
function pack(u8) { const r = u8.length >= 512 ? rleEncode(u8) : null; return r ? { r: 1, d: r, n: u8.length } : { r: 0, d: u8, n: u8.length }; }
function unpack(p) { return p.r ? rleDecode(p.d, p.n) : p.d; }
function extract(arr, W, x, y, w, h) {
  const out = new Uint8Array(w * h);
  for (let r = 0; r < h; r++) out.set(arr.subarray((y + r) * W + x, (y + r) * W + x + w), r * w);
  return out;
}
function blit(arr, W, x, y, w, h, data) {
  for (let r = 0; r < h; r++) arr.set(data.subarray(r * w, (r + 1) * w), (y + r) * W + x);
}
function dropEntry(d, e) { const size = e.p.d.length + (e.q ? e.q.d.length : 0); d.bytes -= size; histBytes -= size; }
/* Record a change: `before` holds the old values (whole mask, or just the hint rectangle's when `packed`). */
/* Record a change. `paint` is true for the hand tools (brush, eraser, lasso, fill): the pixels they set are
   remembered in d.manual, so SAM can be told to stop at mask the user painted and ignore everything else.
   Any other change (SAM, panel actions, paste) clears that mark on the pixels it touches.
   `cover` (0..255 per pixel) is where the hand tool passed: masked pixels it covered count as painted even when
   their value did not change, so a border drawn across mask that was already there is still the user's border. */
function commit(d, before, hint, paint, cover) {
  const W = d.w, H = d.h, m = d.mask;
  let x0 = hint ? hint.x0 : 0, y0 = hint ? hint.y0 : 0, x1 = hint ? hint.x1 : W - 1, y1 = hint ? hint.y1 : H - 1;
  if (x1 < x0 || y1 < y0) return false;
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = y0; y <= y1; y++) {
    const o = y * W;
    for (let x = x0; x <= x1; x++) if (m[o + x] !== before[o + x]) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; maxY = y; }
  }
  const over = (i) => cover[i] >= 128 && m[i] > 0;             // painted over, and masked
  if (paint && cover) {
    if (maxX < 0) {                                           // nothing changed value: only note what was painted over
      for (let y = y0; y <= y1; y++) { const o = y * W; for (let x = x0; x <= x1; x++) if (over(o + x)) { if (!d.manual) d.manual = new Uint8Array(W * H); d.manual[o + x] = 1; } }
      return false;
    }
    for (let y = y0; y <= y1; y++) { const o = y * W; for (let x = x0; x <= x1; x++) if (over(o + x) && !(d.manual && d.manual[o + x])) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; } }
  }
  if (maxX < 0) return false;
  const w = maxX - minX + 1, h = maxY - minY + 1;
  const p = pack(extract(before, W, minX, minY, w, h));
  if (paint && !d.manual) d.manual = new Uint8Array(W * H);
  let q = null;
  if (d.manual) {
    const man = d.manual; q = pack(extract(man, W, minX, minY, w, h));
    for (let y = minY; y <= maxY; y++) { const o = y * W; for (let x = minX; x <= maxX; x++) { if (m[o + x] !== before[o + x]) man[o + x] = paint && m[o + x] ? 1 : 0; else if (paint && cover && over(o + x)) man[o + x] = 1; } }
  }
  for (const e of d.redo) dropEntry(d, e);
  d.redo.length = 0;
  const e = { x: minX, y: minY, w, h, p, q, prev: d.stateId, id: ++idCounter };
  const size = p.d.length + (q ? q.d.length : 0);
  d.undo.push(e); d.bytes += size; histBytes += size; d.stateId = e.id;
  while (d.undo.length > S.maxSteps) dropEntry(d, d.undo.shift());
  enforceBudget();
  rebuildOverlay(minX, minY, maxX, maxY);
  updateRow(d.entry); updateUi(); requestDraw();
  return true;
}
function step(d, from, to, isUndo) {
  const e = from.pop(); if (!e) return;
  const cur = extract(d.mask, d.w, e.x, e.y, e.w, e.h);
  blit(d.mask, d.w, e.x, e.y, e.w, e.h, unpack(e.p));
  dropEntry(d, e);
  e.p = pack(cur);
  if (e.q && d.manual) { const curQ = extract(d.manual, d.w, e.x, e.y, e.w, e.h); blit(d.manual, d.w, e.x, e.y, e.w, e.h, unpack(e.q)); e.q = pack(curQ); }
  const size = e.p.d.length + (e.q ? e.q.d.length : 0); d.bytes += size; histBytes += size;
  to.push(e);
  d.stateId = isUndo ? e.prev : e.id;
  rebuildOverlay(e.x, e.y, e.x + e.w - 1, e.y + e.h - 1);
  updateRow(d.entry); updateUi(); requestDraw();
}
function undo() { if (ws === 'tags') return panelMode === 'image' ? textUndo(lastTextKind, false) : bulkStep(false); if (doc && tool === 'inpaint') return inpStep(doc, false); if (doc) { endStroke(); step(doc, doc.undo, doc.redo, true); } }
function redo() { if (ws === 'tags') return panelMode === 'image' ? textUndo(lastTextKind, true) : bulkStep(true); if (doc && tool === 'inpaint') return inpStep(doc, true); if (doc) { endStroke(); step(doc, doc.redo, doc.undo, false); } }

function memoryUsed() { let t = histBytes; for (const d of docs.values()) t += d.mask.length + (d.manual ? d.manual.length : 0); return t; }
function enforceBudget() {
  const budget = S.memMB * 1048576;
  if (memoryUsed() <= budget) return;
  const others = [...docs.values()].filter(d => d !== doc).sort((a, b) => a.used - b.used);
  for (const d of others) {                       // oldest history of images not on screen goes first
    while (memoryUsed() > budget && d.undo.length) dropEntry(d, d.undo.shift());
    while (memoryUsed() > budget && d.redo.length) dropEntry(d, d.redo.shift());
  }
  for (const d of others) {                       // then saved images' masks (they reload from disk)
    if (memoryUsed() <= budget) break;
    if (!isDirty(d)) { for (const e of d.undo) dropEntry(d, e); for (const e of d.redo) dropEntry(d, e); docs.delete(d.entry.rel); }
  }
  if (doc) while (memoryUsed() > budget && doc.undo.length > 5) dropEntry(doc, doc.undo.shift());
}

