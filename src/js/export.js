// SPDX-License-Identifier: MIT
/* ============================================================ exporting for training */
/* The arrow on the Save all button opens a short menu; "Export for training" there copies the dataset into another
   folder as a trainer wants it: every listed image with its tags and caption, and its mask in the place chosen for
   this export. The folders of originals, backups and duplicates are not part of the listing and so are left out.
   Nothing in the open folder is changed. Through the server the server copies (and can put the masks in a folder
   beside the destination); opened as a file, the page asks the browser for the destination and copies itself. */
const ex = { handle: null, busy: false };
const EX_NAME = { beside: [ltx('Mask files end in'), () => maskSuffix()], folder: [ltx('Masks go to the folder'), () => S.maskWhere === 'folder' ? maskDir() : '.masks'], outside: [ltx('Its name adds'), () => maskOut()] };
/* What each trainer needs, as its own loading code was seen to behave (see the guide, "What the trainers do with a
   folder"): where the masks go, whether those of sub-folders join the one folder at the top, whether an image
   without a mask gets a white one, and what to tell the trainer. "custom" leaves all of it to the dialog. */
const EX_FOR = {
  onetrainer: { kind: 'beside', name: () => '-masklabel', flat: false, fill: false,
    how: () => lt('Masks go beside their images as name-masklabel.png, which both read without being told. Point the trainer at the exported folder.') },
  ait: { kind: 'folder', name: () => '.masks', flat: true, fill: false,
    how: (d) => d ? ltf('Masks go into one folder, “.masks”, inside the export; ai-toolkit reads every other folder in there as images, but not one whose name begins with a dot. In the dataset’s settings give folder_path: {folder} and mask_path: {masks}. caption_ext is txt for the tags, caption for the captions.', { folder: d, masks: d + exSep(d) + '.masks' })
      : lt('Masks go into one folder, “.masks”, inside the export; ai-toolkit reads every other folder in there as images, but not one whose name begins with a dot. In the dataset’s settings give folder_path: the exported folder and mask_path: its .masks folder. caption_ext is txt for the tags, caption for the captions.') },
  kohya: { kind: 'folder', name: () => 'masks', flat: false, fill: true,
    how: (d, top) => (d ? ltf('Masks go into “masks” inside the export, and an image without a mask gets a white one, since the scripts stop when one is missing. For masked loss give image_dir = {folder} and conditioning_data_dir = {masks}.', { folder: d, masks: d + exSep(d) + 'masks' })
      : lt('Masks go into “masks” inside the export, and an image without a mask gets a white one, since the scripts stop when one is missing. For masked loss give image_dir = the exported folder and conditioning_data_dir = its masks folder.'))
      + (top && d !== top ? ' ' + ltf('Without masks, train_data_dir = {top} is enough: the scripts read the repeats from the folder’s name.', { top }) : '') + ' ' + lt('caption_extension is .txt for the tags; .caption is what the scripts expect unless told. Sub-folders are not read by the scripts: each is a subset of its own.') },
};
function exSep(d) { return d.includes('\\') ? '\\' : '/'; }
/* kohya's scripts and its GUI read how often a folder's images are shown per epoch from the folder's name:
   "10_meadow" is 10 repeats of the concept "meadow". With a number of repeats set, the copy goes into such a
   folder inside the destination. -> its name, or '' when none is asked for (or the trainer has no use for it). */
