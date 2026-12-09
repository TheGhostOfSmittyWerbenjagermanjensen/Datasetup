// SPDX-License-Identifier: MIT
/* ============================================================ folder scan */
const IMG_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.avif', '.gif'];
const MASK_EXT = ['.png', '.webp', '.jpg', '.jpeg', '.bmp'];
/* What a mask's name adds to its image's: "-masklabel" unless changed in Settings (S.maskSuffix). */
function maskSuffixOk(s) { return /^[^\\/:*?"<>|\u0000-\u001f]{1,40}$/.test(s) && !/[ .]$/.test(s) && s.trim() === s; }
function maskSuffix() { const s = String(S.maskSuffix || ''); return maskSuffixOk(s) ? s : '-masklabel'; }
let maskSuffixWas = null;
/* The ending was changed in Settings. The masks of the open folder still have the old one, so offer to rename
   them; then list the folder again, since which file is a mask has changed. */
async function maskSuffixChanged() {
  const was = maskSuffixWas === null ? '-masklabel' : maskSuffixWas, back = () => { maskSuffixWas = was; S.maskSuffix = was; saveSettings(); showValue('maskSuffix'); };
  if (!maskSuffixOk(String(S.maskSuffix || ''))) { back(); toast('That cannot be part of a file name, so “' + was + '” stays in use.', true); return; }
  const now = maskSuffix();
  if (now === was) return;
  if (!backend || !state.entries.length) { maskSuffixWas = now; return; }
  if (anyDirty()) { back(); toast('Save or discard the unsaved changes first, then change the ending.', true); return; }
  const masks = state.entries.filter(e => e.hasMask && e.maskName), sample = (e) => e.stem + now + splitExt(e.maskName)[1];
  let rename = false;
  if (masks.length) {
    const a = await ask(`${masks.length === 1 ? 'One mask' : masks.length + ' masks'} in this folder ${masks.length === 1 ? 'has' : 'have'} the ending “${was}”.\n\nRename ${masks.length === 1 ? 'it' : 'them'} to the new ending, for example ${masks[0].maskName} → ${sample(masks[0])}? Left as they are, they no longer count as masks, and are listed as images.`,
      [['rename', masks.length === 1 ? 'Rename it' : `Rename ${masks.length} masks`, true], ['leave', 'Leave them'], ['cancel', 'Cancel']]);
    if (a === 'cancel' || !a) { back(); return; }
    rename = a === 'rename';
  }
  maskSuffixWas = now;
  await withBusy(rename ? 'Renaming…' : 'Reading the folder…', async () => {
    if (rename) {
      const done = [];
      try { for (const e of masks) { const to = sample(e); await cropFs.move(e, ['', e.maskName], ['', to]); done.push([e, e.maskName, to]); } }
      catch (err) {
        let undone = true;
        for (const [e, from, to] of done.reverse()) { try { await cropFs.move(e, ['', to], ['', from]); } catch (e2) { undone = false; console.error(e2); } }
        back(); await loadListing(backend);
        await ask(`The masks could not be renamed: ${err.message || err}\n\n` + (undone ? 'Every rename already made has been taken back, and the ending is “' + was + '” again.' : 'Some renames could not be taken back. Look in the folder for masks with either ending.'), [['ok', 'OK', true]]);
        return;
      }
    }
    const cur = curEntry() && curEntry().rel;
    await loadListing(backend);
    const i = state.entries.findIndex(e => e.rel === cur); if (i > 0) await gotoIndex(i);
    toast(rename ? `${masks.length} mask${masks.length === 1 ? '' : 's'} renamed.` : 'Masks now end in “' + now + '”.');
  });
}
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
function skipDirs() { return [cropSub().toLowerCase(), dupSub().toLowerCase()].concat(bakSub() ? [bakSub().toLowerCase()] : []); }
/* Keep `handle`'s file as it is now, once (fs backend). -> whether a copy was made. */
async function keepCopy(e, name, handle) {
  const sub = bakSub(), dir = sub ? await e.dir.getDirectoryHandle(sub, { create: true }) : e.dir, to = sub ? name : name + '.bak';
  try { await dir.getFileHandle(to); return false; } catch (err) {}
  const w = await (await dir.getFileHandle(to, { create: true })).createWritable(); await w.write(await handle.getFile()); await w.close();
  return true;
}
async function scanDir(dir, prefix, recursive, out) {
  const files = new Map(), subs = [];
  for await (const [name, h] of dir.entries()) {
    if (h.kind === 'file') files.set(name.toLowerCase(), { name, h });
    else if (recursive && !name.startsWith('.') && !skipDirs().includes(name.toLowerCase())) subs.push([name, h]);
  }
  for (const { name, h } of files.values()) {
    const [stem, ext] = splitExt(name);
    if (!IMG_EXT.includes(ext) || stem.toLowerCase().endsWith(maskSuffix().toLowerCase())) continue;
    let mh = null, mn = null;
    for (const me of MASK_EXT) {
      const f = files.get((stem + maskSuffix() + me).toLowerCase());
      if (f) { mh = f.h; mn = f.name; break; }
    }
    const has = {}, textNames = {};
    for (const kind in TEXT_KINDS) { const f = files.get((stem + extOf(kind)).toLowerCase()); has[kind] = !!f; if (f) textNames[extOf(kind)] = f.name; }
    out.push({ dir, name, rel: prefix + name, stem, imgHandle: h, maskHandle: mh, maskName: mn, hasMask: !!mh, backedUp: false, row: null, has, textNames });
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
    if (backup && e.maskHandle && !e.backedUp) { await keepCopy(e, e.maskName, e.maskHandle); e.backedUp = true; }
    let fh = e.maskHandle;
    if (!fh || !e.maskName.toLowerCase().endsWith('.png')) fh = await e.dir.getFileHandle(e.stem + maskSuffix() + '.png', { create: true });
    const ws = await fh.createWritable();
    await ws.write(blob); await ws.close();
    e.maskHandle = fh; e.maskName = fh.name;
  },
  async deleteMask(e, backup) {
    let kept = false;
    if (backup) kept = await keepCopy(e, e.maskName, e.maskHandle);
    await e.dir.removeEntry(e.maskName);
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
  const r = await fetch(path, Object.assign({}, opts, { headers: Object.assign({ 'X-MS-Token': MS.token, 'X-Mask-Suffix': encodeURIComponent(maskSuffix()) }, opts && opts.headers) }));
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
    return (await api('/api/file?rel=' + encodeURIComponent(dir + e.maskName))).blob();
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

