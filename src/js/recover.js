// SPDX-License-Identifier: MIT
/* ============================================================ keeping unsaved work for recovery */
/* Unsaved edits live in memory, so a closed tab, a crash or a power cut would lose them. While "Keep unsaved work
   for recovery" is on, a copy of each unsaved tags text, caption and mask is put aside a few seconds after it
   changes, and taken away again once it is saved. When a folder is opened and such copies are found for it, the
   page offers to bring them back, as unsaved changes to look over and save.

   Where the copies are: with the server, in a folder "recovery" beside its other files; without it, in the
   browser's own storage for this page (IndexedDB). Either way they never go into the dataset. A copy is named by
   the folder and the image it belongs to. */
const rec = { sig: new Map(), timer: 0, busy: false, checked: null, db: null, held: null };
function recOn() { return !!S.recover && !!backend && (!MS || !MS.test || /[?&]recover=1/.test(location.search)); }
function recHttp() { return backend && backend.kind === 'http'; }
function recDb() {
  if (rec.db) return rec.db;
  return (rec.db = new Promise((done, fail) => { const q = indexedDB.open('datasetup-recovery', 1); q.onupgradeneeded = () => q.result.createObjectStore('items'); q.onsuccess = () => done(q.result); q.onerror = () => fail(q.error); }));
}
async function recTx(mode, fn) { const db = await recDb(); return new Promise((done, fail) => { const tx = db.transaction('items', mode), out = fn(tx.objectStore('items')); tx.oncomplete = () => done(out && out.result !== undefined ? out.result : out); tx.onerror = tx.onabort = () => fail(tx.error); }); }
const recStore = {
  async put(rel, kind, data) {
    if (recHttp()) { await api('/api/recover/put?rel=' + encodeURIComponent(rel) + '&kind=' + kind, { method: 'POST', body: data }); return; }
    await recTx('readwrite', s => s.put({ scope: folderKey(), rel, kind, time: Date.now(), data }, folderKey() + '\n' + rel + '\n' + kind));
  },
  async del(rel, kind) {
    if (recHttp()) { await api('/api/recover/del?rel=' + encodeURIComponent(rel) + '&kind=' + kind, { method: 'POST' }); return; }
    await recTx('readwrite', s => s.delete(folderKey() + '\n' + rel + '\n' + kind));
  },
  async list() {
    if (recHttp()) return (await (await api('/api/recover/list')).json()).items;
    const all = await recTx('readonly', s => s.getAll()); return all.filter(x => x.scope === folderKey()).map(x => ({ rel: x.rel, kind: x.kind, time: x.time }));
  },
  async get(rel, kind) {
    if (recHttp()) { const r = await api('/api/recover/get?rel=' + encodeURIComponent(rel) + '&kind=' + kind); return kind === 'mask' ? r.blob() : r.text(); }
    const x = await recTx('readonly', s => s.get(folderKey() + '\n' + rel + '\n' + kind)); return !x ? null : kind === 'mask' ? x.data : x.data.text();
  },
  async clear() {
    if (recHttp()) { await api('/api/recover/clear', { method: 'POST' }); return; }
    const scope = folderKey(); await recTx('readwrite', s => { const q = s.openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return; if (c.value.scope === scope) c.delete(); c.continue(); }; });
  },
};
/* Every few seconds: put aside what has changed since it was last put aside, and take away what is saved. Copies
   found from an earlier time and not brought back yet (rec.held) are left alone. */
