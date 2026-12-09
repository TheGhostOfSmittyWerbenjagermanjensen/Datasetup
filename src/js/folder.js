// SPDX-License-Identifier: MIT
/* ============================================================ folder scan */
const IMG_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.avif', '.gif'];
const MASK_EXT = ['.png', '.webp', '.jpg', '.jpeg', '.bmp'];
/* Where an image's mask is kept. Beside the image, its name with an ending added (S.maskSuffix, "-masklabel"
   unless changed): cat.jpg has cat-masklabel.png. Or in a folder inside the image's folder, under the image's own
   name (S.maskWhere 'folder', S.maskDir): cat.jpg has masks/cat.png, which is how ai-toolkit and kohya's scripts
   look for a mask. */
function maskSuffixOk(s) { return /^[^\\/:*?"<>|\u0000-\u001f]{1,40}$/.test(s) && !/[ .]$/.test(s) && s.trim() === s; }
function maskSuffix() { const s = String(S.maskSuffix || ''); return maskSuffixOk(s) ? s : '-masklabel'; }
function subNameOk(s) { return /^[^\\/:*?"<>|.][^\\/:*?"<>|]{0,39}$/.test(s) && s.trim() === s; }
/* The folder of masks, or '' when masks are kept beside their images. */
function maskDir() { if (S.maskWhere !== 'folder') return ''; const n = String(S.maskDir || '').trim(); return subNameOk(n) ? n : 'masks'; }
/* The name a new mask of the image `stem` gets, in maskDir() or beside the image. */
function maskNameFor(stem, ext) { return stem + (maskDir() ? '' : maskSuffix()) + (ext || '.png'); }
function maskPlace() { return { where: maskDir() ? 'folder' : 'beside', dir: maskDir(), suffix: maskSuffix() }; }
function maskWords(p, stem, ext) { return (p.dir ? p.dir + '/' + stem : stem + p.suffix) + ext; }
let maskWas = null;
/* One of the three settings was changed. The masks of the open folder are still where they were, so offer to move
   them; then list the folder again, since which file is a mask has changed. */
async function maskPlaceChanged() {
  const was = maskWas || { where: 'beside', dir: '', suffix: '-masklabel' };
  const back = () => { maskWas = was; S.maskWhere = was.where; if (was.dir) S.maskDir = was.dir; S.maskSuffix = was.suffix; saveSettings(); for (const k of ['maskWhere', 'maskDir', 'maskSuffix']) showValue(k); maskShow(); };
  if (!maskSuffixOk(String(S.maskSuffix || ''))) { back(); toast('That cannot be part of a file name, so “' + was.suffix + '” stays in use.', true); return; }
  const typed = String(S.maskDir || '').trim(), others = [cropSub(), dupSub(), bakSub()].map(x => x.toLowerCase());
  if (S.maskWhere === 'folder' && (!subNameOk(typed) || others.includes(typed.toLowerCase()))) { back(); toast(others.includes(typed.toLowerCase()) ? 'That folder already holds something else, so pick another name.' : 'That cannot be a folder’s name.', true); return; }
  const now = maskPlace(); maskShow();
  if (now.where === was.where && now.dir === was.dir && (now.where === 'folder' || now.suffix === was.suffix)) { maskWas = now; return; }
  if (!backend || !state.entries.length) { maskWas = now; return; }
  if (anyDirty()) { back(); toast('Save or discard the unsaved changes first, then change how masks are kept.', true); return; }
  const masks = state.entries.filter(e => e.hasMask && e.maskName), to = (e) => maskNameFor(e.stem, splitExt(e.maskName)[1]);
  let move = false;
  if (masks.length) {
    const one = masks.length === 1, e0 = masks[0], ext0 = splitExt(e0.maskName)[1];
    const a = await ask(`${one ? 'One mask' : masks.length + ' masks'} in this folder ${one ? 'is' : 'are'} kept the earlier way.\n\n${one ? 'Move it' : 'Move them'} to the new place and name, for example ${maskWords(was, e0.stem, ext0)} → ${maskWords(now, e0.stem, ext0)}? Left as ${one ? 'it is' : 'they are'}, ${one ? 'it no longer counts as a mask' : 'they no longer count as masks'}` + (was.dir ? '.' : ', and ' + (one ? 'is' : 'are') + ' listed as images.'),
      [['move', one ? 'Move it' : `Move ${masks.length} masks`, true], ['leave', 'Leave them'], ['cancel', 'Cancel']]);
    if (a === 'cancel' || !a) { back(); return; }
    move = a === 'move';
  }
  maskWas = now;
  await withBusy(move ? 'Moving the masks…' : 'Reading the folder…', async () => {
    if (move) {
      const done = [];
      try { for (const e of masks) { const from = [was.dir, e.maskName], dest = [now.dir, to(e)]; await cropFs.move(e, from, dest); done.push([e, from, dest]); } }
      catch (err) {
        let undone = true;
        for (const [e, from, dest] of done.reverse()) { try { await cropFs.move(e, dest, from); } catch (e2) { undone = false; console.error(e2); } }
        back(); await loadListing(backend);
        await ask(`The masks could not be moved: ${err.message || err}\n\n` + (undone ? 'Every move already made has been taken back, and masks are kept as before.' : 'Some moves could not be taken back. Look in the folder for masks in either place.'), [['ok', 'OK', true]]);
        return;
      }
    }
    const cur = curEntry() && curEntry().rel;
    await loadListing(backend);
    const i = state.entries.findIndex(e => e.rel === cur); if (i > 0) await gotoIndex(i);
    toast(move ? `${masks.length} mask${masks.length === 1 ? '' : 's'} moved.` : now.dir ? 'Masks are now kept in “' + now.dir + '”.' : 'Masks now end in “' + now.suffix + '”.');
  });
}
/* Only the box that applies is shown: the ending, or the folder's name. */
function maskShow() {
  const folder = S.maskWhere === 'folder', a = document.querySelector('[data-k="maskSuffix"]'), b = document.querySelector('[data-k="maskDir"]');
  if (a) a.closest('label').style.display = folder ? 'none' : ''; if (b) b.closest('label').style.display = folder ? '' : 'none';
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
function bakSub() {
  if (S.bakWhere !== 'folder') return '';
  const n = String(S.bakDir || '').trim(), ok = /^[^\\/:*?"<>|.][^\\/:*?"<>|]{0,39}$/.test(n) ? n : 'backups';
  return ok.toLowerCase() === cropSub().toLowerCase() ? ok + '-backups' : ok;       // never the folder of crop originals: the same names would meet there
}
function bakWords(name) { const sub = bakSub(); return sub ? `in the folder “${sub}”` : `as ${name || 'name'}.bak`; }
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
    if (to !== e.name) { let there = true; try { await e.dir.getFileHandle(to); } catch (err) { there = false; } if (there) throw new Error(to + ' is already there, beside ' + e.name + '.'); }
    if (backup) await keepCopy(e, e.name, e.imgHandle);
    const fh = await e.dir.getFileHandle(to, { create: true }), w = await fh.createWritable(); await w.write(blob); await w.close();
    if (to !== e.name) await e.dir.removeEntry(e.name);
    e.imgHandle = fh; return to;
  },
  async readText(e, ext) {
    let h;
    try { h = await e.dir.getFileHandle((e.textNames && e.textNames[ext]) || e.stem + ext); } catch (err) { return { exists: false, text: '' }; }
    const f = await h.getFile();
    if (f.size > 2 * 1024 * 1024) throw new Error(f.name + ' is too large to be a tag or caption file.');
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
  const r = await fetch(path, Object.assign({}, opts, { headers: Object.assign({ 'X-MS-Token': MS.token, 'X-Mask-Suffix': encodeURIComponent(maskSuffix()), 'X-Mask-Dir': encodeURIComponent(maskDir()) }, opts && opts.headers) }));
  if (!r.ok) throw new Error((await r.text()).slice(0, 300) || ('The server answered ' + r.status));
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
    return (await api('/api/file?rel=' + encodeURIComponent(dir + (maskDir() ? maskDir() + '/' : '') + e.maskName))).blob();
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
  closeDoc();
  docs.clear(); histBytes = 0; texts.clear(); textsEra++; allTextsState = 0; picked.clear(); pickAnchor = -1; showAll = false; bulkUndo.length = bulkRedo.length = 0;
  state.entries = out; state.cur = -1;
  buildList();
  $('empty').style.display = out.length ? 'none' : 'flex';
  if (!out.length) { toast('No images found in that folder.', true); updateUi(); requestDraw(); return; }
  await gotoIndex(0);
}
function okToLeave() { return !anyDirty() || confirm('There are unsaved changes. Open another folder and discard them?'); }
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
      $('busy').textContent = 'Choose the folder in the window that opened…'; $('busy').style.display = 'block';
      try { const j = await (await api('/api/pick?start=' + encodeURIComponent(MS.folder || ''), { method: 'POST' })).json(); if (j.cancelled) return; path = j.path || null; }
      catch (e) { path = null; }
      finally { $('busy').style.display = 'none'; }
    }
    if (!path) { const p = await askText('Full path of the folder with your images:', MS.folder || '', 'Open'); path = p && p.trim(); }
    if (path) await withBusy('Reading folder…', () => openServerFolder(path, true));
    return;
  }
  if (!window.showDirectoryPicker) { toast('This browser cannot open a folder by itself. See the note in the middle of the page.', true); return; }
  let dir;
  try { dir = await window.showDirectoryPicker({ mode: 'readwrite' }); } catch (e) { return; }
  await withBusy('Reading folder…', () => setDirectory(dir, true));
}

