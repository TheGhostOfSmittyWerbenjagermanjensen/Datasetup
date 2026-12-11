// SPDX-License-Identifier: MIT
/* ============================================================ PNG writing / saving */
let crcTable = null;
function crc32(buf, crc) {
  if (!crcTable) { crcTable = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c >>> 0; } }
  crc = crc ^ 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) crc = crcTable[(crc ^ buf[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function pngChunk(type, data) {
  const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length), 0));
  return out;
}
/* The rows of a PNG, filtered and packed. Each row is tried with the five PNG filters and keeps the one whose
   bytes are smallest in total, which is what makes a photograph pack well. The packing itself is done by the server
   at the chosen level (1 to 9) when there is one; a browser alone packs at its own fixed level. */
async function pngPack(rows, rowBytes, bpp, h) {
  const out = new Uint8Array((rowBytes + 1) * h), cand = [0, 1, 2, 3, 4].map(() => new Uint8Array(rowBytes));
  for (let y = 0; y < h; y++) {
    const cur = rows.subarray(y * rowBytes, (y + 1) * rowBytes), prev = y ? rows.subarray((y - 1) * rowBytes, y * rowBytes) : null, sums = [0, 0, 0, 0, 0];
    for (let i = 0; i < rowBytes; i++) {
      const x = cur[i], a = i >= bpp ? cur[i - bpp] : 0, b = prev ? prev[i] : 0, c = prev && i >= bpp ? prev[i - bpp] : 0;
      const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c), pae = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      const v = [x, (x - a) & 255, (x - b) & 255, (x - ((a + b) >> 1)) & 255, (x - pae) & 255];
      for (let f = 0; f < 5; f++) { cand[f][i] = v[f]; sums[f] += v[f] < 128 ? v[f] : 256 - v[f]; }
    }
    let best = 0; for (let f = 1; f < 5; f++) if (sums[f] < sums[best]) best = f;
    out[y * (rowBytes + 1)] = best; out.set(cand[best], y * (rowBytes + 1) + 1);
  }
  if (MS && backend && backend.kind === 'http' && out.length < 60 * 1024 * 1024) {
    try { return new Uint8Array(await (await api('/api/deflate?level=' + clamp(Math.round(S.pngLevel), 1, 9), { method: 'POST', body: new Blob([out]) })).arrayBuffer()); } catch (e) { console.error(e); }
  }
  return new Uint8Array(await new Response(new Blob([out]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
}
/* 8-bit greyscale PNG: what Fizgig, OneTrainer and image editors all read as a plain black-and-white mask. */
async function encodeGrayPng(u8, w, h) {
  if (typeof CompressionStream === 'undefined') {               // an old browser: let its canvas write the PNG
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h);
    for (let i = 0, p = 0; i < u8.length; i++, p += 4) { img.data[p] = img.data[p + 1] = img.data[p + 2] = u8[i]; img.data[p + 3] = 255; }
    g.putImageData(img, 0, 0);
    return c.convertToBlob({ type: 'image/png' });
  }
  const comp = await pngPack(u8, w, 1, h);
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h); ihdr[8] = 8; ihdr[9] = 0;
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', ihdr), pngChunk('IDAT', comp), pngChunk('IEND', new Uint8Array(0))], { type: 'image/png' });
}
/* Returns how much of the mask is white (0..1), or -1 when the mask is wholly black: then no file is written, and a
   file that is there is removed (a copy is kept when backups are on), so the image simply has no mask. */
async function saveDoc(d) {
  const e = d.entry, savingId = d.stateId;
  if (!d.mask.some(v => v)) {
    const had = e.hasMask;
    if (had) { await backend.deleteMask(e, !!S.backup); e.hasMask = false; e.maskName = null; e.backedUp = false; }
    d.savedId = savingId; updateRow(e); if (had) applyFilter(); updateUi();
    return had ? -2 : -1;
  }
  const blob = await encodeGrayPng(d.mask, d.w, d.h);
  await backend.writeMask(e, blob, !!S.backup);
  e.hasMask = true; d.savedId = savingId;
  let sum = 0; for (let i = 0; i < d.mask.length; i++) sum += d.mask[i];
  updateRow(e); updateUi();
  return sum / d.mask.length / 255;
}
/* Remove the image's mask file from the folder, leaving the image with no mask. The mask on screen is cleared as one
   undo step, so Undo followed by Save brings the file back. */