async function recSweep() {
  if (rec.busy || !recOn() || !state.entries.length) return; rec.busy = true;
  try {
    const want = new Map();                                // "rel\nkind" -> what marks its state
    for (const [rel, d] of docs) if (isDirty(d)) want.set(rel + '\nmask', 'm' + d.stateId);
    for (const [rel, t] of texts) for (const kind in TEXT_KINDS) if (t[kind].loaded && t[kind].text !== t[kind].saved) want.set(rel + '\n' + kind, 't' + t[kind].text);
    for (const [key, sig] of want) {
      if (rec.sig.get(key) === sig) continue;
      const [rel, kind] = key.split('\n');
      if (kind === 'mask') { const d = docs.get(rel); await recStore.put(rel, 'mask', await encodeGrayPng(d.mask, d.w, d.h)); }
      else await recStore.put(rel, kind, new Blob([texts.get(rel)[kind].text]));
      rec.sig.set(key, sig); if (rec.held) rec.held.delete(key);
    }
    for (const key of [...rec.sig.keys()]) if (!want.has(key)) { const [rel, kind] = key.split('\n'); await recStore.del(rel, kind); rec.sig.delete(key); }
  } catch (e) { console.error(e); }
  finally { rec.busy = false; }
}
/* The user chose to leave unsaved work behind (Exit without saving, or opening another folder): its copies go too. */
async function recForget() { if (!recOn()) return; rec.sig.clear(); rec.held = null; try { await recStore.clear(); } catch (e) { console.error(e); } }
/* A folder has been listed: are there copies for it from an earlier time? */
async function recCheck() {
  if (!recOn() || rec.checked === folderKey()) return; rec.checked = folderKey(); rec.sig.clear(); rec.held = null;
  let items; try { items = await recStore.list(); } catch (e) { console.error(e); return; }
  const byRel = new Map(state.entries.map(e => [e.rel, e])), found = items.filter(x => byRel.has(x.rel)), gone = items.length - found.length;
  if (!found.length) { if (gone) { try { await recStore.clear(); } catch (e) {} } return; }
  const rels = [...new Set(found.map(x => x.rel))], when = new Date(Math.max(...found.map(x => x.time)));
  const names = rels.slice(0, 8).map(r => r + ' (' + found.filter(x => x.rel === r).map(x => x.kind === 'mask' ? lt('mask') : x.kind === 'tags' ? lt('tags') : x.kind === 'caption' ? lt('caption') : x.kind).join(', ') + ')').join('\n') + (rels.length > 8 ? '\n' + ltf('… and {n} more', { n: rels.length - 8 }) : '');
  const a = await ask(ltn(rels.length, 'Unsaved work from an earlier time was found for one image in this folder, last changed {when}:', 'Unsaved work from an earlier time was found for {n} images in this folder, last changed {when}:', { when: when.toLocaleString() }) + '\n\n' + names + '\n\n' + lt('Bring it back? It returns as unsaved changes, for you to look over and save. Nothing is written until you save.'),
    [['back', lt('Bring it back'), true], ['drop', lt('Discard it')], ['later', lt('Not now')]]);
  if (a === 'drop') { await recForget(); return; }
  if (a !== 'back') { rec.held = new Set(found.map(x => x.rel + '\n' + x.kind)); return; }
  let n = 0, skipped = 0;
  await withBusy(lt('Bringing the unsaved work back…'), async () => {
    for (const x of found) {
      const e = byRel.get(x.rel);
      try {
        if (x.kind === 'mask') {
          const blob = await recStore.get(x.rel, 'mask'), open = doc && doc.entry === e, d = open ? doc : await loadDoc(e), m = await readMaskFile(blob, d.w, d.h);
          if (!open && d.bmp) { d.bmp.close(); d.bmp = null; }                 // only the image on screen keeps its picture in memory
          let same = m.length === d.mask.length; if (same) for (let i = 0; i < m.length; i++) if (m[i] !== d.mask[i]) { same = false; break; }
          if (!same) { d.mask = m; d.stateId++; d.undo.length = d.redo.length = 0; rec.sig.set(x.rel + '\nmask', 'm' + d.stateId); n++; } else await recStore.del(x.rel, 'mask');
        } else {
          const text = await recStore.get(x.rel, x.kind), t = await loadTexts(e);
          if (typeof text === 'string' && text !== t[x.kind].text) { t[x.kind].text = text; rec.sig.set(x.rel + '\n' + x.kind, 't' + text); n++; } else await recStore.del(x.rel, x.kind);
        }
      } catch (err) { console.error(err); skipped++; }
      updateRow(e);
    }
  });
  if (doc) { rebuildOverlay(); requestDraw(); } showTexts();
  applyFilter(); updateUi();
  toast(n ? ltn(rels.length, 'Brought back unsaved work for one image. Save to keep it.', 'Brought back unsaved work for {n} images. Save to keep it.') + (skipped ? ' ' + ltf('{skipped} could not be read.', { skipped }) : '') : lt('What was kept is the same as what is saved, so there was nothing to bring back.'));
}
function wireRecover() { rec.timer = setInterval(recSweep, 3000); }
