// SPDX-License-Identifier: MIT
/* ============================================================ crop */
/* A crop makes a new image, "name-crop.png", with its mask, tags and caption cropped or copied to match, and moves
   the image it came from, and that image's files, unchanged into a sub-folder (S.cropSub). Nothing is deleted, so
   "Restore original" can move them back at any time. With several images selected, one rectangle crops them all:
   it is kept as fractions of the image, so an image of another size is cropped at the same relative place. */
let crop = null;                   // { x, y, w, h } in pixels of the image on screen, while the crop bar is open
const CROP_ASPECTS = [['free', ltx('Free')], ['orig', ltx('As the image')], ['1:1', '1 : 1'], ['4:5', '4 : 5'], ['5:4', '5 : 4'], ['3:4', '3 : 4'], ['4:3', '4 : 3'], ['2:3', '2 : 3'], ['3:2', '3 : 2'], ['9:16', '9 : 16'], ['16:9', '16 : 9'], ['custom', ltx('Other…')]];
function cropSub() { const n = String(S.cropSub || '').trim(); return /^[^\\/:*?"<>|.][^\\/:*?"<>|]{0,39}$/.test(n) ? n : 'originals'; }
function cropRatio() {
  const v = $('cropAspect').value;
  if (v === 'free') return 0; if (v === 'orig') return doc ? doc.iw / doc.ih : 0;
  if (v === 'custom') { const a = parseFloat($('cropRW').value), b = parseFloat($('cropRH').value); return a > 0 && b > 0 ? a / b : 0; }
  const [a, b] = v.split(':').map(Number); return a / b;
}
function cropTargets() { return manyPicked() ? pickedEntries() : curEntry() ? [curEntry()] : []; }
function cropOpen() {
  if (!doc || crop) return;
  endStroke(); cancelLasso(); closePops();
  crop = { x: 0, y: 0, w: doc.iw, h: doc.ih };
  $('cropBar').hidden = false; document.body.classList.add('cropping'); $('bCrop').classList.add('on');
  cropFit(null); cropShow(); requestDraw();
}
function cropClose() { if (!crop) return; crop = null; cropHold = null; $('cropBar').hidden = true; setInset(); document.body.classList.remove('cropping'); $('bCrop').classList.remove('on'); updateCursor(); requestDraw(); }
/* Keep the rectangle whole pixels, inside the image, and of the chosen shape. `keep` says which side stays put. */
function cropFit(keep) {
  if (!crop || !doc) return;
  const W = doc.iw, H = doc.ih, r = cropRatio();
  let { x, y, w, h } = crop;
  w = clamp(Math.round(w), 1, W); h = clamp(Math.round(h), 1, H);
  if (r) {
    if (keep === 'h') w = Math.round(h * r); else h = Math.round(w / r);
    if (w > W) { w = W; h = Math.round(w / r); } if (h > H) { h = H; w = Math.round(h * r); }
    w = clamp(w, 1, W); h = clamp(h, 1, H);
  }
  x = clamp(Math.round(x), 0, W - w); y = clamp(Math.round(y), 0, H - h);
  crop = { x, y, w, h };
}
function cropShow() {
  if (!crop) return;
  for (const k of ['x', 'y', 'w', 'h']) { const el = $('crop' + k.toUpperCase()); if (document.activeElement !== el) el.value = crop[k]; }
  const n = cropTargets().length, e = curEntry();
  $('cropInfo').textContent = `${crop.w} × ${crop.h}` + (n > 1 ? ' · ' + ltn(n, '{n} image', '{n} images') : '');
  $('cropCustom').hidden = $('cropAspect').value !== 'custom';
  const back = restoreTargets().length; $('bCropRestore').hidden = !back; $('bCropRestore').textContent = back > 1 ? ltf('Restore {n} originals', { n: back }) : lt('Restore original');
  $('cropBar').style.top = manyPicked() ? '40px' : '0';
  setInset();
}
/* The rectangle on the canvas: the rest of the image dimmed, a frame, and eight handles. */
function drawCrop() {
  if (!crop || !doc) return;
  const k = doc.w / doc.iw * view.scale, x = view.ox + crop.x * k, y = view.oy + crop.y * k, w = crop.w * k, h = crop.h * k;
  ctx.save();
  ctx.fillStyle = '#000a'; ctx.beginPath(); ctx.rect(view.ox, view.oy, doc.w * view.scale, doc.h * view.scale); ctx.rect(x, y, w, h); ctx.fill('evenodd');
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 1; ctx.beginPath();
  for (const t of [1 / 3, 2 / 3]) { ctx.moveTo(x + w * t, y); ctx.lineTo(x + w * t, y + h); ctx.moveTo(x, y + h * t); ctx.lineTo(x + w, y + h * t); } ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; for (const [hx, hy] of cropHandles(x, y, w, h)) { ctx.fillRect(hx - 4, hy - 4, 8, 8); ctx.strokeRect(hx - 4, hy - 4, 8, 8); }
  ctx.restore();
}
function cropHandles(x, y, w, h) { return [[x, y], [x + w / 2, y], [x + w, y], [x + w, y + h / 2], [x + w, y + h], [x + w / 2, y + h], [x, y + h], [x, y + h / 2]]; }
let cropHold = null;
function cropPoint(e) { const r = canvas.getBoundingClientRect(), k = doc.w / doc.iw * view.scale; return { sx: e.clientX - r.left, sy: e.clientY - r.top, x: (e.clientX - r.left - view.ox) / k, y: (e.clientY - r.top - view.oy) / k }; }
function cropHit(p) {
  const k = doc.w / doc.iw * view.scale, x = view.ox + crop.x * k, y = view.oy + crop.y * k, w = crop.w * k, h = crop.h * k;
  const hs = cropHandles(x, y, w, h), i = hs.findIndex(([hx, hy]) => Math.abs(p.sx - hx) <= 8 && Math.abs(p.sy - hy) <= 8);
  if (i >= 0) return 'h' + i;
  return p.sx >= x && p.sx <= x + w && p.sy >= y && p.sy <= y + h ? 'move' : 'new';
}
const CROP_CURSOR = ['nwse-resize', 'ns-resize', 'nesw-resize', 'ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize', 'ew-resize'];
function cropDown(e) {
  if (!crop || !doc || e.button === 1 || spaceDown) return;      // the middle button and Space still pan
  e.stopImmediatePropagation(); e.preventDefault();
  if (e.button !== 0) return;
  const p = cropPoint(e), what = cropHit(p);
  cropHold = { what, p, from: Object.assign({}, crop) };
  if (what === 'new') { crop = { x: clamp(p.x, 0, doc.iw), y: clamp(p.y, 0, doc.ih), w: 1, h: 1 }; cropHold.from = Object.assign({}, crop); cropHold.what = 'h4'; }
  canvas.setPointerCapture(e.pointerId);
}
function cropMove(e) {
  if (!crop || !doc) return;
  if (!cropHold) { if (!panning) { const what = cropHit(cropPoint(e)); canvas.style.cursor = what === 'move' ? 'move' : what === 'new' ? 'crosshair' : CROP_CURSOR[+what.slice(1)]; e.stopImmediatePropagation(); } return; }
  e.stopImmediatePropagation();
  const p = cropPoint(e), f = cropHold.from, dx = p.x - cropHold.p.x, dy = p.y - cropHold.p.y;
  if (cropHold.what === 'move') { crop = { x: f.x + dx, y: f.y + dy, w: f.w, h: f.h }; cropFit(null); }
  else {
    const i = +cropHold.what.slice(1), left = [0, 6, 7].includes(i), right = [2, 3, 4].includes(i), top = [0, 1, 2].includes(i), bottom = [4, 5, 6].includes(i);
    let x0 = f.x, y0 = f.y, x1 = f.x + f.w, y1 = f.y + f.h;
    if (left) x0 = clamp(f.x + dx, 0, x1 - 1); if (right) x1 = clamp(f.x + f.w + dx, x0 + 1, doc.iw);
    if (top) y0 = clamp(f.y + dy, 0, y1 - 1); if (bottom) y1 = clamp(f.y + f.h + dy, y0 + 1, doc.ih);
    let w = x1 - x0, h = y1 - y0; const r = cropRatio();
    if (r) { if (left || right) h = w / r; else w = h * r;
      if (h > (top ? y1 : doc.ih - y0)) { h = top ? y1 : doc.ih - y0; w = h * r; } if (w > (left ? x1 : doc.iw - x0)) { w = left ? x1 : doc.iw - x0; h = w / r; }
      if (left) x0 = x1 - w; if (top) y0 = y1 - h; }
    crop = { x: Math.round(x0), y: Math.round(y0), w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) };
  }
  cropShow(); requestDraw();
}
function cropUp(e) { if (!cropHold) return; e.stopImmediatePropagation(); cropHold = null; try { canvas.releasePointerCapture(e.pointerId); } catch (err) {} cropFit(null); cropShow(); requestDraw(); }

