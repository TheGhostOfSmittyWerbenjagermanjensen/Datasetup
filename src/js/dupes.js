// SPDX-License-Identifier: MIT
/* ============================================================ finding duplicates */
/* "Duplicates" in the list's filter (Tags & captions) looks at every image once and then lists only those that
   have a duplicate, in sets. A set's heading selects its images, which shows them side by side; one of them is
   proposed as the one to keep, and the others can be put away: moved, with their tags, caption and mask, into a
   folder inside the image's own folder. Nothing is deleted.

   Three levels. "Same file": the bytes are equal. "Same picture": the picture is, though it may have been resized
   or saved again. "Similar": nearly so. A picture is described by 256 bits: it is shrunk to 17 x 16 grey points,
   and each bit says whether a point is brighter than its right-hand neighbour (a difference hash). Resizing and
   re-saving change few of the bits; the number that differ is how far apart two pictures are. Sixteen average
   colours go with it, so that two pictures with the same shapes in other colours are not taken as similar. */
const DUP_N = 16, DUP_NEAR = 20, DUP_FAR = 36, DUP_COLOUR = 28;
const dup = { info: new Map(), sets: [], inSet: new Map(), key: '', busy: false, era: 0, keep: new Map(), arranged: false, note: '' };
function dupSub() { const n = String(S.dupSub || '').trim(); return /^[^\\/:*?"<>|.][^\\/:*?"<>|]{0,39}$/.test(n) ? n : 'duplicates'; }
/* Is this the image proposed to stay, in the list as it is shown now? */
function dupKeeps(e) { const s = dup.arranged && dup.inSet.get(e.rel); return !!s && s.best === e; }
function dupOn() { return filtOn('dupes'); }

/* What is kept of one image: a hash of its bytes, the 256 bits and 48 colour values, and the same two as they
   would be for the mirrored picture. */
async function dupBytesHash(buf) {
  try { if (crypto.subtle) return [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join(''); } catch (e) {}
  const u = new Uint8Array(buf); let a = 0x811c9dc5, b = 0x1b873593;                 // where the browser offers no SHA-256: two running sums and the length
  for (let i = 0; i < u.length; i++) { a = Math.imul(a ^ u[i], 16777619); b = Math.imul(b + u[i], 0x85ebca6b) ^ (b >>> 13); }
  return (a >>> 0).toString(16) + (b >>> 0).toString(16) + u.length.toString(16);
}
async function dupDescribe(blob) {
  const buf = await blob.arrayBuffer(), sha = await dupBytesHash(buf), bmp = await bitmap(blob), N = DUP_N;
  let src = bmp, w = bmp.width, h = bmp.height;
  while (w > 4 * (N + 1) && h > 4 * N) {                    // halved step by step, so that every pixel has its say
    w = Math.ceil(w / 2); h = Math.ceil(h / 2);
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h); src = c;
  }
  const c = new OffscreenCanvas(N + 1, N), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
  g.fillStyle = '#808080'; g.fillRect(0, 0, N + 1, N); g.drawImage(src, 0, 0, N + 1, N);
  const d = g.getImageData(0, 0, N + 1, N).data, lum = new Float32Array((N + 1) * N);
  for (let i = 0; i < lum.length; i++) lum[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  const bits = new Uint32Array(N * N / 32), flip = new Uint32Array(N * N / 32), col = new Float32Array(48), colFlip = new Float32Array(48);
  const set = (arr, i) => { arr[i >> 5] |= 1 << (i & 31); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (lum[y * (N + 1) + x] > lum[y * (N + 1) + x + 1]) set(bits, y * N + x);
    if (lum[y * (N + 1) + N - x] > lum[y * (N + 1) + N - x - 1]) set(flip, y * N + x);
  }
  for (let by = 0; by < 4; by++) for (let bx = 0; bx < 4; bx++) for (let y = by * 4; y < by * 4 + 4; y++) for (let x = bx * 4; x < bx * 4 + 4; x++) for (let k = 0; k < 3; k++) {
    col[(by * 4 + bx) * 3 + k] += d[(y * (N + 1) + x) * 4 + k] / 16; colFlip[(by * 4 + bx) * 3 + k] += d[(y * (N + 1) + N - x) * 4 + k] / 16;
  }
  const out = { sha, bits, flip, col, colFlip, w: bmp.width, h: bmp.height, size: blob.size }; bmp.close(); return out;
}
function dupBitsApart(a, b) { let n = 0; for (let i = 0; i < a.length; i++) { let v = a[i] ^ b[i]; v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); n += Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24; } return n; }
function dupColourApart(a, b) { let n = 0; for (let i = 0; i < a.length; i++) n += Math.abs(a[i] - b[i]); return n / a.length; }
/* How two described images are related at the level in use: '' (not), 'file', 'picture' or 'similar'. */
function dupRelation(a, b, level, flips) {
  if (a.sha === b.sha) return 'file';
  if (level === 'file') return '';
  let apart = dupBitsApart(a.bits, b.bits), colour = dupColourApart(a.col, b.col);
  if (flips) { const m = dupBitsApart(a.bits, b.flip); if (m < apart) { apart = m; colour = dupColourApart(a.col, b.colFlip); } }
  if (apart <= DUP_NEAR) return 'picture';
  return level === 'similar' && apart <= DUP_FAR && colour <= DUP_COLOUR ? 'similar' : '';
}
function dupPair(a, b) { return a.sha < b.sha ? a.sha + '|' + b.sha : b.sha + '|' + a.sha; }

