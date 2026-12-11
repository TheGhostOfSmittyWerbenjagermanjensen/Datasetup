// SPDX-License-Identifier: MIT
/* ============================================================ copy a mask to another image */
let clip = null;                    // {w, h, data, from}
function setClipState() { $('clipState').textContent = clip ? ltf('Copied from {name} ({w}×{h}).', { name: clip.from, w: clip.w, h: clip.h }) : ''; }
function copyMask() {
  if (!doc) return;
  endStroke();
  clip = { w: doc.w, h: doc.h, data: doc.mask.slice(), from: doc.entry.rel };
  setClipState(); updateUi(); toast(lt('Mask copied. Go to another image and paste.'));
}
/* Another image's mask as it stands: its unsaved edits if it is open in memory, else its file. */
async function maskOfEntry(e) {
  const d = docs.get(e.rel);
  if (d) return { w: d.w, h: d.h, data: d.mask.slice(), from: e.rel };
  if (!e.hasMask) return null;
  const blob = await backend.readMask(e);
  const png = await decodePngMask(await blob.arrayBuffer()).catch(() => null);
  if (png) return { w: png.w, h: png.h, data: png.data, from: e.rel };
  const bmp = await bitmap(blob); const w = bmp.width, h = bmp.height; bmp.close();
  return { w, h, data: await readMaskFile(blob, w, h), from: e.rel };
}
function pasteInto(d, src, mode) {
  const stretched = Math.abs((src.w / src.h) / (d.w / d.h) - 1) > 0.02;
  const s = resampleGray(src.data, src.w, src.h, d.w, d.h), m = d.mask, before = m.slice();
  for (let i = 0; i < m.length; i++) {
    const v = s[i];
    if (mode === 'add') { if (v > m[i]) m[i] = v; }
    else if (mode === 'subtract') m[i] = (m[i] * (255 - v) / 255 + 0.5) | 0;
    else if (mode === 'intersect') { if (v < m[i]) m[i] = v; }
    else m[i] = v;
  }
  const changed = commit(d, before);
  if (stretched) toast(ltf('Pasted, but {name} is a different shape from this image, so its mask was stretched to fit.', { name: src.from }), true);
  else toast(changed ? ltf('Pasted the mask from {name}.', { name: src.from }) : lt('Pasted, and nothing changed: the mask was already the same.'));
}
async function pasteMask() {
  if (!doc) return;
  if (!clip) { toast(lt('Copy a mask first (Copy mask, or Ctrl+C).')); return; }
  endStroke(); const d = doc;
  await withBusy(lt('Pasting…'), () => pasteInto(d, clip, S.pasteMode));
}
async function pastePrevious() {
  if (!doc || state.cur <= 0) return;
  endStroke(); const d = doc, e = state.entries[state.cur - 1];
  await withBusy(lt('Pasting…'), async () => {
    const src = await maskOfEntry(e);
    if (!src) { toast(ltf('{name} has no mask to copy.', { name: e.rel })); return; }
    if (doc === d) pasteInto(d, src, S.pasteMode);
  });
}

