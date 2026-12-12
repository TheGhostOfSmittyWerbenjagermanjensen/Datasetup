// SPDX-License-Identifier: MIT
/* ============================================================ folder scan */
const IMG_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.avif', '.gif'];
const MASK_EXT = ['.png', '.webp', '.jpg', '.jpeg', '.bmp'];
/* Where an image's mask is kept (S.maskWhere).
   'beside': next to the image, its name with an ending added (S.maskSuffix): cat.jpg has cat-masklabel.png.
   'folder': in a folder inside the image's folder (S.maskDir), under the image's own name: masks/cat.png. This is
             how ai-toolkit and kohya's scripts look for a mask. The name may begin with a dot (.masks), which
             ai-toolkit then does not read as images.
   'outside': in a folder beside the open folder, named as it with an ending added (S.maskOut): for the folder
             "set", set_masks/cat.png, and set_masks/sub/dog.png for set/sub/dog.jpg. Only through the server: a
             folder the browser opened itself gives no way out of it, so 'beside' is used there. */
function maskSuffixOk(s) { return /^[^\\/:*?"<>|\u0000-\u001f]{1,40}$/.test(s) && !/[ .]$/.test(s) && s.trim() === s; }
function maskSuffix() { const s = String(S.maskSuffix || ''); return maskSuffixOk(s) ? s : '-masklabel'; }
function subNameOk(s) { return /^[^\\/:*?"<>|.][^\\/:*?"<>|]{0,39}$/.test(s) && s.trim() === s; }
function maskDirOk(s) { return /^(?!\.+$)[^\\/:*?"<>|]{1,40}$/.test(s) && s.trim() === s && !/[ .]$/.test(s); }       // may begin with a dot
function outsideOk() { return !!MS && (!backend || backend.kind === 'http'); }
/* The folder of masks inside each image's folder, or '' when masks are kept another way. */
function maskDir() { if (S.maskWhere !== 'folder') return ''; const n = String(S.maskDir || '').trim(); return maskDirOk(n) ? n : 'masks'; }
function maskOut() { const n = String(S.maskOut || '').trim(); return subNameOk(n) ? n : '_masks'; }
/* The lane a mask lies in (see fileLanes in crop.js): '' beside its image, a folder's name, or "@" and the ending
   of the folder beside the open one. Anything but '' means that the mask has its image's own name. */
function maskLane() { return S.maskWhere === 'folder' ? maskDir() : S.maskWhere === 'outside' && outsideOk() ? '@' + maskOut() : ''; }
/* The name a new mask of the image `stem` gets. */
function maskNameFor(stem, ext) { return stem + (maskLane() ? '' : maskSuffix()) + (ext || '.png'); }
function maskPlace() { const lane = maskLane(); return { where: lane ? S.maskWhere : 'beside', dir: maskDir(), out: maskOut(), suffix: maskSuffix(), lane }; }
function maskWords(p, stem, ext) { return p.lane[0] === '@' ? String(MS && MS.folder || 'folder').split(/[\\/]/).filter(Boolean).pop() + p.lane.slice(1) + '/' + stem + ext : (p.lane ? p.lane + '/' + stem : stem + p.suffix) + ext; }
let maskWas = null;
/* One of the three settings was changed. The masks of the open folder are still where they were, so offer to move
   them; then list the folder again, since which file is a mask has changed. */
async function maskPlaceChanged() {
  const was = maskWas || { where: 'beside', dir: '', out: '_masks', suffix: '-masklabel', lane: '' };
  const back = () => { maskWas = was; S.maskWhere = was.where; if (was.dir) S.maskDir = was.dir; S.maskOut = was.out; S.maskSuffix = was.suffix; saveSettings(); for (const k of ['maskWhere', 'maskDir', 'maskOut', 'maskSuffix']) showValue(k); maskShow(); };
  if (!maskSuffixOk(String(S.maskSuffix || ''))) { back(); toast(ltf('That cannot be part of a file name, so “{suffix}” stays in use.', { suffix: was.suffix }), true); return; }
  const typed = String(S.maskDir || '').trim(), others = [cropSub(), dupSub(), bakSub()].map(x => x.toLowerCase());
  if (S.maskWhere === 'folder' && (!maskDirOk(typed) || others.includes(typed.toLowerCase()))) { back(); toast(others.includes(typed.toLowerCase()) ? lt('That folder already holds something else, so pick another name.') : lt('That cannot be a folder’s name.'), true); return; }
  if (S.maskWhere === 'outside' && !outsideOk()) { back(); toast(lt('A folder beside the one you opened can only be reached through Datasetup’s server.'), true); return; }
  if (S.maskWhere === 'outside' && !subNameOk(String(S.maskOut || '').trim())) { back(); toast(lt('That cannot be part of a folder’s name.'), true); return; }
  const now = maskPlace(); maskShow();
  if (now.lane === was.lane && (now.lane || now.suffix === was.suffix)) { maskWas = now; return; }
  if (!backend || !state.entries.length) { maskWas = now; return; }
  if (anyDirty()) { back(); toast(lt('Save or discard the unsaved changes first, then change how masks are kept.'), true); return; }
  /* Every mask kept the earlier way, those in sub-folders too even when they are not listed: listing the folder
     once more as it was, with its sub-folders, finds them. */
  const now0 = { where: S.maskWhere, dir: S.maskDir, out: S.maskOut, suffix: S.maskSuffix, sub: S.subfolders };
  let all = state.entries;
  try { S.maskWhere = was.where; if (was.dir) S.maskDir = was.dir; S.maskOut = was.out; S.maskSuffix = was.suffix; S.subfolders = true; all = await backend.list(); }
  catch (err) { console.error(err); }
  finally { S.maskWhere = now0.where; S.maskDir = now0.dir; S.maskOut = now0.out; S.maskSuffix = now0.suffix; S.subfolders = now0.sub; }
  const listed = new Set(state.entries.map(e => e.rel));
  const masks = all.filter(e => e.hasMask && e.maskName), to = (e) => maskNameFor(e.stem, splitExt(e.maskName)[1]), deep = masks.filter(e => !listed.has(e.rel)).length;
  let move = false;
  if (masks.length) {
    const one = masks.length === 1, e0 = masks[0], ext0 = splitExt(e0.maskName)[1];
    const eg = { from: maskWords(was, e0.stem, ext0), to: maskWords(now, e0.stem, ext0) };
    const a = await ask(ltn(masks.length, 'One mask in this folder is kept the earlier way.', '{n} masks in this folder are kept the earlier way.') + '\n\n'
      + (was.lane ? ltn(masks.length, 'Move it to the new place and name, for example {from} → {to}? Left as it is, it no longer counts as a mask.', 'Move them to the new place and name, for example {from} → {to}? Left as they are, they no longer count as masks.', eg)
        : ltn(masks.length, 'Move it to the new place and name, for example {from} → {to}? Left as it is, it no longer counts as a mask, and is listed as images.', 'Move them to the new place and name, for example {from} → {to}? Left as they are, they no longer count as masks, and are listed as images.', eg))
      + (deep ? '\n\n' + ltn(deep, '{n} of them is in sub-folders, which are not listed now but are moved as well.', '{n} of them are in sub-folders, which are not listed now but are moved as well.') : ''),
      [['move', one ? lt('Move it') : ltf('Move {n} masks', { n: masks.length }), true], ['leave', lt('Leave them')], ['cancel', lt('Cancel')]]);
    if (a === 'cancel' || !a) { back(); return; }
    move = a === 'move';
  }
  maskWas = now;
  await withBusy(move ? lt('Moving the masks…') : lt('Reading the folder…'), async () => {
    if (move) {
      const done = [];
      try { for (const e of masks) { const from = [was.lane, e.maskName], dest = [now.lane, to(e)]; await cropFs.move(e, from, dest); done.push([e, from, dest]); } }
      catch (err) {
        let undone = true;
        for (const [e, from, dest] of done.reverse()) { try { await cropFs.move(e, dest, from); } catch (e2) { undone = false; console.error(e2); } }
        back(); await loadListing(backend);
        await ask(ltf('The masks could not be moved: {error}', { error: err.message || err }) + '\n\n' + (undone ? lt('Every move already made has been taken back, and masks are kept as before.') : lt('Some moves could not be taken back. Look in the folder for masks in either place.')), [['ok', lt('OK'), true]]);
        return;
      }
    }
    const cur = curEntry() && curEntry().rel;
    await loadListing(backend);
    const i = state.entries.findIndex(e => e.rel === cur); if (i > 0) await gotoIndex(i);
    toast(move ? ltn(masks.length, '{n} mask moved.', '{n} masks moved.') : now.lane ? lt('Masks are now kept in a folder of their own.') : ltf('Masks now end in “{suffix}”.', { suffix: now.suffix }));
  });
}
/* "Include sub-folders" was switched: list the folder again at once, so that the list always matches the setting. */
let subWas = null;
async function subfoldersChanged() {
  const now = !!S.subfolders; if (subWas === null) subWas = !now;
  if (now === subWas || !backend) { subWas = now; return; }
  if (anyDirty()) { S.subfolders = subWas; saveSettings(); showValue('subfolders'); toast(lt('Save or discard the unsaved changes first, then change this.'), true); return; }
  subWas = now;
  const cur = curEntry() && curEntry().rel;
  await withBusy(lt('Reading the folder…'), async () => { await loadListing(backend); const i = state.entries.findIndex(e => e.rel === cur); if (i > 0) await gotoIndex(i); });
}
/* Only the box that applies is shown: the ending, the folder's name, or what the folder beside adds to the name. */
function maskShow() {
  const w = S.maskWhere, row = (k, on) => { const el = document.querySelector(`[data-k="${k}"]`); if (el) el.closest('label').style.display = on ? '' : 'none'; };
  row('maskSuffix', w !== 'folder' && w !== 'outside'); row('maskDir', w === 'folder'); row('maskOut', w === 'outside');
  const o = document.querySelector('[data-k="maskWhere"] option[value="outside"]'); if (o) o.disabled = !MS;
}
/* A folder inside the image's own, by its path ("" is the image's folder; "originals/masks" is two deep). */
async function subHandle(e, sub, make) { let d = e.dir; for (const part of String(sub || '').split('/').filter(Boolean)) d = await d.getDirectoryHandle(part, { create: !!make }); return d; }
const state = { dir: null, entries: [], cur: -1 };
const docs = new Map();            // rel -> doc (masks + history kept while the page is open)
let doc = null;                    // the doc on screen
let useCounter = 0;

function splitExt(name) { const i = name.lastIndexOf('.'); return i <= 0 ? [name, ''] : [name.slice(0, i), name.slice(i).toLowerCase()]; }

/* Where the copy of a file is kept before Datasetup first changes it: the name of a folder beside the file, in
   which the copy keeps the file's own name; or '' to keep it beside the file as name.bak. */
/* Which folder is open, for what is remembered about its images only while it is: the server's path, or the
   name of the folder the browser gave. */
function folderKey() { return backend && backend.kind === 'http' ? 'http:' + (MS && MS.folder || '') : 'fs:' + (state.dir ? state.dir.name : ''); }
function bakSub() {
  if (S.bakWhere !== 'folder') return '';
  const n = String(S.bakDir || '').trim(), ok = /^[^\\/:*?"<>|.][^\\/:*?"<>|]{0,39}$/.test(n) ? n : 'backups';
  return ok.toLowerCase() === cropSub().toLowerCase() ? ok + '-backups' : ok;       // never the folder of crop originals: the same names would meet there
}
function bakWords(name) { const sub = bakSub(); return sub ? ltf('in the folder “{sub}”', { sub }) : ltf('as {name}.bak', { name: name || 'name' }); }
function skipDirs() { return [cropSub().toLowerCase(), dupSub().toLowerCase()].concat(bakSub() ? [bakSub().toLowerCase()] : [], maskDir() ? [maskDir().toLowerCase()] : []); }
/* Keep `handle`'s file as it is now, once (fs backend). -> whether a copy was made. */
/* `lane` is the folder the file is in, inside the image's own: '' for most, the folder of masks for a mask kept there.
   Its copy goes to the same folder inside the backups, so that a mask and its image, which then share a name, do not
   collide. */
async function keepCopy(e, name, handle, lane) {
  const sub = bakSub(), dir = await subHandle(e, sub ? sub + '/' + (lane || '') : lane || '', true), to = sub ? name : name + '.bak';
  try { await dir.getFileHandle(to); return false; } catch (err) {}
  const w = await (await dir.getFileHandle(to, { create: true })).createWritable(); await w.write(await handle.getFile()); await w.close();
  return true;
}
async function scanDir(dir, prefix, recursive, out) {
  const files = new Map(), subs = [], md = maskDir(), masks = new Map(); let maskIn = dir;
  if (md) { try { maskIn = await dir.getDirectoryHandle(md); for await (const [name, h] of maskIn.entries()) if (h.kind === 'file') masks.set(name.toLowerCase(), { name, h }); } catch (err) { maskIn = null; } }
  for await (const [name, h] of dir.entries()) {
    if (h.kind === 'file') files.set(name.toLowerCase(), { name, h });
    else if (recursive && !name.startsWith('.') && !skipDirs().includes(name.toLowerCase())) subs.push([name, h]);
  }
  for (const { name, h } of files.values()) {
    const [stem, ext] = splitExt(name);
    if (!IMG_EXT.includes(ext) || (!md && stem.toLowerCase().endsWith(maskSuffix().toLowerCase()))) continue;
    let mh = null, mn = null;
    for (const me of MASK_EXT) {
      const f = (md ? masks : files).get(maskNameFor(stem, me).toLowerCase());
      if (f) { mh = f.h; mn = f.name; break; }
    }
    const has = {}, textNames = {};
    for (const kind in TEXT_KINDS) { const f = files.get((stem + extOf(kind)).toLowerCase()); has[kind] = !!f; if (f) textNames[extOf(kind)] = f.name; }
    out.push({ dir, name, rel: prefix + name, stem, imgHandle: h, maskHandle: mh, maskName: mn, maskIn, hasMask: !!mh, backedUp: false, row: null, has, textNames });
  }
  for (const [name, h] of subs) await scanDir(h, prefix + name + '/', recursive, out);
}

/* Two ways to reach the folder. "fs": the browser opens it itself (Chrome, Edge, Brave with its flag on).
   "http": datasetup_server.py reads and writes it, for browsers that cannot (Firefox). */
const fsBackend = {
  kind: 'fs',
  async list() { const out = []; await scanDir(state.dir, '', !!S.subfolders, out); return out; },
  async readImage(e) { return e.imgHandle.getFile(); },
  async readMask(e) { return e.maskHandle ? e.maskHandle.getFile() : null; },
  async writeMask(e, blob, backup) {
    if (backup && e.maskHandle && !e.backedUp) { await keepCopy(e, e.maskName, e.maskHandle, maskDir()); e.backedUp = true; }
    let fh = e.maskHandle;
    if (!fh || !e.maskName.toLowerCase().endsWith('.png')) { e.maskIn = await subHandle(e, maskDir(), true); fh = await e.maskIn.getFileHandle(maskNameFor(e.stem), { create: true }); }
    const ws = await fh.createWritable();
    await ws.write(blob); await ws.close();
    e.maskHandle = fh; e.maskName = fh.name;
  },
  async deleteMask(e, backup) {
    let kept = false;
    if (backup) kept = await keepCopy(e, e.maskName, e.maskHandle, maskDir());
    await (e.maskIn || e.dir).removeEntry(e.maskName);
    e.maskHandle = null;
    return kept;
  },
  /* Put a new PNG in the image's place; the image as it was is kept first, when backups are on. -> its new name. */
  async replaceImage(e, blob, backup) {
    const to = e.stem + '.png';
    if (to !== e.name) { let there = true; try { await e.dir.getFileHandle(to); } catch (err) { there = false; } if (there) throw new Error(ltf('{to} is already there, beside {name}.', { to, name: e.name })); }
    if (backup) await keepCopy(e, e.name, e.imgHandle);
    const fh = await e.dir.getFileHandle(to, { create: true }), w = await fh.createWritable(); await w.write(blob); await w.close();
    if (to !== e.name) await e.dir.removeEntry(e.name);
    e.imgHandle = fh; return to;
  },
  async readText(e, ext) {
    let h;
    try { h = await e.dir.getFileHandle((e.textNames && e.textNames[ext]) || e.stem + ext); } catch (err) { return { exists: false, text: '' }; }
    const f = await h.getFile();
    if (f.size > 2 * 1024 * 1024) throw new Error(ltf('{name} is too large to be a tag or caption file.', { name: f.name }));
    let text = await f.text(); if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    return { exists: true, text, guessed: text.includes('\uFFFD') };
  },
  async writeText(e, ext, text, backup) {
    const name = (e.textNames && e.textNames[ext]) || e.stem + ext;
    let fh = null, kept = false;
    try { fh = await e.dir.getFileHandle(name); } catch (err) {}
    if (fh && backup) kept = await keepCopy(e, name, fh);
    if (!text) { if (fh) await e.dir.removeEntry(name); return { exists: false, kept }; }
    if (!fh) fh = await e.dir.getFileHandle(name, { create: true });
    const ws2 = await fh.createWritable(); await ws2.write(new Blob([text])); await ws2.close();
    (e.textNames || (e.textNames = {}))[ext] = fh.name;
    return { exists: true, kept };
  },
};
async function api(path, opts) {
  const r = await fetch(path, Object.assign({}, opts, { headers: Object.assign({ 'X-MS-Token': MS.token, 'X-Mask-Suffix': encodeURIComponent(maskSuffix()), 'X-Mask-Dir': encodeURIComponent(maskDir()), 'X-Mask-Out': encodeURIComponent(maskLane()[0] === '@' ? maskOut() : '') }, opts && opts.headers) }));
  if (!r.ok) throw new Error((await r.text()).slice(0, 300) || ltf('The server answered {status}', { status: r.status }));
  return r;
}
const httpBackend = {
  kind: 'http',
  async list() {
    const j = await (await api('/api/list?sub=' + (S.subfolders ? 1 : 0) + '&skip=' + encodeURIComponent(skipDirs().join('|')) + '&texts=' + encodeURIComponent(textExts().join(',')))).json();
    MS.folder = j.folder;
    return j.entries.map(e => ({ name: e.name, rel: e.rel, stem: e.stem, maskName: e.mask, hasMask: !!e.mask, backedUp: false, row: null,
      has: { tags: (e.texts || []).includes(extOf('tags')), caption: (e.texts || []).includes(extOf('caption')) } }));
  },
  async readImage(e) { return (await api('/api/file?rel=' + encodeURIComponent(e.rel))).blob(); },
  async readMask(e) {
    if (!e.maskName) return null;
    const dir = e.rel.slice(0, e.rel.length - e.name.length);
    return (await api('/api/file?rel=' + encodeURIComponent(relOf(e, maskLane(), e.maskName)))).blob();
  },
  async writeMask(e, blob, backup) {
    const j = await (await api('/api/mask?rel=' + encodeURIComponent(e.rel) + '&bakdir=' + encodeURIComponent(bakSub()) + '&backup=' + (backup && !e.backedUp ? 1 : 0),
      { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: blob })).json();
    e.maskName = j.mask; e.backedUp = true;
  },
  async deleteMask(e, backup) {
    const j = await (await api('/api/unmask?rel=' + encodeURIComponent(e.rel) + '&bakdir=' + encodeURIComponent(bakSub()) + '&backup=' + (backup ? 1 : 0), { method: 'POST' })).json();
    return !!j.kept;
  },
  async replaceImage(e, blob, backup) {
    return (await (await api('/api/replace?rel=' + encodeURIComponent(e.rel) + '&bakdir=' + encodeURIComponent(bakSub()) + '&backup=' + (backup ? 1 : 0), { method: 'POST', body: blob })).json()).name;
  },
  async readText(e, ext) { return (await api('/api/text?rel=' + encodeURIComponent(e.rel) + '&ext=' + encodeURIComponent(ext))).json(); },
  async writeText(e, ext, text, backup) {
    return (await api('/api/text?rel=' + encodeURIComponent(e.rel) + '&ext=' + encodeURIComponent(ext) + '&bakdir=' + encodeURIComponent(bakSub()) + '&backup=' + (backup ? 1 : 0),
      { method: 'POST', headers: { 'Content-Type': 'text/plain; charset=utf-8' }, body: new Blob([text]) })).json();
  },
};
let backend = null;

async function loadListing(be) {
  if (inpPending) inpDiscard(true);
  const prevBackend = backend;
  backend = be;
  let out;
  try { out = await be.list(); } catch (e) { backend = prevBackend; throw e; }
  out.sort((a, b) => a.rel.localeCompare(b.rel, undefined, { numeric: true, sensitivity: 'base' }));
  closeDoc(); thumbClear();
  docs.clear(); histBytes = 0; texts.clear(); textsEra++; allTextsState = 0; picked.clear(); pickAnchor = -1; showAll = false; bulkUndo.length = bulkRedo.length = 0;
  state.entries = out; state.cur = -1;
  buildList();
  $('empty').style.display = out.length ? 'none' : 'flex';
  if (!out.length) { toast(lt('No images found in that folder.'), true); updateUi(); requestDraw(); return; }
  await gotoIndex(0);
  if (sortBy() !== 'name' || S.sortRev) sortApply();       // the order chosen for the list, once what it needs is read
  recCheck();                                              // unsaved work kept from an earlier time, if any
}
function okToLeave() { if (!anyDirty()) return true; if (!confirm(lt('There are unsaved changes. Open another folder and discard them?'))) return false; recForget(); return true; }
async function setDirectory(dir, sure) {
  if (!sure && !okToLeave()) return;
  state.dir = dir;
  await loadListing(fsBackend);
}
async function openServerFolder(path, sure) {
  if (!sure && !okToLeave()) return;
  if (path) await api('/api/open?path=' + encodeURIComponent(path), { method: 'POST' });
  state.dir = null;
  await loadListing(httpBackend);
}

async function openFolder(ev) {
  if (!okToLeave()) return;
  if (MS) {
    let path = null;
    if (!(ev && ev.shiftKey)) {                 // the server shows this computer's own folder dialog
      $('busy').textContent = lt('Choose the folder in the window that opened…'); $('busy').style.display = 'block';
      try { const j = await (await api('/api/pick?start=' + encodeURIComponent(MS.folder || ''), { method: 'POST' })).json(); if (j.cancelled) return; path = j.path || null; }
      catch (e) { path = null; }
      finally { $('busy').style.display = 'none'; }
    }
    if (!path) { const p = await askText(lt('Full path of the folder with your images:'), MS.folder || '', lt('Open')); path = p && p.trim(); }
    if (path) await withBusy(lt('Reading folder…'), () => openServerFolder(path, true));
    return;
  }
  if (!window.showDirectoryPicker) { toast(lt('This browser cannot open a folder by itself. See the note in the middle of the page.'), true); return; }
  let dir;
  try { dir = await window.showDirectoryPicker({ mode: 'readwrite' }); } catch (e) { return; }
  await withBusy(lt('Reading folder…'), () => setDirectory(dir, true));
}