/* A PNG cropped by cutting its own rows, with no canvas: exact in every browser, and the colour profile is kept.
   Returns null for a PNG this cannot read that way (interlaced, or fewer than 8 bits a sample). */
async function cropPng(buf, x, y, w, h) {
  const b = new Uint8Array(buf), sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (b.length < 33 || typeof DecompressionStream === 'undefined' || typeof CompressionStream === 'undefined') return null;
  for (let i = 0; i < 8; i++) if (b[i] !== sig[i]) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), keep = [], idat = [];
  let p = 8, W = 0, H = 0, depth = 0, ct = 0, il = 0, total = 0, ihdr = null;
  while (p + 12 <= b.length) {
    const len = dv.getUint32(p), type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]), d = b.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { ihdr = d.slice(); W = dv.getUint32(p + 8); H = dv.getUint32(p + 12); depth = b[p + 16]; ct = b[p + 17]; il = b[p + 20]; }
    else if (type === 'IDAT') { idat.push(d); total += d.length; } else if (type === 'IEND') break;
    else if (['PLTE', 'tRNS', 'iCCP', 'sRGB', 'gAMA', 'cHRM', 'cICP', 'pHYs', 'sBIT'].includes(type)) keep.push([type, d.slice()]);
    p += 12 + len;
  }
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct];
  if (!ihdr || il !== 0 || !ch || depth < 8 || x < 0 || y < 0 || x + w > W || y + h > H) return null;
  const all = new Uint8Array(total); let o = 0; for (const d of idat) { all.set(d, o); o += d.length; }
  const raw = await inflate(all), bpp = ch * depth / 8, rowBytes = W * bpp;
  if (raw.length < (rowBytes + 1) * H) return null;
  const out = new Uint8Array(w * bpp * h); let prev = new Uint8Array(rowBytes);
  for (let yy = 0; yy < y + h; yy++) {                       // every row down to the last one wanted has to be un-filtered
    const f = raw[yy * (rowBytes + 1)], cur = raw.subarray(yy * (rowBytes + 1) + 1, (yy + 1) * (rowBytes + 1));
    if (f === 1) { for (let i = bpp; i < rowBytes; i++) cur[i] = (cur[i] + cur[i - bpp]) & 255; }
    else if (f === 2) { for (let i = 0; i < rowBytes; i++) cur[i] = (cur[i] + prev[i]) & 255; }
    else if (f === 3) { for (let i = 0; i < rowBytes; i++) cur[i] = (cur[i] + (((i >= bpp ? cur[i - bpp] : 0) + prev[i]) >> 1)) & 255; }
    else if (f === 4) { for (let i = 0; i < rowBytes; i++) { const a = i >= bpp ? cur[i - bpp] : 0, bb = prev[i], c = i >= bpp ? prev[i - bpp] : 0, pp = a + bb - c, pa = Math.abs(pp - a), pb = Math.abs(pp - bb), pc = Math.abs(pp - c); cur[i] = (cur[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? bb : c)) & 255; } }
    if (yy >= y) out.set(cur.subarray(x * bpp, (x + w) * bpp), (yy - y) * w * bpp);
    prev = cur;
  }
  const comp = await pngPack(out, w * bpp, bpp, h);
  new DataView(ihdr.buffer).setUint32(0, w); new DataView(ihdr.buffer).setUint32(4, h);
  return new Blob([new Uint8Array(sig), pngChunk('IHDR', ihdr), ...keep.map(([t, d]) => pngChunk(t, d)), pngChunk('IDAT', comp), pngChunk('IEND', new Uint8Array(0))], { type: 'image/png' });
}
/* The cropped image as a PNG. A PNG is cut exactly; anything else has to be redrawn by the browser, which is only
   trusted where the browser hands back the pixels it was given (see canvasExact). */
