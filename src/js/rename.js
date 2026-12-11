// SPDX-License-Identifier: MIT
/* ============================================================ rename and number */
/* "Rename and number…" in the menu on Save all gives the listed images (or the chosen ones) one name and a running
   number, in the order of the list: meadow_001.jpg, meadow_002.png… Everything that belongs to an image goes with
   it: its tags, caption and mask, and its files in the folders of backups and of crop originals. It is all or
   nothing, like cropping: each move is noted and taken back in reverse if a later one fails. The old names are kept
   (in the browser's storage for this page), so that the last renaming can be undone from the same menu. */
const ren = { busy: false };
const REN_KEY = 'datasetup.renamed';
function renWho() { const some = picked.size > 1 && $('renWho').value === 'picked'; return state.entries.filter(e => some ? picked.has(e.rel) : !e.hide); }
function renNameOk(s) { return /^[^\\/:*?"<>|\u0000-\u001f]{0,80}$/.test(s) && !/^[ .]/.test(s) && s.trim() === s; }
/* -> [{ e, stem }] for the images that get another name. Each folder counts by itself unless S.renOne. */
function renPlan(list, name, start, digits) {
  const next = new Map(), per = new Map(), out = [];
  for (const e of list) { const k = S.renOne ? '' : dirOf(e); per.set(k, (per.get(k) || 0) + 1); }
  for (const e of list) {
    const k = S.renOne ? '' : dirOf(e), n = next.has(k) ? next.get(k) : start; next.set(k, n + 1);
    const width = Math.max(digits, String(start + per.get(k) - 1).length), stem = (name ? name + '_' : '') + String(n).padStart(width, '0');
    if (stem !== e.stem) out.push({ e, stem });
  }
  return out;
}
/* Every file to move for a plan: -> [{ e, place, from, to }], or throws with what stands in the way. */
async function renMoves(plan) {
  const bases = [...new Set(['', bakSub(), cropSub()])].filter((b, i) => !i || b), cache = new Map(), moves = [], claims = [];
  const names = async (e, place) => { const k = dirOf(e) + '|' + place; if (!cache.has(k)) cache.set(k, await cropFs.names(e, place)); return cache.get(k); };
  for (const { e, stem } of plan) for (const base of bases) for (const lane of fileLanes()) {
    const place = base ? laneIn(base, lane) : lane;
    for (const from of filesOf(e.stem, await names(e, place), lane)) moves.push({ e, place, from, to: stem + from.slice(e.stem.length), key: dirOf(e) + '|' + place });
    for (const n of filesOf(stem, await names(e, place), lane)) claims.push({ key: dirOf(e) + '|' + place, name: n, place });      // a file that would count as the renamed image's
  }
  const groups = new Map(); for (const m of moves) { if (!groups.has(m.key)) groups.set(m.key, []); groups.get(m.key).push(m); }
  for (const [key, g] of groups) {
    const here = new Set(cache.get(key).map(n => n.toLowerCase())), src = new Set(), dst = new Set();
    for (const m of g) { const f = m.from.toLowerCase(); if (src.has(f)) throw new Error(ltf('Two images here share the name {name}, and so share files. Rename one of them by hand first.', { name: splitExt(m.from)[0] })); src.add(f); }
    for (const m of g) {
      const t = m.to.toLowerCase();
      if (dst.has(t)) throw new Error(ltf('Two files would be named {name}.', { name: m.to })); dst.add(t);
      if (here.has(t) && !src.has(t)) throw new Error(m.place ? ltf('{name} is already there (in {place}), and is not one of the images being renamed. Choose another name or number to start at.', { name: m.to, place: m.place }) : ltf('{name} is already there, and is not one of the images being renamed. Choose another name or number to start at.', { name: m.to }));
      if (src.has(t)) m.via = true;                           // its new name is still in use: go by way of a spare name
    }
    if (g.some(m => m.via)) for (const m of g) m.via = true;
    g.src = src;
  }
  for (const c of claims) if (!(groups.get(c.key) && groups.get(c.key).src.has(c.name.toLowerCase()))) throw new Error(c.place ? ltf('{name} is already there (in {place}), and is not one of the images being renamed: it would pass for a renamed image’s own file. Choose another name or number to start at.', { name: c.name, place: c.place }) : ltf('{name} is already there, and is not one of the images being renamed: it would pass for a renamed image’s own file. Choose another name or number to start at.', { name: c.name }));
  return moves;
}
/* Carry out a plan. -> whether it was done. */
async function renRun(plan, what) {
  let moves; try { moves = await renMoves(plan); } catch (err) { await ask(ltf('Nothing was renamed: {error}', { error: err.message || err }), [['ok', lt('OK'), true]]); return false; }
  const stemOf = new Map(plan.map(p => [p.e.rel, p.stem])), i0 = state.cur, cur = curEntry(), curRel = cur ? cur.rel : '';
  let ok = true; const back = what !== 'Renaming:';          // which of the two tasks this is, for what is shown meanwhile
  const prog = (n) => back ? ltf('Putting the names back: {n} of {total} files', { n, total: moves.length }) : ltf('Renaming: {n} of {total} files', { n, total: moves.length });
  await withBusy(lt(what), async () => {
    const done = [], step = async (m, from, to) => { await cropFs.move(m.e, [m.place, from], [m.place, to]); done.push([m, from, to]); };
    try {
      let n = 0; const spare = (m, i) => '~ren' + i + '~' + m.from;
      for (const [i, m] of moves.entries()) { if (m.via) await step(m, m.from, spare(m, i)); if (++n % 20 === 0) { $('busy').textContent = prog(n); await nextFrame(); } }
      for (const [i, m] of moves.entries()) { await step(m, m.via ? spare(m, i) : m.from, m.to); if (++n % 20 === 0) { $('busy').textContent = prog(Math.min(n, moves.length)); await nextFrame(); } }
    } catch (err) {
      let undone = true;
      for (const [m, from, to] of done.reverse()) { try { await cropFs.move(m.e, [m.place, to], [m.place, from]); } catch (e2) { undone = false; console.error(e2); } }
      await loadListing(backend); ok = false;
      await ask(ltf('The renaming stopped: {error}', { error: err.message || err }) + '\n\n' + (undone ? lt('Every step already taken has been taken back: the folder is as it was.') : lt('Some steps could not be taken back. Files whose names begin with “~ren” are files caught half way; the rest of each name is the name they had.')), [['ok', lt('OK'), true]]);
      return;
    }
    for (const { e, stem } of plan) rekeyHere(e.rel, dirOf(e) + stem + e.name.slice(e.stem.length));
    dupForget(); ov.sizes.clear(); picked.clear();
    await loadListing(backend);
    const now = curRel && stemOf.has(curRel) ? dirOf(cur) + stemOf.get(curRel) + cur.name.slice(cur.stem.length) : curRel;
    let i = state.entries.findIndex(x => x.rel === now); if (i < 0) i = Math.min(Math.max(i0, 0), state.entries.length - 1);
    if (i > 0) await gotoIndex(i);
  });
  return ok;
}
function renLast() { try { const r = JSON.parse(localStorage.getItem(REN_KEY) || 'null'); return r && r.folder === folderKey() && Array.isArray(r.pairs) && r.pairs.length ? r : null; } catch (e) { return null; } }
function renShow() {
  if ($('popRename').hidden) return;
  const some = picked.size > 1, sel = $('renWho'), shown = state.entries.filter(e => !e.hide).length;
  sel.querySelector('option[value="listed"]').textContent = shown === state.entries.length ? ltf('All {n} images', { n: shown }) : ltf('The {n} images the filter shows', { n: shown });
  sel.querySelector('option[value="picked"]').textContent = ltf('The {n} chosen images', { n: picked.size }); sel.querySelector('option[value="picked"]').hidden = !some;
  if (!some) sel.value = 'listed';
  const name = $('renName').value.trim(), start = Math.max(0, Math.floor(+$('renStart').value || 0)), digits = clamp(Math.floor(+S.renDigits || 3), 1, 8), list = renWho();
  const good = renNameOk(name); let plan = good ? renPlan(list, name, start, digits) : [];
  const asMask = !maskLane() && plan.some(p => p.stem.toLowerCase().endsWith(maskSuffix().toLowerCase()));   // such a name would be read as a mask's
  if (asMask) plan = [];
  const line = (p) => { const a = document.createElement('div'), b = document.createElement('b'); a.textContent = p.e.rel + ' → '; b.textContent = dirOf(p.e) + p.stem + p.e.name.slice(p.e.stem.length); a.append(b); return a; };
  const box = $('renList'); box.textContent = '';
  if (!good) box.textContent = lt('A name cannot hold \\ / : * ? " < > | or begin with a dot or a space.');
  else if (asMask) box.textContent = ltf('These names would end in “{suffix}”, which is how mask files are told apart. Choose another name.', { suffix: maskSuffix() });
  else if (!plan.length) box.textContent = list.length ? lt('These images have these names already.') : lt('No image to rename.');
  else { for (const p of plan.slice(0, 4)) box.append(line(p)); if (plan.length > 5) { const d = document.createElement('div'); d.textContent = ltf('… {n} more', { n: plan.length - 5 }); box.append(d); } if (plan.length > 4) box.append(line(plan[plan.length - 1])); }
  const deep = list.some(e => e.rel.includes('/'));
  $('renNote').textContent = (deep ? (S.renOne ? lt('The numbers run on through the sub-folders.') : lt('Each sub-folder is numbered by itself.')) + ' ' + lt('Settings can change that.') + ' ' : '') + lt('Tags, captions, masks and backups keep to their images. “Undo the last renaming” in the same menu puts the old names back.');
  $('bRenGo').disabled = !plan.length; $('bRenGo').textContent = plan.length ? ltn(plan.length, 'Rename {n} image', 'Rename {n} images') : lt('Rename');
  ren.plan = plan;
}
function renOpen() {
  exMenu(false);
  if (!backend || !state.entries.length) { toast(lt('Open a folder first.'), true); return; }
  closePops(); $('popRename').hidden = false; $('renName').value = S.renName || ''; $('renStart').value = 1; $('renWho').value = picked.size > 1 ? 'picked' : 'listed';
  renShow(); $('renName').focus();
}
async function renSaved() {
  if (!anyDirty()) return true;
  const a = await ask(lt('There are unsaved changes. They have to be saved first.'), [['save', lt('Save all and go on'), true], ['cancel', lt('Cancel')]]);
  if (a !== 'save') return false; await saveAll(); return !anyDirty();
}
async function renGo() {
  if (ren.busy) return; renShow(); const plan = ren.plan || [];
  if (!plan.length) return;
  ren.busy = true;
  try {
    if (!(await renSaved())) return;
    const pairs = plan.map(p => [p.e.rel, dirOf(p.e) + p.stem + p.e.name.slice(p.e.stem.length)]);
    setSetting('renName', $('renName').value.trim()); $('popRename').hidden = true;
    if (!(await renRun(plan, ltx('Renaming:')))) return;
    try { localStorage.setItem(REN_KEY, JSON.stringify({ folder: folderKey(), when: Date.now(), pairs })); } catch (e) { toast(ltn(plan.length, 'Renamed {n} image.', 'Renamed {n} images.') + ' ' + lt('The old names could not be kept, so this cannot be undone from the menu.'), true); return; }
    toast(ltn(plan.length, 'Renamed {n} image.', 'Renamed {n} images.') + ' ' + lt('“Undo the last renaming” is in the menu on Save all.'));
  } finally { ren.busy = false; }
}
async function renUndo() {
  exMenu(false); const last = renLast(); if (!last || ren.busy) return;
  const byRel = new Map(state.entries.map(e => [e.rel, e])), plan = [];
  for (const [was, now] of last.pairs) { const e = byRel.get(now); if (e) plan.push({ e, stem: splitExt(was.slice(was.lastIndexOf('/') + 1))[0] }); }
  const gone = last.pairs.length - plan.length;
  if (!plan.length) { await ask(lt('None of the renamed images is in the list any more (sub-folders or a filter of the list may be why), so there is nothing to put back.'), [['ok', lt('OK'), true]]); return; }
  const a = await ask(ltn(plan.length, 'Give the image renamed on {when} its old name back?', 'Give the {n} images renamed on {when} their old names back?', { when: new Date(last.when).toLocaleString() }) + `\n\n${plan[0].e.rel} → ${dirOf(plan[0].e)}${plan[0].stem}${plan[0].e.name.slice(plan[0].e.stem.length)}` + (plan.length > 1 ? '\n' + ltf('… and {n} more', { n: plan.length - 1 }) : '') + (gone ? '\n\n' + ltn(gone, '{n} of them is not in the list now and stays as it is.', '{n} of them are not in the list now and stay as they are.') : ''), [['yes', lt('Put the old names back'), true], ['no', lt('Cancel')]]);
  if (a !== 'yes') return;
  ren.busy = true;
  try {
    if (!(await renSaved())) return;
    if (!(await renRun(plan, ltx('Putting the names back:')))) return;
    try { localStorage.removeItem(REN_KEY); } catch (e) {}
    toast(ltn(plan.length, '{n} image has its old name again.', '{n} images have their old names again.'));
  } finally { ren.busy = false; }
}
function wireRename() {
  $('bRename').onclick = renOpen; $('bRenUndo').onclick = renUndo;
  $('bSaveMore').addEventListener('click', () => { $('bRenUndo').hidden = !renLast(); });
  for (const id of ['renName', 'renStart']) $(id).addEventListener('input', renShow);
  $('renWho').onchange = renShow; $('bRenGo').onclick = renGo; $('bRenCancel').onclick = () => { $('popRename').hidden = true; };
}