/* Look at every image not looked at yet. Images that cannot be read as pictures are left out. */
async function dupScan() {
  if (dup.busy) return; dup.busy = true; const era = ++dup.era, todo = state.entries.filter(e => !dup.info.has(e.rel)), t0 = performance.now();
  let done = 0, next = 0;
  const say = () => { dup.note = ltf('Looking at the images: {done} of {total}', { done, total: todo.length }); dupShow(); };
  say();
  const worker = async () => { while (next < todo.length && era === dup.era) { const e = todo[next++]; try { dup.info.set(e.rel, await dupDescribe(await backend.readImage(e))); } catch (err) { dup.info.set(e.rel, null); } done++; if (done % 5 === 0) say(); } };
  await Promise.all([worker(), worker(), worker()]);
  dup.busy = false; if (era !== dup.era) return;
  dup.took = todo.length ? Math.max(1, Math.round((performance.now() - t0) / 1000)) : dup.took; dup.key = '';
  applyFilter();
}
/* Put the images into sets: every image is joined to each it is related to. */
function dupGroup() {
  const list = state.entries.filter(e => dup.info.get(e.rel)), level = S.dupLevel, flips = !!S.dupFlip, ok = new Set(S.dupOk || []);
  const key = [list.length, list.map(e => e.rel).join('\n').length, level, flips, ok.size, dup.era, dup.info.size].join('|');
  if (key === dup.key) return; dup.key = key;
  const parent = list.map((_, i) => i), find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; }, worst = new Map();
  const rank = { file: 0, picture: 1, similar: 2 };
  for (let i = 0; i < list.length; i++) { const a = dup.info.get(list[i].rel); for (let j = i + 1; j < list.length; j++) {
    const b = dup.info.get(list[j].rel), rel = dupRelation(a, b, level, flips); if (!rel || ok.has(dupPair(a, b))) continue;
    const ri = find(i), rj = find(j), w = Math.max(rank[rel], worst.get(ri) || 0, worst.get(rj) || 0); parent[rj] = ri; worst.set(ri, w);
  } }
  const by = new Map(); list.forEach((e, i) => { const r = find(i); if (!by.has(r)) by.set(r, []); by.get(r).push(e); });
  dup.sets = []; dup.inSet = new Map();
  for (const [r, members] of by) {
    if (members.length < 2) continue;
    const kind = ['file', 'picture', 'similar'][worst.get(r) || 0], id = members.map(e => e.rel).join('\n');
    const score = (e) => { const f = dup.info.get(e.rel); return [f.w * f.h, (e.has && e.has.tags ? 1 : 0) + (e.has && e.has.caption ? 1 : 0) + (e.hasMask ? 1 : 0), f.size]; };
    let best = members[0]; for (const e of members) { const a = score(e), b = score(best); for (let k = 0; k < 3; k++) { if (a[k] !== b[k]) { if (a[k] > b[k]) best = e; break; } } }
    const chosen = members.find(e => e.rel === dup.keep.get(id));
    const set = { id, members, kind, best: chosen || best }; dup.sets.push(set); for (const e of members) dup.inSet.set(e.rel, set);
  }
}
/* Called by the list's filter while "Duplicates" is chosen: are the sets known? Starts the look when they are not. */
function dupReady() {
  if (folderKey() !== dup.root) { dupForget(); dup.root = folderKey(); }             // another folder: nothing known of it yet
  if (state.entries.some(x => !dup.info.has(x.rel))) { if (!dup.busy) setTimeout(dupScan, 0); return false; }
  dupGroup(); return true;
}
const DUP_KIND = { file: ltx('same file'), picture: ltx('same picture'), similar: ltx('similar') };
/* The list in sets, each under a heading; or back in its own order when another filter is chosen. */
function dupArrange() {
  const list = $('list'), on = dupOn();
  $('dupBars').hidden = !on;
  if (!on && !dup.arranged) return;
  list.querySelectorAll('.dgrp').forEach(x => x.remove());
  if (!on) { dup.arranged = false; for (const e of state.entries) if (e.row) { list.append(e.row); updateRow(e); } dupShow(); return; }
  dup.arranged = true;
  const shown = dup.busy ? [] : dup.sets.map(s => ({ s, rows: s.members.filter(e => !e.hide && e.row) })).filter(x => x.rows.length);
  shown.forEach(({ s, rows }, i) => {
    const head = document.createElement('div'); head.className = 'dgrp'; head._set = s; head.title = lt('Select the images of this set, to see them side by side.');
    head.innerHTML = ltf('<b>Set {i}</b> · {n} images', { i: i + 1, n: s.members.length }) + ` <span class="pill ${s.kind}">${lt(DUP_KIND[s.kind])}</span>`;
    head.onclick = () => dupPick(s);
    list.append(head);
    for (const e of rows) list.append(e.row);
  });
  for (const e of state.entries) if (!e.hide) updateRow(e);
  if (!dup.busy) { const n = dup.sets.reduce((a, s) => a + s.members.length, 0); const v = { images: n, total: state.entries.length, seconds: dup.took }; dup.note = dup.sets.length ? (dup.took ? ltn(dup.sets.length, '{n} set · {images} images of {total} · looked at in {seconds} s', '{n} sets · {images} images of {total} · looked at in {seconds} s', v) : ltn(dup.sets.length, '{n} set · {images} images of {total}', '{n} sets · {images} images of {total}', v)) : ltf('No duplicates among the {n} images at this level.', { n: state.entries.length }); }
  dupShow();
}
function dupShow() {
  $('dupState').textContent = dup.note;
  for (const b of document.querySelectorAll('#dupLevel button')) b.classList.toggle('on', b.dataset.v === S.dupLevel);
  for (const h of document.querySelectorAll('#list .dgrp')) h.classList.toggle('cur', !!dupPicked() && dupPicked() === h._set);
}
/* The set whose images are exactly the ones selected, if any. */
function dupPicked() {
  if (!dupOn() || !manyPicked()) return null;
  const s = dup.inSet.get([...picked][0]); return s && s.members.length === picked.size && s.members.every(e => picked.has(e.rel)) ? s : null;
}
function dupPick(s) {
  picked.clear(); for (const e of s.members) picked.add(e.rel);
  showAll = true; pickAnchor = state.entries.indexOf(s.best);
  if (curEntry() === s.best) paintPicked(); else { paintPicked(); gotoIndex(state.entries.indexOf(s.best)); }
  dupShow();
}
/* What the side-by-side view adds while duplicates are looked for: a bar of actions, and each image's facts. */
function dupSelKey() { const s = dupPicked(); return dupOn() ? '\ndup:' + (s ? s.best.rel : '') + ':' + dup.key : ''; }
function dupDress(grid) {
  if (!dupOn()) return;
  const s = dupPicked();
  if (s) {
    const bar = document.createElement('div'); bar.id = 'dupBar';
    const extras = dup.sets.reduce((a, x) => a + x.members.length - 1, 0), others = s.members.length - 1;
    const btn = (id, label, cls, fn) => { const b = document.createElement('button'); b.id = id; b.textContent = label; if (cls) b.className = cls; b.title = TIPS[id] || ''; b.onclick = fn; bar.append(b); };
    const note = document.createElement('span'); note.className = 'note'; note.textContent = ltf('Set {i} · {kind}', { i: dup.sets.indexOf(s) + 1, kind: lt(DUP_KIND[s.kind]) }); bar.append(note);
    const grow = document.createElement('span'); grow.className = 'grow'; bar.append(grow);
    btn('bDupNot', lt('Not duplicates'), '', () => dupNot(s));
    btn('bDupAway', others === 1 ? lt('Put the other one away') : ltf('Put the other {n} away', { n: others }), 'primary', () => dupAway([s]));
    if (dup.sets.length > 1) btn('bDupAwayAll', ltf('Put all extras away ({n})', { n: extras }), '', () => dupAway(dup.sets));
    grid.prepend(bar);
  }
  for (const tile of grid.querySelectorAll('.tile')) {
    const e = tile._entry, f = dup.info.get(e.rel), set = dup.inSet.get(e.rel); if (!f) continue;
    const with_ = [e.has && e.has.tags ? lt('tags') : '', e.has && e.has.caption ? lt('caption') : '', e.hasMask ? lt('mask') : ''].filter(Boolean).join(', ') || lt('no tags, caption or mask');
    const facts = document.createElement('div'); facts.className = 'facts'; facts.textContent = `${f.w} × ${f.h} · ${dupSize(f.size)} · ${with_}`; tile.append(facts);
    if (!set || !s || set !== s) continue;
    const keep = document.createElement('button'); keep.className = 'keepBtn' + (set.best === e ? ' on' : ''); keep.textContent = set.best === e ? lt('Keep') : lt('Keep this one');
    keep.title = set.best === e ? lt('This one stays when the others of its set are put away.') : lt('Make this the one that stays.');
    keep.onclick = (ev) => { ev.stopPropagation(); dup.keep.set(set.id, e.rel); dup.key = ''; applyFilter(); const again = dup.inSet.get(e.rel); if (again) dupPick(again); };
    tile.append(keep);
  }
}
function dupSize(n) { return n >= 1048576 ? (n / 1048576).toFixed(2) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
function dupNot(s) {
  const infos = s.members.map(e => dup.info.get(e.rel)), add = [];
  for (let i = 0; i < infos.length; i++) for (let j = i + 1; j < infos.length; j++) if (infos[i].sha !== infos[j].sha) add.push(dupPair(infos[i], infos[j]));
  if (!add.length) { toast(lt('These are the same file, byte for byte, so they stay listed.')); return; }
  setSetting('dupOk', [...new Set((S.dupOk || []).concat(add))]); pickOnly(); toast(lt('Left out from now on. Settings can bring such sets back.'));
}
/* Move every image of the sets but the one to keep, with its mask and text files, into the duplicates folder. All
   or nothing, like cropping: each move is noted, and taken back in reverse if a later one fails. */
async function dupAway(sets) {
  const sub = dupSub(), going = sets.flatMap(s => s.members.filter(e => e !== s.best));
  if (!going.length) return;
  if (anyDirty()) { const a = await ask(lt('There are unsaved changes. They have to be saved first.'), [['save', lt('Save all and continue'), true], ['cancel', lt('Cancel')]]); if (a !== 'save') return; await saveAll(); if (anyDirty()) return; }
  const names = going.slice(0, 8).map(e => e.rel).join('\n') + (going.length > 8 ? '\n' + ltf('… and {n} more', { n: going.length - 8 }) : '');
  const q = ltn(going.length, 'Put this image away?', 'Put these {n} images away?') + `\n\n${names}\n\n` + ltf('Each is moved, with its mask, tags and caption, into the folder “{sub}” beside it. Nothing is deleted: move the files back by hand to have them listed again.', { sub });
  if (await ask(q, [['yes', going.length === 1 ? lt('Put it away') : ltf('Put {n} away', { n: going.length }), true], ['no', lt('Cancel')]]) !== 'yes') return;
  const keepRel = sets[0].best.rel;
  await withBusy(lt('Moving…'), async () => {
    const done = [], dirs = new Map();
    try {
      for (const e of going) {
        for (const lane of fileLanes()) {
          const k = dirOf(e) + '|' + lane, there = laneIn(sub, lane); if (!dirs.has(k)) dirs.set(k, { here: await cropFs.names(e, lane), taken: new Set((await cropFs.names(e, there)).map(n => n.toLowerCase())) });
          const d = dirs.get(k);
          for (const name of filesOf(e.stem, d.here, lane)) { const to = freeName(name, d.taken); d.taken.add(to.toLowerCase()); await cropFs.move(e, [lane, name], [there, to]); done.push([e, [lane, name], [there, to]]); }
        }
      }
    } catch (err) {
      let undone = true;
      for (const [e, from, to] of done.reverse()) { try { await cropFs.move(e, to, from); } catch (e2) { undone = false; console.error(e2); } }
      await loadListing(backend);
      await ask(ltf('The images could not be put away: {error}', { error: err.message || err }) + '\n\n' + (undone ? lt('Every step already taken has been taken back: the folder is as it was.') : ltf('Some steps could not be taken back. Look in “{sub}” for the files that were moved there.', { sub })), [['ok', lt('OK'), true]]);
      return;
    }
    for (const e of going) dup.info.delete(e.rel);
    dup.key = ''; await loadListing(backend);
    const i = state.entries.findIndex(x => x.rel === keepRel); if (i > 0) await gotoIndex(i);
    toast(ltn(going.length, '{n} image is in “{sub}”.', '{n} images are in “{sub}”.', { sub }));
  });
}
function dupForget() { dup.era++; dup.busy = false; dup.info.clear(); dup.keep.clear(); dup.key = ''; dup.sets = []; dup.inSet = new Map(); }
function wireDupes() {
  for (const b of document.querySelectorAll('#dupLevel button')) b.onclick = () => setSetting('dupLevel', b.dataset.v);
  $('bDupAgain').onclick = () => { dupForget(); applyFilter(); };
  $('bDupOkReset').onclick = () => { const n = (S.dupOk || []).length; setSetting('dupOk', []); toast(n ? lt('They are listed as duplicates again.') : lt('There were none.')); };
}