async function cropImage(e, blob, r, noisy) {
  if (/\.png$/i.test(e.name)) { const out = await cropPng(await blob.arrayBuffer(), r.x, r.y, r.w, r.h).catch(() => null); if (out) return out; }
  if (!canvasExact() && !noisy) throw new Error(ltf('{name} is not a PNG, and this browser adds privacy noise to pictures a page redraws, so it cannot be cropped here without being altered.', { name: e.name }));
  const bmp = await bitmap(blob, { colorSpaceConversion: 'default' }), c = new OffscreenCanvas(r.w, r.h), g = c.getContext('2d');
  g.drawImage(bmp, -r.x, -r.y); bmp.close();
  if (typeof CompressionStream === 'undefined') return c.convertToBlob({ type: 'image/png' });
  const px = g.getImageData(0, 0, r.w, r.h).data, n = r.w * r.h; let clear = false;        // written by our own packer, so that the level in Settings applies
  for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) { clear = true; break; }
  const bpp = clear ? 4 : 3, rows = clear ? new Uint8Array(px.buffer, px.byteOffset, px.length) : new Uint8Array(n * 3);
  if (!clear) for (let i = 0, o = 0; i < px.length; i += 4) { rows[o++] = px[i]; rows[o++] = px[i + 1]; rows[o++] = px[i + 2]; }
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer); dv.setUint32(0, r.w); dv.setUint32(4, r.h); ihdr[8] = 8; ihdr[9] = clear ? 6 : 2;
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', ihdr), pngChunk('sRGB', new Uint8Array([0])), pngChunk('IDAT', await pngPack(rows, r.w * bpp, bpp, r.h)), pngChunk('IEND', new Uint8Array(0))], { type: 'image/png' });
}
function dirOf(e) { return e.rel.slice(0, e.rel.length - e.name.length); }
/* How the server is told of a file that goes with the image `e`: `sub` is a folder inside the image's own ('' for
   that folder itself), or begins with "@ending" for the folder of masks beside the open folder, inside which the
   image's own folder is repeated: "@_masks/originals" for set/sub/dog.jpg is set_masks/sub/originals. */
