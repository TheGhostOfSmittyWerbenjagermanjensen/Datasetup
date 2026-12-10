// SPDX-License-Identifier: MIT
/* ============================================================ exporting for training */
/* The arrow on the Save all button opens a short menu; "Export for training" there copies the dataset into another
   folder as a trainer wants it: every listed image with its tags and caption, and its mask in the place chosen for
   this export. The folders of originals, backups and duplicates are not part of the listing and so are left out.
   Nothing in the open folder is changed. Through the server the server copies (and can put the masks in a folder
   beside the destination); opened as a file, the page asks the browser for the destination and copies itself. */
const ex = { handle: null, busy: false };
const EX_NAME = { beside: ['Mask files end in', () => maskSuffix()], folder: ['Masks go to the folder', () => S.maskWhere === 'folder' ? maskDir() : '.masks'], outside: ['Its name adds', () => maskOut()] };
/* What each trainer needs, as its own loading code was seen to behave (see the guide, "What the trainers do with a
   folder"): where the masks go, whether those of sub-folders join the one folder at the top, whether an image
   without a mask gets a white one, and what to tell the trainer. "custom" leaves all of it to the dialog. */
const EX_FOR = {
  onetrainer: { kind: 'beside', name: () => '-masklabel', flat: false, fill: false,
    how: () => 'Masks go beside their images as name-masklabel.png, which both read without being told. Point the trainer at the exported folder.' },
  ait: { kind: 'folder', name: () => '.masks', flat: true, fill: false,
    how: (d) => `Masks go into one folder, “.masks”, inside the export; ai-toolkit reads every other folder in there as images, but not one whose name begins with a dot. In the dataset’s settings give folder_path: ${d || 'the exported folder'} and mask_path: ${d ? d + exSep(d) + '.masks' : 'its .masks folder'}. caption_ext is txt for the tags, caption for the captions.` },
  kohya: { kind: 'folder', name: () => 'masks', flat: false, fill: true,
    how: (d) => `Masks go into “masks” inside the export, and an image without a mask gets a white one, since the scripts stop when one is missing. For masked loss give image_dir = ${d || 'the exported folder'} and conditioning_data_dir = ${d ? d + exSep(d) + 'masks' : 'its masks folder'}. caption_extension is .txt for the tags; .caption is what the scripts expect unless told. Sub-folders are not read by the scripts: each is a subset of its own.` },
};
function exSep(d) { return d.includes('\\') ? '\\' : '/'; }
function exPreset() { return EX_FOR[$('exFor').value] || null; }
/* Put the trainer's choices into the boxes below, which are shown only for "set it myself". */
function exApply() {
  const p = exPreset(), any = state.entries.some(e => e.hasMask);
  for (const id of ['exMasksRow', 'exNameRow', 'exFillRow']) $(id).style.display = p ? 'none' : '';
  if (p) { $('exMasks').value = p.kind; exKind(true); $('exName').value = p.name(); $('exFlat').checked = p.flat; $('exFill').checked = p.fill && any; $('exFlatRow').style.display = 'none'; exKind(false); }
  else exKind(true);
  const dest = exServer() ? $('exDest').value.trim().replace(/[\\/]+$/, '') : '';
  $('exHow').textContent = p ? p.how(dest) + (p.fill && !any ? ' No image here has a mask, so none are written.' : '') : 'Choose below where the masks go.';
}
function exServer() { return !!backend && backend.kind === 'http'; }
function exMenu(open) { $('saveMenu').hidden = !open; $('bSaveMore').classList.toggle('on', !!open); }
function exOpen() {
  exMenu(false);
  if (!backend || !state.entries.length) { toast('Open a folder first.', true); return; }
  closePops(); $('popExport').hidden = false;
  const sel = $('exMasks'); sel.querySelector('option[value="outside"]').disabled = !exServer();
  sel.value = S.maskWhere === 'outside' && !exServer() ? 'beside' : S.maskWhere;
  $('exDest').readOnly = !exServer(); $('exDest').value = exServer() ? S.exDest || '' : ex.handle ? ex.handle.name : '';
  $('exDest').placeholder = exServer() ? 'the folder to copy into' : 'press Choose…';
  $('exFor').value = EX_FOR[S.exFor] || S.exFor === 'custom' ? S.exFor : 'onetrainer';
  exApply();
}
function exKind(fresh) {
  const k = $('exMasks').value; $('exNameLbl').textContent = EX_NAME[k][0]; if (fresh !== false) $('exName').value = EX_NAME[k][1]();
  const deep = state.entries.some(e => e.rel.includes('/'));
  $('exFlatRow').style.display = !exPreset() && k !== 'beside' && deep ? '' : 'none';
  if (fresh === true) { $('exFlat').checked = deep; }
  const n = state.entries.length, c = (f) => state.entries.filter(f).length, tags = c(e => e.has && e.has.tags), caps = c(e => e.has && e.has.caption), masks = c(e => e.hasMask), bare = n - masks, fill = $('exFill').checked && bare;
  const many = (x, one, more) => `${x} ${x === 1 ? one : more}`;
  $('exNote').textContent = `${many(n, 'image', 'images')}, ${many(tags, 'tag file', 'tag files')}, ${many(caps, 'caption', 'captions')} and ${many(masks, 'mask', 'masks')} will be copied` + (fill ? `, and ${many(bare, 'white mask', 'white masks')} made` : '') + `. The folders “${cropSub()}”, “${dupSub()}”${bakSub() ? ' and “' + bakSub() + '”' : ''} are left out. Nothing in the open folder is changed.`;
}
function exNameOk(kind, name) { return kind === 'beside' ? maskSuffixOk(name) : kind === 'folder' ? maskDirOk(name) : subNameOk(name); }
async function exChoose() {
  if (exServer()) {
    try { const j = await samApi('/api/pick?what=export&start=' + encodeURIComponent($('exDest').value.trim()), 'POST'); if (j.path) { $('exDest').value = j.path; if (exPreset()) exApply(); } else if (j.unavailable) toast('No folder window could be shown here. Type or paste the path instead.'); }
    catch (e) { toast(e.message || String(e), true); }
    return;
  }
  try { ex.handle = await window.showDirectoryPicker({ mode: 'readwrite' }); $('exDest').value = ex.handle.name; } catch (e) { if (e.name !== 'AbortError') toast('The browser did not give a folder: ' + (e.message || e), true); }
}
async function exGo() {
  if (ex.busy) return;
  const kind = $('exMasks').value, name = $('exName').value.trim(), dest = $('exDest').value.trim();
  if (!exNameOk(kind, name)) { toast('“' + name + '” cannot be used as ' + (kind === 'beside' ? 'the ending of a file name.' : 'part of a folder’s name.'), true); return; }
  if (exServer() ? !dest : !ex.handle) { toast(exServer() ? 'Name the folder to export into.' : 'Choose the folder to export into.', true); return; }
  if (anyDirty()) { const a = await ask('There are unsaved changes. Save them first, so that the export holds them?', [['save', 'Save all and go on', true], ['cancel', 'Cancel']]); if (a !== 'save') return; await saveAll(); if (anyDirty()) return; }
  ex.busy = true;
  try {
    const run = exServer() ? exRunServer : exRunHere;
    const opt = { flat: kind !== 'beside' && $('exFlat').checked && state.entries.some(e => e.rel.includes('/')), fill: $('exFill').checked };
    let r = await run(dest, kind, name, false, opt);
    if (r.nonempty) {
      const a = await ask(`The folder ${exServer() ? r.dest : '“' + ex.handle.name + '”'} already contains files.\n\nExport into it anyway? Files there with the same names are replaced; everything else in it is left as it is.`, [['go', 'Export anyway', true], ['cancel', 'Cancel']]);
      if (a !== 'go') return;
      r = await run(dest, kind, name, true, opt);
    }
    if (exServer()) setSetting('exDest', dest);
    $('popExport').hidden = true;
    toast(`Exported ${r.images} image${r.images === 1 ? '' : 's'}, ${r.texts} text file${r.texts === 1 ? '' : 's'} and ${r.masks} mask${r.masks === 1 ? '' : 's'}` + (r.filled ? `, and made ${r.filled} white mask${r.filled === 1 ? '' : 's'}` : '') + (r.dest ? ', to ' + r.dest : '') + '.' + (r.unfilled ? ` ${r.unfilled} image${r.unfilled === 1 ? '' : 's'} could not be given a mask: the size of ${r.unfilled === 1 ? 'that file' : 'those files'} could not be read.` : ''), !!r.unfilled);
  } catch (e) { $('busy').style.display = 'none'; await ask('The export stopped: ' + (e.message || e) + '\n\nWhat was copied before that is in the destination folder. The open folder is unchanged.', [['ok', 'OK', true]]); }
  finally { ex.busy = false; }
}
async function exRunServer(dest, kind, name, force, opt) {
  let out = null, failed = null;
  await withBusy('Exporting…', async () => {
    const tick = setInterval(async () => { try { const p = await samApi('/api/export'); if (p.busy && p.total) $('busy').textContent = `Exporting: ${p.done} of ${p.total} files`; } catch (e) {} }, 700);
    try {
      out = await (await api('/api/export?force=' + (force ? 1 : 0), { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dest, where: kind, name, sub: !!S.subfolders, skip: skipDirs().join('|'), texts: textExts(), flat: opt.flat, fill: opt.fill }) })).json();
    } catch (e) { failed = e; } finally { clearInterval(tick); }
  });
  if (failed) throw failed;
  return out;
}
/* The same in a folder the browser gave: read each file through its handle and write it into the destination. */
async function exRunHere(dest, kind, name, force, opt) {
  const to = ex.handle;
  if (await to.isSameEntry(state.dir) || await state.dir.resolve(to)) throw new Error('The destination is the open folder or inside it. Choose a folder elsewhere.');
  if (!force) { for await (const _ of to.entries()) return { nonempty: true }; }      // eslint-disable-line no-unused-vars
  const out = { images: 0, texts: 0, masks: 0, filled: 0, unfilled: 0, dest: '' }; let failed = null;
  const place = (e) => kind === 'folder' ? (opt.flat ? '' : dirOf(e)) + name : dirOf(e), named = (e, ext) => kind === 'folder' ? e.stem + ext : e.stem + name + ext;
  if (opt.flat && kind === 'folder') { const seen = new Set(); for (const e of state.entries) if (e.hasMask || opt.fill) { const k = e.stem.toLowerCase(); if (seen.has(k)) throw new Error(`Two masks would be written as ${e.stem}.png: images in different sub-folders have the same name. Rename one, or export without putting all masks in one folder.`); seen.add(k); } }
  await withBusy('Exporting…', async () => { try {
    const dirs = new Map(), dirFor = async (path) => { if (!dirs.has(path)) { let d = to; for (const part of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(part, { create: true }); dirs.set(path, d); } return dirs.get(path); };
    const put = async (path, fileName, file) => { const w = await (await (await dirFor(path)).getFileHandle(fileName, { create: true })).createWritable(); await w.write(file); await w.close(); };
    let n = 0;
    for (const e of state.entries) {
      if (++n % 5 === 0) { $('busy').textContent = `Exporting: ${n} of ${state.entries.length} images`; await nextFrame(); }
      const dir = dirOf(e);
      await put(dir, e.name, await e.imgHandle.getFile()); out.images++;
      for (const k in TEXT_KINDS) { const ext = extOf(k), nm = e.textNames && e.textNames[ext]; if (nm) { await put(dir, nm, await (await e.dir.getFileHandle(nm)).getFile()); out.texts++; } }
      if (e.hasMask && e.maskHandle) { await put(place(e), named(e, splitExt(e.maskName)[1]), await e.maskHandle.getFile()); out.masks++; }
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