async function deleteMask() {
  if (!doc || !doc.entry.hasMask) return;
  endStroke(); cancelLasso();
  const d = doc, e = d.entry;
  const keep = !!S.backup;
  const yes = await ask(ltf('Delete {name} from the folder? The image will have no mask.', { name: e.maskName }) + ' ' +
    (keep ? ltf('A copy is kept {where} unless one is there already.', { where: bakWords(e.maskName) }) : lt('This cannot be undone once you leave this image.')),
    [['yes', lt('Delete the file'), true], ['no', lt('Cancel')]]);
  if (yes !== 'yes' || doc !== d) return;
  try {
    await backend.deleteMask(e, keep);
    e.hasMask = false; e.maskName = null; e.backedUp = false;
    const before = d.mask.slice(); d.mask.fill(0); commit(d, before);
    d.savedId = d.stateId; d.sel = null; d.samQ = null;
    updateRow(e); applyFilter(); updateUi(); requestDraw();
    toast(lt('Mask file deleted. Undo and Save would put it back.'));
  } catch (err) { console.error(err); toast(ltf('Could not delete the mask file: {error}', { error: err.message }), true); }
}
async function saveCurrent() {
  if (!doc) return;
  endStroke();
  const e = doc.entry, td = textDirty(e.rel), md = isDirty(doc);
  await withBusy(lt('Saving…'), async () => {
    if (td || ws === 'tags') {
      const names = td ? await saveTexts(e) : [];
      if (!md) { toast(names.length === 2 ? ltf('Saved {a} and {b}', { a: names[0], b: names[1] }) : names.length ? ltf('Saved {name}', { name: names.join(' and ') }) : lt('Nothing to save.')); updateUi(); return; }
    }
    const cover = await saveDoc(doc);
    if (cover < 0) toast(cover === -2 ? (S.backup ? ltf('The mask is empty, so its file was removed (a copy is kept {where}).', { where: bakWords(e.maskName) }) : lt('The mask is empty, so its file was removed.')) + ' ' + lt('Undo and Save would put it back.') : lt('The mask is empty, so no mask file was written.'));
    else toast(cover < 0.01 ? lt('Saved, but this mask is almost all black: Fizgig will ignore it and train the picture unmasked.') : ltf('Saved {name}', { name: doc.entry.maskName }), cover < 0.01);
  });
}
async function saveAll() {
  endStroke();
  await withBusy(lt('Saving all…'), async () => {
    let n = 0, gone = 0, none = 0;
    for (const d of docs.values()) if (isDirty(d)) { const c = await saveDoc(d); if (c === -2) gone++; else if (c === -1) none++; else n++; }
    let nt = 0;
    for (const e of state.entries) if (textDirty(e.rel)) nt += (await saveTexts(e)).length;
    const parts = [];
    if (nt) parts.push(ltn(nt, 'Saved {n} text file.', 'Saved {n} text files.'));
    if (n) parts.push(ltn(n, 'Saved {n} mask.', 'Saved {n} masks.'));
    if (gone) parts.push(ltn(gone, '{n} empty mask had its file removed.', '{n} empty masks had their files removed.'));
    if (none) parts.push(ltn(none, '{n} empty mask was not written.', '{n} empty masks were not written.'));
    toast(parts.join(' ') || lt('Nothing to save.')); updateUi();
  });
}

/* Backups made before there was a folder for them lie beside their files as name.bak. Move them into the folder,
   each under its file's own name; one whose place there is taken stays where it is. */
function bakShow() { const row = document.querySelector('[data-k="bakDir"]'); if (!row) return; const on = S.bakWhere === 'folder'; row.closest('label').style.display = on ? '' : 'none'; $('bBakGather').style.display = on ? '' : 'none'; if (on && bakSub() !== String(S.bakDir).trim()) row.title = ltf('“{name}” is used instead: that name cannot be used for backups.', { name: bakSub() }); else row.title = TIPS.bakDir; }
async function bakGather() {
  const sub = bakSub(); if (!sub || !backend) { toast(backend ? lt('Backups are kept beside their files, so there is nowhere to move them.') : lt('Open a folder first.'), true); return; }
  const dirs = new Map(); for (const e of state.entries) if (!dirs.has(dirOf(e))) dirs.set(dirOf(e), e);
  let moved = 0, left = 0;
  await withBusy(lt('Moving backups…'), async () => {
    for (const e of dirs.values()) {
      const there = new Set((await cropFs.names(e, sub)).map(n => n.toLowerCase()));
      for (const name of await cropFs.names(e, '')) {
        if (!/\.bak$/i.test(name)) continue;
        const to = name.slice(0, -4), ext = splitExt(to)[1];
        if (!(IMG_EXT.includes(ext) || MASK_EXT.includes(ext) || textExts().includes(ext))) continue;       // only backups Datasetup could have made
        if (there.has(to.toLowerCase())) { left++; continue; }
        await cropFs.move(e, ['', name], [sub, to]); there.add(to.toLowerCase()); moved++;
      }
    }
  });
  toast(moved || left ? ltn(moved, '{n} backup moved into “{folder}”.', '{n} backups moved into “{folder}”.', { folder: sub }) + (left ? ' ' + ltn(left, '{n} stayed: the folder already has a copy of that file.', '{n} stayed: the folder already has a copy of those files.') : '') : lt('This folder has no .bak files.'));
}