function relOf(e, sub, name) {
  if (sub && sub[0] === '@') { const parts = sub.split('/'), rest = parts.slice(1).join('/'); return parts[0] + '/' + dirOf(e) + (rest ? rest + '/' : '') + name; }
  return dirOf(e) + (sub ? sub + '/' : '') + name;
}
/* The places in the folder a crop touches, the same for both ways of reaching it: names inside the image's folder. */
const cropFs = {
  async names(e, sub) {
    if (backend.kind === 'http') return (await (await api('/api/ls?dir=' + encodeURIComponent(relOf(e, sub || '', '')))).json()).names;
    let d = e.dir; if (sub) { try { d = await subHandle(e, sub, false); } catch (err) { return []; } }
    const out = []; for await (const [name, h] of d.entries()) if (h.kind === 'file') out.push(name); return out;
  },
  /* `sub`: the folder inside the image's own to write into, '' for that folder itself. */
  async write(e, name, blob, sub) {
    if (backend.kind === 'http') { await api('/api/new?rel=' + encodeURIComponent(relOf(e, sub, name)), { method: 'POST', body: blob }); return; }
    const d = await subHandle(e, sub, true);
    let there = true; try { await d.getFileHandle(name); } catch (err) { there = false; }
    if (there) throw new Error(ltf('{name} is already there.', { name }));
    const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(blob); await w.close();
  },
  /* from / to: [sub-folder or '', name] */
  async move(e, from, to) {
    if (backend.kind === 'http') { const path = ([s, n]) => relOf(e, s, n); await api('/api/move?from=' + encodeURIComponent(path(from)) + '&to=' + encodeURIComponent(path(to)), { method: 'POST' }); return; }
    const dir = ([s], make) => subHandle(e, s, make), a = await dir(from, false), b = await dir(to, true);
    let there = true; try { await b.getFileHandle(to[1]); } catch (err) { there = false; }
    if (there) throw new Error(ltf('{name} is already there.', { name: to[1] }));
    const src = await a.getFileHandle(from[1]), w = await (await b.getFileHandle(to[1], { create: true })).createWritable();
    await w.write(await src.getFile()); await w.close(); await a.removeEntry(from[1]);
  },
  /* Take back a file write() made, when the work it was part of could not be finished. */
  async discard(e, name, sub) {
    if (backend.kind === 'http') { await api('/api/discard?rel=' + encodeURIComponent(relOf(e, sub, name)), { method: 'POST' }); return; }
    await (await subHandle(e, sub, false)).removeEntry(name);
  },
};
function freeName(name, taken) {
  if (!taken.has(name.toLowerCase())) return name;
  const [stem, ext] = splitExt(name); for (let i = 2; ; i++) { const n = `${stem} (${i})${ext}`; if (!taken.has(n.toLowerCase())) return n; }
}
/* An image's files lie in one or two "lanes": the image's own folder ('') and, when masks are kept in a folder, that
   folder. Whatever moves an image somewhere (the originals, the duplicates) moves each lane's files to the same lane
   there: masks/cat.png goes to originals/masks/cat.png. That keeps a mask apart from the image it shares a name with. */