function exRepOn() { const f = $('exFor').value; return f === 'kohya' || f === 'custom'; }
function exRepDir() {
  const n = Math.floor(+S.exRep || 0), name = String(S.exRepName || '').trim();
  return exRepOn() && n > 0 ? n + '_' + (name || 'images') : '';
}
function exRepOk() { const name = String(S.exRepName || '').trim(); return !exRepDir() || /^[^\\/:*?"<>|\u0000-\u001f]{0,60}$/.test(name) && !/[ .]$/.test(name); }
function exPreset() { return EX_FOR[$('exFor').value] || null; }
/* Put the trainer's choices into the boxes below, which are shown only for "set it myself". */
function exApply() {
  const p = exPreset(), any = state.entries.some(e => e.hasMask);
  for (const id of ['exMasksRow', 'exNameRow', 'exFillRow']) $(id).style.display = p ? 'none' : '';
  for (const id of ['exRepRow', 'exRepNameRow']) $(id).style.display = exRepOn() ? '' : 'none';
  $('exRepNameRow').style.display = exRepOn() && Math.floor(+S.exRep || 0) > 0 ? '' : 'none';
  if (p) { $('exMasks').value = p.kind; exKind(true); $('exName').value = p.name(); $('exFlat').checked = p.flat; $('exFill').checked = p.fill && any; $('exFlatRow').style.display = 'none'; exKind(false); }
  else exKind(true);
  const top = exServer() ? $('exDest').value.trim().replace(/[\\/]+$/, '') : '', rep = exRepDir(), dest = top && rep ? top + exSep(top) + rep : top;
  $('exRepNote').textContent = rep ? ltf('The copy goes into the folder “{rep}” inside the destination.', { rep }) : ''; $('exRepNote').style.display = rep && !p ? '' : 'none';
  $('exHow').textContent = p ? p.how(dest, top) + (p.fill && !any ? ' ' + lt('No image here has a mask, so none are written.') : '') : lt('Choose below where the masks go.');
}
function exServer() { return !!backend && backend.kind === 'http'; }
function exMenu(open) { $('saveMenu').hidden = !open; $('bSaveMore').classList.toggle('on', !!open); }
function exOpen() {
  exMenu(false);
  if (!backend || !state.entries.length) { toast(lt('Open a folder first.'), true); return; }
  closePops(); $('popExport').hidden = false;
  const sel = $('exMasks'); sel.querySelector('option[value="outside"]').disabled = !exServer();
  sel.value = S.maskWhere === 'outside' && !exServer() ? 'beside' : S.maskWhere;
  $('exDest').readOnly = !exServer(); $('exDest').value = exServer() ? S.exDest || '' : ex.handle ? ex.handle.name : '';
  $('exDest').placeholder = exServer() ? lt('the folder to copy into') : lt('press Choose…');
  $('exFor').value = EX_FOR[S.exFor] || S.exFor === 'custom' ? S.exFor : 'onetrainer';
  exApply(); exShapeShow();
}
function exKind(fresh) {
  const k = $('exMasks').value; $('exNameLbl').textContent = lt(EX_NAME[k][0]); if (fresh !== false) $('exName').value = EX_NAME[k][1]();
  const deep = state.entries.some(e => e.rel.includes('/'));
  $('exFlatRow').style.display = !exPreset() && k !== 'beside' && deep ? '' : 'none';
  if (fresh === true) { $('exFlat').checked = deep; }
  const n = state.entries.length, c = (f) => state.entries.filter(f).length, tags = c(e => e.has && e.has.tags), caps = c(e => e.has && e.has.caption), masks = c(e => e.hasMask), bare = n - masks, fill = $('exFill').checked && bare;
  const parts = { images: ltn(n, '{n} image', '{n} images'), tags: ltn(tags, '{n} tag file', '{n} tag files'), captions: ltn(caps, '{n} caption', '{n} captions'), masks: ltn(masks, '{n} mask', '{n} masks'), white: ltn(bare, '{n} white mask', '{n} white masks') };
  $('exNote').textContent = (fill ? ltf('{images}, {tags}, {captions} and {masks} will be copied, and {white} made.', parts) : ltf('{images}, {tags}, {captions} and {masks} will be copied.', parts))
    + ' ' + (bakSub() ? ltf('The folders “{crops}”, “{dupes}” and “{backups}” are left out.', { crops: cropSub(), dupes: dupSub(), backups: bakSub() }) : ltf('The folders “{crops}”, “{dupes}” are left out.', { crops: cropSub(), dupes: dupSub() })) + ' ' + lt('Nothing in the open folder is changed.');
}
/* ---- making the exported images smaller, or of one kind ----
   The server copies files and cannot read pictures, so this is done here: the page reads each image that needs it,
   draws it at the new size, and hands the result over (to the server, or into the folder the browser gave). An
   image that needs neither is copied as before. A mask is resized with its image. */
const EX_TYPE = { png: ['image/png', '.png'], jpg: ['image/jpeg', '.jpg'], webp: ['image/webp', '.webp'] };
function exShape() { return { size: S.exSize, side: clamp(+S.exSide || 1024, 64, 16384), area: ovArea(), fmt: EX_TYPE[S.exFmt] ? S.exFmt : 'keep', q: clamp(+S.exQ || 95, 1, 100) / 100 }; }
/* The size an image of w × h is to have: never larger than it is. */
function exTarget(w, h, sh) {
  let f = 1;
  if (sh.size === 'area') f = Math.sqrt(sh.area / (w * h)); else if (sh.size === 'side') f = sh.side / Math.max(w, h);
  if (!(f < 1)) return [w, h];
  return [Math.max(1, Math.round(w * f)), Math.max(1, Math.round(h * f))];
}
function exKindOf(name) { const x = splitExt(name)[1].toLowerCase(); return x === '.jpeg' ? '.jpg' : x; }
/* What is to be done to each image: -> Map rel -> { resize, ext } for those that are not simply copied. */
function exTodo(sh) {
  const out = new Map();
  if (sh.size === 'keep' && sh.fmt === 'keep') return out;
  for (const e of state.entries) {
    const g = ov.sizes.get(e.rel), t = g && g.w > 0 ? exTarget(g.w, g.h, sh) : null, resize = !!t && (t[0] !== g.w || t[1] !== g.h);
    const ext = sh.fmt !== 'keep' ? EX_TYPE[sh.fmt][1] : exKindOf(e.name), convert = ext !== exKindOf(e.name);
    if (resize || convert) out.set(e.rel, { resize, ext: convert ? ext : splitExt(e.name)[1] });
  }
  return out;
}
/* Draw a picture at a smaller size. Halving first keeps fine detail from turning to noise when the step is large. */
function exDraw(src, w, h) {
  let cur = src, cw = src.width, ch = src.height;
  while (cw / 2 >= w && ch / 2 >= h && cw > 1 && ch > 1) {
    const nw = Math.max(w, Math.round(cw / 2)), nh = Math.max(h, Math.round(ch / 2)), c = new OffscreenCanvas(nw, nh), g = c.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, nw, nh); cur = c; cw = nw; ch = nh;
  }
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, w, h);
  return c;
}
/* One image made anew: -> { blob, ext, w, h, w0, h0 }. JPEG has no transparency, so what was see-through turns white. */
async function exRemake(e, job, sh) {
  const bmp = await bitmap(await backend.readImage(e)), w0 = bmp.width, h0 = bmp.height, [w, h] = job.resize ? exTarget(w0, h0, sh) : [w0, h0];
  try {
    const kind = Object.values(EX_TYPE).find(t => t[1] === (job.ext.toLowerCase() === '.jpeg' ? '.jpg' : job.ext.toLowerCase()));
    if (!kind) throw new Error('This kind of image cannot be written by the browser.');
    const c = exDraw(bmp, w, h);
    if (kind[0] === 'image/jpeg') { const g = c.getContext('2d'); g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }
    const blob = await c.convertToBlob({ type: kind[0], quality: sh.q });
    if (blob.type !== kind[0]) throw new Error('This browser cannot write ' + job.ext + ' files.');
    return { blob, ext: job.ext, w, h, w0, h0 };
  } finally { bmp.close(); }
}
/* Its mask at the new size (or a white one). */
async function exMaskAt(file, r) {
  if (!file) return encodeGrayPng(new Uint8Array(r.w * r.h).fill(255), r.w, r.h);
  return encodeGrayPng(await readMaskFile(file, r.w, r.h), r.w, r.h);
}
/* The sizes of all images, from the overview's own reading of them. One wait, shared by whoever asks: a reading
   may be under way already, and it must be given time to finish. */