function fileLanes() { return maskLane() ? ['', maskLane()] : ['']; }
function laneIn(place, lane) { return lane && lane[0] === '@' ? [lane, place].filter(Boolean).join('/') : [place, lane].filter(Boolean).join('/'); }
/* The files that belong to an image stem in a list of names of one lane: the image, its text files and (beside the
   image) its mask; or, in the lane of masks, its mask. */
function filesOf(stem, names, lane) {
  const mine = lane ? MASK_EXT.map(x => stem + x) : [...IMG_EXT.map(x => stem + x), ...(maskLane() ? [] : MASK_EXT.map(x => stem + maskSuffix() + x)), ...textExts().map(x => stem + x)];
  const want = new Set(mine.map(n => n.toLowerCase()));
  return names.filter(n => want.has(n.toLowerCase()) || (/\.bak$/i.test(n) && want.has(n.slice(0, -4).toLowerCase())));       // a .bak goes with its file
}
/* Cropping is all or nothing. First every image is checked and anything in the way is listed, before a file is
   touched. Then every crop, mask and text is made in memory. Only then are files moved and written, and if one of
   those steps fails, the steps already taken are taken back in reverse. */
async function cropApply() {
  if (!crop || !doc) return;
  const ref = { iw: doc.iw, ih: doc.ih }, frac = { x: crop.x / ref.iw, y: crop.y / ref.ih, w: crop.w / ref.iw, h: crop.h / ref.ih }, cur = curEntry(), sub = cropSub();
  if (crop.w === ref.iw && crop.h === ref.ih) { toast(lt('The rectangle is the whole image: there is nothing to crop.')); return; }
  if (anyDirty()) { const a = await ask(lt('There are unsaved changes. They have to be saved before cropping.'), [['save', lt('Save all and continue'), true], ['cancel', lt('Cancel')]]); if (a !== 'save') return; await saveAll(); if (anyDirty()) return; }
  await withBusy(lt('Checking the images…'), async () => {
    // ---- 1. check
    let jobs = []; const bad = [], dirNames = new Map(), claimed = new Map();
    const namesIn = async (e) => { const k = dirOf(e); if (!dirNames.has(k)) dirNames.set(k, await cropFs.names(e, '')); return dirNames.get(k); };
    for (const e of cropTargets()) {
      const j = { e, newStem: /-crop$/i.test(e.stem) ? e.stem : e.stem + '-crop', also: [] };
      try { j.blob = await backend.readImage(e); const bmp = await bitmap(j.blob); j.iw = bmp.width; j.ih = bmp.height; bmp.close(); }
      catch (err) { bad.push({ j, why: lt('it could not be read as a picture'), force: false }); continue; }
      const same = j.iw === ref.iw && j.ih === ref.ih, r = same ? { x: crop.x, y: crop.y, w: crop.w, h: crop.h } : { x: Math.round(frac.x * j.iw), y: Math.round(frac.y * j.ih), w: Math.max(1, Math.round(frac.w * j.iw)), h: Math.max(1, Math.round(frac.h * j.ih)) };
      r.x = clamp(r.x, 0, j.iw - 1); r.y = clamp(r.y, 0, j.ih - 1); r.w = Math.min(r.w, j.iw - r.x); r.h = Math.min(r.h, j.ih - r.y); j.r = r;
      const key = (dirOf(e) + j.newStem).toLowerCase(), here = await namesIn(e);
      if (claimed.has(key)) { bad.push({ j, why: ltf('its crop would have the same name as that of {name}', { name: claimed.get(key) }), force: false }); continue; }
      claimed.set(key, e.name);
      if (r.w === j.iw && r.h === j.ih) { bad.push({ j, why: lt('the rectangle covers all of it, so there is nothing to crop'), force: false }); continue; }
      const inWay = [];
      if (j.newStem !== e.stem) for (const lane of fileLanes()) for (const n of filesOf(j.newStem, lane ? await cropFs.names(e, lane) : here, lane)) inWay.push([lane, n]);
      if (inWay.length) { j.also = inWay; bad.push({ j, why: ltf('{name} is already there from an earlier crop', { name: j.newStem + '.png' }), force: true, how: lt('the earlier crop is moved into the originals folder as well') }); continue; }
      if (!/\.png$/i.test(e.name) && !canvasExact()) { j.noisy = true; bad.push({ j, why: lt('it is not a PNG, and this browser adds privacy noise to pictures it redraws'), force: true, how: lt('it is cropped with that slight noise in its pixels') }); continue; }
      jobs.push(j);
    }
    $('busy').style.display = 'none';
    if (bad.length) {
      const list = bad.slice(0, 8).map(b => ltf('{name}: {why}.', { name: b.j.e.name, why: b.why })).join('\n') + (bad.length > 8 ? '\n' + ltf('… and {n} more', { n: bad.length - 8 }) : ''), canForce = bad.every(b => b.force), hows = [...new Set(bad.filter(b => b.force).map(b => b.how))];
      const buttons = []; if (jobs.length) buttons.push(['rest', ltf('Crop the other {n}', { n: jobs.length }), true]);
      if (canForce) buttons.push(['force', bad.length + jobs.length === 1 ? lt('Crop it anyway') : ltf('Crop all {n} anyway', { n: bad.length + jobs.length }), !jobs.length]);
      buttons.push(['cancel', lt('Cancel')]);
      const a = await ask(ltn(bad.length, 'One image cannot be cropped as things are. Nothing has been changed.', '{n} images cannot be cropped as things are. Nothing has been changed.') + '\n\n' + list + (canForce ? '\n\n' + ltf('“Anyway” means: {hows}.', { hows: hows.join(lt('; ')) }) : '') + '\n\n' + lt('Cancel to change the rectangle or the selection.'), buttons);
      if (a === 'force') jobs = jobs.concat(bad.map(b => b.j)); else if (a !== 'rest') return;
    }
    if (!jobs.length) return;
    const lines = jobs.slice(0, 12).map(j => `${j.e.name}: ${j.iw} × ${j.ih} → ${j.r.w} × ${j.r.h}`).join('\n') + (jobs.length > 12 ? '\n' + ltf('… and {n} more', { n: jobs.length - 12 }) : '');
    const a = await ask(ltn(jobs.length, 'Crop this image?', 'Crop these {n} images?') + '\n\n' + lines + '\n\n' + ltf('Each becomes “name-crop.png”, with its mask, tags and caption. The image it came from and its files are moved, unchanged, into the folder “{sub}”, from where “Restore original” brings them back.', { sub }), [['yes', lt('Crop'), true], ['no', lt('Cancel')]]);
    if (a !== 'yes') return;
    // ---- 2. make everything, touching nothing
    $('busy').style.display = 'block';
    let n = 0;
    for (const j of jobs) {
      $('busy').textContent = ltf('Cropping {i} of {n}…', { i: ++n, n: jobs.length }); await nextFrame();
      const e = j.e; j.out = [[j.newStem + '.png', await cropImage(e, j.blob, j.r, j.noisy)]]; j.blob = null;
      if (e.hasMask) { const m = await readMaskFile(await backend.readMask(e), j.iw, j.ih), cut = new Uint8Array(j.r.w * j.r.h); for (let y = 0; y < j.r.h; y++) cut.set(m.subarray((j.r.y + y) * j.iw + j.r.x, (j.r.y + y) * j.iw + j.r.x + j.r.w), y * j.r.w); j.out.push([maskNameFor(j.newStem), await encodeGrayPng(cut, j.r.w, j.r.h), maskLane()]); }
      for (const kind in TEXT_KINDS) { const t = await backend.readText(e, extOf(kind)); if (t.exists) j.out.push([j.newStem + extOf(kind), new Blob([t.text])]); }
    }
    // ---- 3. move and write, keeping note of each step so that it can be taken back
    $('busy').textContent = lt('Writing…');
    const done = []; let shown = null;
    try {
      for (const j of jobs) {
        const e = j.e;
        for (const lane of fileLanes()) {
          const here = await cropFs.names(e, lane), there = laneIn(sub, lane), taken = new Set((await cropFs.names(e, there)).map(x => x.toLowerCase()));
          for (const name of [...new Set(filesOf(e.stem, here, lane).concat(j.also.filter(x => x[0] === lane && here.includes(x[1])).map(x => x[1])))]) { const to = freeName(name, taken); taken.add(to.toLowerCase()); await cropFs.move(e, [lane, name], [there, to]); done.push(['move', e, [lane, name], [there, to]]); }
        }
        for (const [name, blob, lane] of j.out) { await cropFs.write(e, name, blob, lane || ''); done.push(['write', e, name, lane || '']); }
        if (e === cur) shown = dirOf(e) + j.newStem + '.png';
      }
    } catch (err) {
      let undone = true;
      for (const step of done.reverse()) { try { if (step[0] === 'write') await cropFs.discard(step[1], step[2], step[3]); else await cropFs.move(step[1], step[3], step[2]); } catch (e2) { undone = false; console.error(e2); } }
      cropClose(); await loadListing(backend);
      await ask(ltf('The crop could not be finished: {why}', { why: err.message || err }) + '\n\n' + (undone ? lt('Every step already taken has been taken back: the folder is as it was, and no image was cropped.') : ltf('Some steps could not be taken back. Look in “{sub}” for the files that were moved there.', { sub })), [['ok', lt('OK'), true]]);
      return;
    }
    for (const j of jobs) rekeyHere(j.e.rel, dirOf(j.e) + j.newStem + '.png');       // what was chosen for an image alone goes with it
    cropClose();
    await loadListing(backend);
    const i = state.entries.findIndex(e => e.rel === shown); if (i > 0) await gotoIndex(i);
    toast(ltn(jobs.length, 'Cropped {n} image. The original is in “{sub}”.', 'Cropped {n} images. The originals are in “{sub}”.', { sub }));
  });
}
/* Put back the images that crops came from: the crop in view, or every crop among the selected images. An
   original's own mask returns with it; the tags and caption stay as they are now, since they may have been worked
   on since. The crops go to the originals folder: nothing is deleted. Like cropping, it is all or nothing: every
   move is worked out first, and if one fails, those already made are taken back in reverse. */
function restoreTargets() { return cropTargets().filter(e => /-crop$/i.test(e.stem)); }
async function cropRestore() {
  const list = restoreTargets(); if (!list.length) return;
  const sub = cropSub(), cur = curEntry(), texts = textExts(), low = (n) => n.toLowerCase();
  const names = new Map();                                   // folder and lane -> the names there and in the originals, kept up as moves are planned
  const namesOf = async (e, lane) => { const k = dirOf(e) + '|' + lane; if (!names.has(k)) names.set(k, { here: await cropFs.names(e, lane), inSub: await cropFs.names(e, laneIn(sub, lane)) }); return names.get(k); };
  const plan = [], missing = [], keys = []; let shown = null;
  for (const e of list) {
    const base = e.stem.replace(/-crop$/i, ''), d0 = await namesOf(e, '');
    const orig = filesOf(base, d0.inSub, '').find(n => IMG_EXT.includes(splitExt(n)[1]) && low(splitExt(n)[0]) === low(base));
    if (!orig) { missing.push(e.name); continue; }
    for (const lane of fileLanes()) {
      const d = await namesOf(e, lane), there = laneIn(sub, lane), back = filesOf(base, d.inSub, lane), taken = new Set(d.inSub.map(low));
      const move = (from, to, out) => { plan.push([e, from, to]); (out ? d.here : d.inSub).splice((out ? d.here : d.inSub).indexOf(from[1]), 1); (to[0] === lane ? d.here : d.inSub).push(to[1]); };
      for (const name of filesOf(e.stem, d.here.slice(), lane)) {    // the crop: its text files take the original's name, the rest is put away
        const ext = splitExt(name)[1], keep = !lane && texts.includes(ext) && !d.here.some(n => low(n) === low(base + ext));
        if (keep) move([lane, name], [lane, base + ext], true); else { const to = freeName(name, taken); taken.add(low(to)); move([lane, name], [there, to], true); }
      }
      for (const name of back) if (!/\.bak$/i.test(name) && !d.here.some(n => low(n) === low(name))) move([there, name], [lane, name], false);   // the original image and mask, and a text file only where the crop had none
    }
    keys.push([e.rel, dirOf(e) + orig]); if (e === cur) shown = dirOf(e) + orig;
  }
  if (missing.length && !plan.length) { toast(missing.length === 1 ? ltf('The original of {name} is not in “{sub}”.', { name: missing[0], sub }) : ltf('None of the originals is in “{sub}”.', { sub }), true); return; }
  if (anyDirty()) { const a = await ask(lt('There are unsaved changes. They have to be saved first.'), [['save', lt('Save all and continue'), true], ['cancel', lt('Cancel')]]); if (a !== 'save') return; await saveAll(); if (anyDirty()) return; }
  const n = keys.length, left = missing.length > 6 ? ltf('{names} and {n} more', { names: missing.slice(0, 6).join(', '), n: missing.length - 6 }) : missing.slice(0, 6).join(', ');
  const lack = missing.length ? '\n\n' + ltn(missing.length, 'Left as it is, because the original is not in “{sub}”: {names}.', 'Left as they are, because the original is not in “{sub}”: {names}.', { sub, names: left }) : '';
  const q = n === 1 ? ltf('Bring back the original of {name}? The cropped image and its mask move into “{sub}”; the tags and caption stay as they are now.', { name: keys[0][0].split('/').pop(), sub }) : ltf('Bring back the originals of these {n} crops? The cropped images and their masks move into “{sub}”; the tags and captions stay as they are now.', { n, sub });
  if (await ask(q + lack, [['yes', n === 1 ? lt('Restore original') : ltf('Restore {n} originals', { n }), true], ['no', lt('Cancel')]]) !== 'yes') return;
  await withBusy(lt('Restoring…'), async () => {
    const done = [];
    try { for (const [e, from, to] of plan) { await cropFs.move(e, from, to); done.push([e, from, to]); } }
    catch (err) {
      let undone = true;
      for (const [e, from, to] of done.reverse()) { try { await cropFs.move(e, to, from); } catch (e2) { undone = false; console.error(e2); } }
      cropClose(); await loadListing(backend);
      await ask(ltf('The originals could not be brought back: {why}', { why: err.message || err }) + '\n\n' + (undone ? lt('Every step already taken has been taken back: the folder is as it was.') : ltf('Some steps could not be taken back. Look in “{sub}” for the files that were moved there.', { sub })), [['ok', lt('OK'), true]]);
      return;
    }
    for (const [was, now] of keys) rekeyHere(was, now);
    cropClose();
    await loadListing(backend);
    const i = state.entries.findIndex(x => x.rel === shown); if (i > 0) await gotoIndex(i);
    toast(n === 1 ? lt('The original is back.') : ltf('{n} originals are back.', { n }));
  });
}
function wireCrop() {
  const sel = $('cropAspect'); for (const [v, label] of CROP_ASPECTS) { const o = document.createElement('option'); o.value = v; o.textContent = lt(label); sel.append(o); }
  $('bCrop').onclick = () => crop ? cropClose() : cropOpen();
  $('bCropGo').onclick = cropApply; $('bCropCancel').onclick = cropClose; $('bCropRestore').onclick = cropRestore;
  /* A typed number is kept as typed where it can be: a new X or Y shortens the rectangle sooner than move it back. */
  for (const k of ['X', 'Y', 'W', 'H']) $('crop' + k).oninput = () => {
    if (!crop || !doc) return; const v = parseInt($('crop' + k).value, 10); if (!(v >= 0)) return;
    if (k === 'X') { crop.x = clamp(v, 0, doc.iw - 1); crop.w = Math.min(crop.w, doc.iw - crop.x); }
    if (k === 'Y') { crop.y = clamp(v, 0, doc.ih - 1); crop.h = Math.min(crop.h, doc.ih - crop.y); }
    if (k === 'W') crop.w = clamp(v, 1, doc.iw - crop.x);
    if (k === 'H') crop.h = clamp(v, 1, doc.ih - crop.y);
    cropFit(k === 'H' ? 'h' : 'w'); cropShow(); requestDraw();
  };
  for (const k of ['X', 'Y', 'W', 'H']) { $('crop' + k).onblur = cropShow; $('crop' + k).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('crop' + k).blur(); } }; }
  sel.onchange = () => { cropFit('w'); cropShow(); requestDraw(); };
  $('cropRW').oninput = $('cropRH').oninput = () => { cropFit('w'); cropShow(); requestDraw(); };
  canvas.addEventListener('pointerdown', cropDown, true); canvas.addEventListener('pointermove', cropMove, true);
  canvas.addEventListener('pointerup', cropUp, true); canvas.addEventListener('pointercancel', cropUp, true);
}