function exSizes() {
  if (!ex.sizes) ex.sizes = (async () => { await null; try { while (!ovSizesKnown()) { await ovGather(); if (!ovSizesKnown()) await new Promise(r => setTimeout(r, 150)); } } finally { ex.sizes = null; } })();
  return ex.sizes;
}
/* Two images of one name and different kinds (a.png, a.jpg) cannot both become a.jpg. */
function exClash(todo) {
  const seen = new Map();
  for (const e of state.entries) { const j = todo.get(e.rel), k = (dirOf(e) + e.stem + (j ? j.ext : splitExt(e.name)[1])).toLowerCase(); if (seen.has(k)) return [seen.get(k), e.name]; seen.set(k, e.name); }
  return null;
}
/* The rows for size and kind, and the line under them saying what will happen. */
function exShapeShow() {
  if ($('popExport').hidden) return;
  const sh = exShape(), side = Math.round(Math.sqrt(sh.area));
  $('exSideRow').style.display = sh.size === 'side' ? '' : 'none'; $('exQRow').style.display = sh.fmt === 'jpg' || sh.fmt === 'webp' ? '' : 'none';
  const note = $('exShapeNote');
  if (sh.size === 'keep' && sh.fmt === 'keep') { note.textContent = lt('Images are copied exactly as they are.'); return; }
  if (sh.size !== 'keep' && !ovSizesKnown()) { note.textContent = lt('Reading the sizes of the images…'); exSizes().then(exShapeShow); return; }
  const todo = exTodo(sh), small = [...todo.values()].filter(j => j.resize).length, n = todo.size, all = state.entries.length;
  const lead = !n ? lt('No image needs changing; all are copied as they are.')
    : n === all ? (small === n ? ltn(all, 'The image will be written anew, smaller.', 'All {n} images will be written anew, smaller.') : small ? ltn(all, 'The image will be written anew, {small} of them smaller.', 'All {n} images will be written anew, {small} of them smaller.', { small }) : ltn(all, 'The image will be written anew.', 'All {n} images will be written anew.'))
    : small === n ? ltf('{n} of {all} images will be written anew, smaller; the rest are copied as they are.', { n, all }) : small ? ltf('{n} of {all} images will be written anew, {small} of them smaller; the rest are copied as they are.', { n, all, small }) : ltf('{n} of {all} images will be written anew; the rest are copied as they are.', { n, all });
  note.textContent = lead
    + (small ? ' ' + lt('A mask is made smaller with its image.') : '') + (n ? ' ' + lt('Written anew, a file holds the picture only, without camera data or generation settings.') : '')
    + (sh.fmt === 'jpg' ? ' ' + lt('JPEG has no transparency: see-through parts turn white.') : '') + (sh.size === 'area' ? ' ' + (S.ovUnit === 'mp' ? ltf('The training size is {mp} megapixels, set in the overview.', { mp: +S.ovMP || 1 }) : ltf('The training size is {w} × {h}, set in the overview.', { w: side, h: side })) : '');
}
function exNameOk(kind, name) { return kind === 'beside' ? maskSuffixOk(name) : kind === 'folder' ? maskDirOk(name) : subNameOk(name); }
async function exChoose() {
  if (exServer()) {
    try { const j = await samApi('/api/pick?what=export&start=' + encodeURIComponent($('exDest').value.trim()), 'POST'); if (j.path) { $('exDest').value = j.path; if (exPreset()) exApply(); } else if (j.unavailable) toast(lt('No folder window could be shown here. Type or paste the path instead.')); }
    catch (e) { toast(e.message || String(e), true); }
    return;
  }
  try { ex.handle = await window.showDirectoryPicker({ mode: 'readwrite' }); $('exDest').value = ex.handle.name; } catch (e) { if (e.name !== 'AbortError') toast(ltf('The browser did not give a folder: {error}', { error: e.message || e }), true); }
}
async function exGo() {
  if (ex.busy) return;
  const kind = $('exMasks').value, name = $('exName').value.trim(), dest = $('exDest').value.trim();
  if (!exNameOk(kind, name)) { toast(kind === 'beside' ? ltf('“{name}” cannot be used as the ending of a file name.', { name }) : ltf('“{name}” cannot be used as part of a folder’s name.', { name }), true); return; }
  if (!exRepOk()) { toast(lt('That cannot be part of a folder’s name.'), true); return; }
  if (exServer() ? !dest : !ex.handle) { toast(exServer() ? lt('Name the folder to export into.') : lt('Choose the folder to export into.'), true); return; }
  if (anyDirty()) { const a = await ask(lt('There are unsaved changes. Save them first, so that the export holds them?'), [['save', lt('Save all and go on'), true], ['cancel', lt('Cancel')]]); if (a !== 'save') return; await saveAll(); if (anyDirty()) return; }
  ex.busy = true; const opt0 = {};
  try {
    const run = exServer() ? exRunServer : exRunHere, rep = exRepDir();
    const into = rep && exServer() ? dest.replace(/[\\/]+$/, '') + exSep(dest) + rep : dest; opt0.rep = rep;
    const sh = exShape();
    if (sh.size !== 'keep') await exSizes();
    const todo = exTodo(sh), clash = exClash(todo);
    if (clash) { toast(ltf('{a} and {b} would both be written under one name in this format. Rename one, or keep the image format as it is.', { a: clash[0], b: clash[1] }), true); return; }
    const opt = { flat: kind !== 'beside' && $('exFlat').checked && state.entries.some(e => e.rel.includes('/')), fill: $('exFill').checked, todo, sh };
    Object.assign(opt, opt0); let r = await run(into, kind, name, false, opt);
    if (r.nonempty) {
      const a = await ask(ltf('The folder {folder} already contains files.\n\nExport into it anyway? Files there with the same names are replaced; everything else in it is left as it is.', { folder: exServer() ? r.dest : '“' + ex.handle.name + '”' }), [['go', lt('Export anyway'), true], ['cancel', lt('Cancel')]]);
      if (a !== 'go') return;
      r = await run(into, kind, name, true, opt);
    }
    if (exServer()) setSetting('exDest', dest);
    $('popExport').hidden = true;
    const got = { images: ltn(r.images, '{n} image', '{n} images'), texts: ltn(r.texts, '{n} text file', '{n} text files'), masks: ltn(r.masks, '{n} mask', '{n} masks'), white: ltn(r.filled, '{n} white mask', '{n} white masks'), dest: r.dest };
    toast((r.filled ? (r.dest ? ltf('Exported {images}, {texts} and {masks}, and made {white}, to {dest}.', got) : ltf('Exported {images}, {texts} and {masks}, and made {white}.', got)) : (r.dest ? ltf('Exported {images}, {texts} and {masks}, to {dest}.', got) : ltf('Exported {images}, {texts} and {masks}.', got)))
      + (r.remade ? ' ' + (r.smaller ? ltn(r.remade, '{n} image was written anew, {smaller} smaller.', '{n} images were written anew, {smaller} smaller.', { smaller: r.smaller }) : ltn(r.remade, '{n} image was written anew.', '{n} images were written anew.')) : '')
      + (r.asis ? ' ' + ltn(r.asis, '{n} could not be read by the browser and was copied as it is.', '{n} could not be read by the browser and were copied as they are.') : '')
      + (r.unfilled ? ' ' + ltn(r.unfilled, '{n} image could not be given a mask: the size of that file could not be read.', '{n} images could not be given a mask: the size of those files could not be read.') : ''), !!r.unfilled);
  } catch (e) { $('busy').style.display = 'none'; await ask(ltf('The export stopped: {error}\n\nWhat was copied before that is in the destination folder. The open folder is unchanged.', { error: e.message || e }), [['ok', lt('OK'), true]]); }
  finally { ex.busy = false; }
}
async function exRunServer(dest, kind, name, force, opt) {
  let out = null, failed = null;
  await withBusy(lt('Exporting…'), async () => {
    const tick = setInterval(async () => { try { const p = await samApi('/api/export'); if (p.busy && p.total) $('busy').textContent = ltf('Exporting: {done} of {total} files', { done: p.done, total: p.total }); } catch (e) {} }, 700);
    try {
      out = await (await api('/api/export?force=' + (force ? 1 : 0), { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dest, where: kind, name, sub: !!S.subfolders, skip: skipDirs().join('|'), texts: textExts(), flat: opt.flat, fill: opt.fill,
          remake: Object.fromEntries([...opt.todo].map(([rel, j]) => [rel, { ext: j.ext, mask: j.resize }])) }) })).json();
    } catch (e) { failed = e; } finally { clearInterval(tick); }
    if (failed || out.nonempty || !opt.todo.size) return;
    out.remade = out.smaller = out.asis = 0; let n = 0;                  // now the images this page makes itself
    const hand = (rel, what, body) => api('/api/export/put?rel=' + encodeURIComponent(rel) + '&what=' + what, { method: 'POST', body });
    try {
      for (const e of state.entries) {
        const job = opt.todo.get(e.rel); if (!job) continue;
        $('busy').textContent = ltf('Exporting: writing image {i} of {total} anew', { i: ++n, total: opt.todo.size });
        let made = null; try { made = await exRemake(e, job, opt.sh); } catch (err) { console.error(err); }
        let mask = null; if (made && job.resize && (e.hasMask || opt.fill)) { try { mask = await exMaskAt(e.hasMask ? await backend.readMask(e) : null, made); } catch (err) { console.error(err); made = null; } }
        if (!made) { await hand(e.rel, 'asis'); out.asis++; continue; }
        await hand(e.rel, 'image', made.blob); if (mask) await hand(e.rel, 'mask', mask);
        out.remade++; if (job.resize) out.smaller++;
      }
    } catch (e) { failed = e; }
  });
  if (failed) throw failed;
  return out;
}
/* The same in a folder the browser gave: read each file through its handle and write it into the destination. */
async function exRunHere(dest, kind, name, force, opt) {
  if (await ex.handle.isSameEntry(state.dir) || await state.dir.resolve(ex.handle)) throw new Error(lt('The destination is the open folder or inside it. Choose a folder elsewhere.'));
  const to = opt.rep ? await ex.handle.getDirectoryHandle(opt.rep, { create: true }) : ex.handle;
  if (!force) { for await (const _ of to.entries()) return { nonempty: true }; }      // eslint-disable-line no-unused-vars
  const out = { images: 0, texts: 0, masks: 0, filled: 0, unfilled: 0, dest: '' }; let failed = null;
  const place = (e) => kind === 'folder' ? (opt.flat ? '' : dirOf(e)) + name : dirOf(e), named = (e, ext) => kind === 'folder' ? e.stem + ext : e.stem + name + ext;
  if (opt.flat && kind === 'folder') { const seen = new Set(); for (const e of state.entries) if (e.hasMask || opt.fill) { const k = e.stem.toLowerCase(); if (seen.has(k)) throw new Error(ltf('Two masks would be written as {name}.png: images in different sub-folders have the same name. Rename one, or export without putting all masks in one folder.', { name: e.stem })); seen.add(k); } }
  await withBusy(lt('Exporting…'), async () => { try {
    const dirs = new Map(), dirFor = async (path) => { if (!dirs.has(path)) { let d = to; for (const part of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(part, { create: true }); dirs.set(path, d); } return dirs.get(path); };
    const put = async (path, fileName, file) => { const w = await (await (await dirFor(path)).getFileHandle(fileName, { create: true })).createWritable(); await w.write(file); await w.close(); };
    let n = 0;
    for (const e of state.entries) {
      if (++n % 5 === 0) { $('busy').textContent = ltf('Exporting: {done} of {total} images', { done: n, total: state.entries.length }); await nextFrame(); }
      const dir = dirOf(e);
      const job = opt.todo.get(e.rel); let made = null, mask;
      if (job) {
        try { made = await exRemake(e, job, opt.sh); if (job.resize && (e.hasMask || opt.fill)) mask = await exMaskAt(e.hasMask && e.maskHandle ? await e.maskHandle.getFile() : null, made); } catch (err) { console.error(err); made = null; }
        if (made) { out.remade = (out.remade || 0) + 1; if (job.resize) out.smaller = (out.smaller || 0) + 1; } else out.asis = (out.asis || 0) + 1;
      }
      await put(dir, made ? e.stem + made.ext : e.name, made ? made.blob : await e.imgHandle.getFile()); out.images++;
      for (const k in TEXT_KINDS) { const ext = extOf(k), nm = e.textNames && e.textNames[ext]; if (nm) { await put(dir, nm, await (await e.dir.getFileHandle(nm)).getFile()); out.texts++; } }
      if (made && mask) { await put(place(e), named(e, '.png'), mask); if (e.hasMask) out.masks++; else out.filled++; }
      else if (e.hasMask && e.maskHandle) { await put(place(e), named(e, splitExt(e.maskName)[1]), await e.maskHandle.getFile()); out.masks++; }
      else if (opt.fill) { try { const bmp = await bitmap(await e.imgHandle.getFile()), w = bmp.width, h = bmp.height; bmp.close(); await put(place(e), named(e, '.png'), await encodeGrayPng(new Uint8Array(w * h).fill(255), w, h)); out.filled++; } catch (err) { out.unfilled++; } }
    }
  } catch (e) { failed = e; } });
  if (failed) throw failed;
  return out;
}
function wireExport() {
  $('bSaveMore').onclick = (e) => { e.stopPropagation(); exMenu($('saveMenu').hidden); };
  $('bExport').onclick = exOpen;
  document.addEventListener('pointerdown', (e) => { if (!$('saveMenu').hidden && !e.target.closest('#saveSplit')) exMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('saveMenu').hidden) exMenu(false); });
  $('exMasks').onchange = () => exKind(true); $('exFill').onchange = () => exKind(false);
  $('exFor').onchange = () => { setSetting('exFor', $('exFor').value); exApply(); }; $('exDest').addEventListener('input', () => { if (exPreset()) exApply(); });
  $('bExChoose').onclick = exChoose; $('bExGo').onclick = exGo; $('bExCancel').onclick = () => { $('popExport').hidden = true; };
}
