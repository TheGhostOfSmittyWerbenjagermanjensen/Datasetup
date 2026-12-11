// SPDX-License-Identifier: MIT
/* ============================================================ the dataset overview */
/* The chart button above the image list opens one panel of counts for the open folder: what each image has, how
   large the images are against a training size, the shapes (buckets) a trainer would sort them into, the tags in
   use, and how long the texts are in tokens. It changes nothing. Its links switch filters on, four of which exist
   only for it and show in the row of switches while they are on: too small, an unusual shape, nearly empty text,
   a tag used only once.

   Image sizes are read once: through the server in one call, which reads each file's first bytes; in a folder the
   browser opened, from the start of each file here, or by decoding it when that does not tell. */
const ov = { sizes: new Map(), root: null, busy: false, era: 0, done: 0, total: 0 };
const OV_MP = 1024 * 1024;          // "1 MP" as trainers mean it: the area of 1024 x 1024
const OV_ODD = 2;
/* "Nearly empty": a tags file with fewer tags than this, a caption with fewer words. Both are settings. */
function ovThinTags() { return clamp(Math.round(+S.ovThinTags) || 0, 1, 999); }
function ovThinWords() { return clamp(Math.round(+S.ovThinWords) || 0, 1, 999); }
/* The training size as an area in pixels: a side squared, or megapixels. */
function ovArea() { return S.ovUnit === 'mp' ? Math.max(0.05, +S.ovMP || 1) * OV_MP : Math.pow(clamp(+S.ovSide || 1024, 64, 8192), 2); }
function ovSizeWords() { return S.ovUnit === 'mp' ? `${+(+S.ovMP || 1).toFixed(2)} MP` : `${clamp(+S.ovSide || 1024, 64, 8192)} px`; }
/* The shape a trainer would resize an image of w x h to: sides in steps of 64, the area no more than the training
   area, the proportions as near the image's as the steps allow. The rule kohya's scripts and others follow; each
   trainer differs in detail, so this is a guide. */
function ovBucket(w, h, area) {
  const side = Math.sqrt(area), lo = Math.max(64, Math.floor(side / 2 / 64) * 64), hi = Math.ceil(side * 2 / 64) * 64, want = Math.log(w / h);
  let best = null, bestD = Infinity;
  for (let bw = lo; bw <= hi; bw += 64) {
    const bh = Math.min(hi, Math.floor(area / bw / 64) * 64); if (bh < lo) continue;
    const d = Math.abs(Math.log(bw / bh) - want); if (d < bestD - 1e-9) { bestD = d; best = [bw, bh]; }
  }
  return best || [Math.round(side / 64) * 64, Math.round(side / 64) * 64];
}
/* The size a picture's first bytes give: PNG, GIF, BMP, WebP, JPEG. null when they do not say. */
function ovHeaderSize(u) {
  const v = new DataView(u.buffer, u.byteOffset, u.byteLength), n = u.length, s = (i, t) => { for (let k = 0; k < t.length; k++) if (u[i + k] !== t.charCodeAt(k)) return false; return true; };
  try {
    if (n > 24 && u[0] === 0x89 && s(1, 'PNG')) return [v.getUint32(16), v.getUint32(20)];
    if (n > 10 && s(0, 'GIF')) return [v.getUint16(6, true), v.getUint16(8, true)];
    if (n > 26 && s(0, 'BM')) return [v.getInt32(18, true), Math.abs(v.getInt32(22, true))];
    if (n > 30 && s(0, 'RIFF') && s(8, 'WEBP')) {
      if (s(12, 'VP8X')) return [(u[24] | u[25] << 8 | u[26] << 16) + 1, (u[27] | u[28] << 8 | u[29] << 16) + 1];
      if (s(12, 'VP8L')) { const b = v.getUint32(21, true); return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1]; }
      if (s(12, 'VP8 ')) return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff];
      return null;
    }
    if (n > 4 && u[0] === 0xff && u[1] === 0xd8) {
      let i = 2;
      while (i + 9 < n) {
        if (u[i] !== 0xff) { i++; continue; }
        const m = u[i + 1]; if (m === 0xff) { i++; continue; }
        if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [v.getUint16(i + 7), v.getUint16(i + 5)];
        i += 2 + v.getUint16(i + 2);
      }
    }
  } catch (e) {}
  return null;
}
async function ovGather() {
  if (ov.busy) return; ov.busy = true; const era = ++ov.era;
  if (folderKey() !== ov.root) { ov.sizes.clear(); ov.root = folderKey(); }
  const todo = state.entries.filter(e => !ov.sizes.has(e.rel)); ov.done = 0; ov.total = todo.length;
  try {
    if (backend.kind === 'http' && todo.length) {
      const j = await (await api('/api/sizes?sub=' + (S.subfolders ? 1 : 0) + '&skip=' + encodeURIComponent(skipDirs().join('|')))).json();
      for (const e of todo) { const g = j.sizes[e.rel]; if (g && g[0] > 0) { ov.sizes.set(e.rel, { w: g[0], h: g[1], bytes: g[2], t: g[3] || 0 }); ov.done++; } }
    }
    for (const e of state.entries) {                       // what the first bytes did not tell: decode the picture
      if (era !== ov.era) return; if (ov.sizes.has(e.rel)) continue;
      try {
        const blob = await backend.readImage(e); let wh = ovHeaderSize(new Uint8Array(await blob.slice(0, 262144).arrayBuffer()));
        if (!wh || !(wh[0] > 0 && wh[1] > 0)) { const bmp = await bitmap(blob); wh = [bmp.width, bmp.height]; bmp.close(); }
        ov.sizes.set(e.rel, { w: wh[0], h: wh[1], bytes: blob.size, t: blob.lastModified || 0 });
      } catch (err) { ov.sizes.set(e.rel, { w: 0, h: 0, bytes: 0 }); }
      if (++ov.done % 10 === 0) ovRender();
    }
  } catch (err) { console.error(err); }
  finally { if (era === ov.era) ov.busy = false; }
  ovRender(); if (ovFilterOn()) applyFilter();
}
function ovSizesKnown() { return folderKey() === ov.root && state.entries.every(e => ov.sizes.has(e.rel)); }
/* ---- what the four filters ask of an image */
function ovSmall(e) { const g = ov.sizes.get(e.rel); return !!g && g.w > 0 && g.w * g.h < ovArea() / 2; }
function ovThin(e) {
  const t = texts.get(e.rel); if (!t) return false;
  const tg = t.tags, cp = t.caption;
  return (tg.loaded && (tg.exists || tg.text) && tagsOf(tg.text).length < ovThinTags()) || (cp.loaded && (cp.exists || cp.text) && (cp.text.trim() ? cp.text.trim().split(/\s+/).length : 0) < ovThinWords());
}
let ovMemo = null;
/* Counted once for a state of the folder: the shapes, and the tags used by one image only. */
function ovCounts() {
  const key = [state.entries.length, ov.sizes.size, ovArea(), allTextsState, bulkUndo.length, ov.era].join('|');
  if (ovMemo && ovMemo.key === key) return ovMemo;
  const area = ovArea(), shapes = new Map(), shapeOf = new Map();
  for (const e of state.entries) { const g = ov.sizes.get(e.rel); if (!g || !g.w) continue; const b = ovBucket(g.w, g.h, area), k = b[0] + ' × ' + b[1]; shapeOf.set(e.rel, k); shapes.set(k, (shapes.get(k) || 0) + 1); }
  const tags = tagCounts(state.entries), once = new Set(); for (const o of tags.values()) if (o.n === 1) once.add(o.key);
  return (ovMemo = { key, shapes, shapeOf, tags, once });
}
function ovOdd(e) { const c = ovCounts(), k = c.shapeOf.get(e.rel); return !!k && c.shapes.get(k) <= OV_ODD; }
function ovRare(e) { const t = texts.get(e.rel); if (!t || !t.tags.loaded) return false; const once = ovCounts().once; return tagsOf(t.tags.text).some(x => once.has(normText(x))); }
function ovFilterOn() { return ['small', 'odd', 'thin', 'rare'].some(k => filtOn(k)); }
/* Called by the list's filter: can the filters that are on be answered yet? Starts what is missing. */
function ovReady() {
  if ((filtOn('small') || filtOn('odd')) && !ovSizesKnown()) { if (!ov.busy) setTimeout(ovGather, 0); return false; }
  if ((filtOn('thin') || filtOn('rare')) && allTextsState !== 2) { loadAllTexts().then(() => { if (allTextsState === 2 && ovFilterOn()) applyFilter(); }); return false; }
  ovMemo = null; return true;
}
/* ---- the panel */
function ovOpen() {
  if (!backend || !state.entries.length) { toast(lt('Open a folder first.'), true); return; }
  const open = $('popOverview').hidden; closePops(); if (!open) return;
  $('popOverview').hidden = false;
  ovMemo = null;
  if (!ovSizesKnown()) ovGather();
  if (allTextsState !== 2) loadAllTexts().then(ovRender);
  if (tokKind() && !tok[tokKind()]) tokFetch(tokKind());
  ovRender();
}
function ovGo(filters, masksWs) { $('popOverview').hidden = true; if (masksWs && ws !== 'masks') setWorkspace('masks'); if (!masksWs && ws !== 'tags') setWorkspace('tags'); setFilters(filters); }
function ovRender() {
  const pop = $('popOverview'); if (!pop || pop.hidden) return;
  const n = state.entries.length, c = (f) => state.entries.filter(f).length, el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };
  const body = $('ovBody'); body.textContent = '';
  const subs = new Set(state.entries.map(e => dirOf(e)).filter(Boolean)).size, known = ovSizesKnown(), textsIn = allTextsState === 2;
  let bytes = 0; for (const g of ov.sizes.values()) bytes += g.bytes || 0;
  $('ovTitle').textContent = (MS && MS.folder ? MS.folder.split(/[\\/]/).filter(Boolean).pop() : state.dir ? state.dir.name : '') || lt('This folder');
  $('ovSub').textContent = ltn(n, '{n} image', '{n} images') + (subs ? ' · ' + ltn(subs, '{n} sub-folder', '{n} sub-folders') : '') + (known && bytes ? ` · ${bytes >= 1073741824 ? (bytes / 1073741824).toFixed(1) + ' GB' : Math.max(1, Math.round(bytes / 1048576)) + ' MB'}` : '');
  const section = (title, full) => { const s = el('div', 'ovsec' + (full ? ' full' : '')); s.append(el('h3', '', title)); body.append(s); return s; };
  const link = (text, fn, tip) => { const a = el('button', 'ovlink', text); a.onclick = fn; if (tip) a.title = tip; return a; };
  const rows = (sec, list) => {                            // [label or element, count, class]: bars to one scale
    const max = Math.max(1, ...list.map(r => r[1])), grid = el('div', 'ovrows');
    for (const [label, count, cls] of list) { const l = el('span', 'l'); l.append(label); const t = el('div', 'track'), f = el('div', 'fill' + (cls ? ' ' + cls : '')); f.style.width = (count ? Math.max(1.5, count / max * 100) : 0) + '%'; t.append(f); grid.append(l, t, el('span', 'n', String(count))); }
    sec.append(grid);
  };
  const note = (sec, text) => { const d = el('div', 'note', text); sec.append(d); return d; };
  // what each image has
  { const s = section(lt('What each image has'), true), tiles = el('div', 'ovtiles');
    const tile = (count, label, fn, tip, warn) => { const t = el(fn && count ? 'button' : 'div', 'ovtile' + (fn && count ? ' link' : '') + (warn && count ? ' warn' : '')); t.append(el('b', '', String(count)), el('span', '', label)); if (fn && count) { t.onclick = fn; t.title = tip; } tiles.append(t); };
    tile(n, lt('images'));
    tile(c(e => !(e.has && e.has.tags)), lt('no tags file'), () => ovGo(['notags']), lt('List them.'));
    tile(c(e => !(e.has && e.has.caption)), lt('no caption file'), () => ovGo(['nocap']), lt('List them.'));
    tile(c(e => !e.hasMask), lt('no mask'), () => ovGo(['nomask'], true), lt('List them, in the Masks workspace.'));
    tile(textsIn ? c(ovThin) : '…', lt('nearly empty text'), textsIn ? () => ovGo(['thin']) : null, ltf('List the images whose tags file holds fewer than {tags} tags, or whose caption fewer than {words} words. An emptied file is among them.', { tags: ovThinTags(), words: ovThinWords() }), true);
    tile(c(entryDirty), lt('unsaved'), () => ovGo(['dirty']), lt('List them.'), true);
    s.append(tiles); }
  // image size and shapes
  const area = ovArea();
  { const s = section(lt('Image size'));
    if (!known) note(s, ov.busy ? ltf('Reading the images’ sizes: {done} of {total}…', { done: ov.done, total: ov.total }) : lt('Reading the images’ sizes…'));
    else {
      const sized = state.entries.map(e => ov.sizes.get(e.rel)).filter(g => g && g.w), big = sized.filter(g => g.w * g.h >= area).length, tiny = sized.filter(g => g.w * g.h < area / 2).length, mid = sized.length - big - tiny;
      rows(s, [[lt('Large enough'), big, ''], [lt('A little small'), mid, 'warn'], [tiny ? link(lt('Much too small'), () => ovGo(['small']), lt('List them.')) : lt('Much too small'), tiny, 'bad']]);
      if (sized.length) { const by = sized.slice().sort((a, b) => a.w * a.h - b.w * b.h), lo = by[0], hi = by[by.length - 1]; note(s, ltf('Smallest: {sw} × {sh}. Largest: {lw} × {lh}. “A little small” has fewer pixels than the training size ({size}); “much too small” fewer than half.', { sw: lo.w, sh: lo.h, lw: hi.w, lh: hi.h, size: ovSizeWords() }) + (sized.length < n ? ' ' + ltf('{n} could not be read.', { n: n - sized.length }) : '')); }
    } }
  { const s = section(ltf('Shapes at {size}', { size: ovSizeWords() }));
    if (!known) note(s, '…');
    else {
      const list = [...ovCounts().shapes.entries()].sort((a, b) => b[1] - a[1]), top = list.slice(0, 6), rest = list.slice(6), odd = list.filter(x => x[1] <= OV_ODD);
      const label = (k) => { const [w, h] = k.split(' × ').map(Number); return w === h ? ltf('{shape} square', { shape: k }) : k; };
      const r = top.map(([k, v]) => [label(k), v, v <= OV_ODD ? 'warn' : '']);
      if (rest.length) r.push([ltn(rest.length, '{n} more shape', '{n} more shapes'), rest.reduce((a, x) => a + x[1], 0), 'warn']);
      rows(s, r);
      const d = note(s, lt('The shape a trainer would resize each image to: sides in steps of 64, the area no more than the training size. Trainers differ in detail, so take the counts as a guide.') + ' ');
      if (odd.length) d.append(link(ltn(odd.reduce((a, x) => a + x[1], 0), '{n} image is in a shape with only one or two', '{n} images are in a shape with only one or two'), () => ovGo(['odd']), lt('List them.')), lt('.'));
    } }
  // tags
  { const s = section(lt('Tags'));
    if (!textsIn) note(s, lt('Reading the text files…'));
    else {
      const cnt = ovCounts(), all = [...cnt.tags.values()].sort((a, b) => b.n - a.n), withTags = c(e => { const t = texts.get(e.rel); return t && tagsOf(t.tags.text).length > 0; }), total = all.reduce((a, o) => a + o.n, 0);
      if (!all.length) note(s, lt('No image has tags yet.'));
      else {
        const box = el('div', 'ovtags'); for (const o of all.slice(0, 14)) { const t = el('span', 'ovtag', o.label + ' '); t.append(el('i', '', String(o.n))); box.append(t); }
        if (all.length > 14) box.append(el('span', 'ovtag more', `+${all.length - 14}`));
        s.append(box);
        const d = note(s, ltn(all.length, '{n} different tag', '{n} different tags') + ' · ' + ltf('{n} on average per image', { n: withTags ? Math.round(total / withTags) : 0 }) + (cnt.once.size ? ' · ' : ''));
        if (cnt.once.size) d.append(link(ltf('{n} used only once', { n: cnt.once.size }), () => ovGo(['rare']), lt('List the images that have a tag no other image has, which is where a misspelt tag shows.')));
      }
    } }
  // tokens
  { const k = tokKind(), s = section(lt('Length in tokens') + (k ? ` (${k === 'clip' ? 'CLIP' : 'T5'})` : ''));
    if (!k) note(s, MS ? lt('Token counting is switched off in Settings.') : lt('Tokens are counted through Datasetup’s server.'));
    else if (!tok[k] || !textsIn) note(s, k === 't5' && tok.asked.t5 && !tok.t5 ? lt('T5’s vocabulary is not downloaded yet: Settings offers it.') : lt('Counting…'));
    else {
      const max = tokLimit(), steps = k === 'clip' ? [75, 150, 225] : [128, 256, 512], bins = [0, 0, 0, 0]; let over = 0;
      for (const e of state.entries) { const t = texts.get(e.rel); if (!t) continue; const m = Math.max(...['tags', 'caption'].map(kind => t[kind].loaded && t[kind].text ? tokCount(t[kind].text) : 0)); bins[m <= steps[0] ? 0 : m <= steps[1] ? 1 : m <= steps[2] ? 2 : 3]++; if (max > 0 && m > max) over++; }
      rows(s, [[ltf('Up to {n}', { n: steps[0] }), bins[0], ''], [ltf('{a} to {b}', { a: steps[0] + 1, b: steps[1] }), bins[1], ''], [ltf('{a} to {b}', { a: steps[1] + 1, b: steps[2] }), bins[2], ''], [ltf('Over {n}', { n: steps[2] }), bins[3], 'warn']]);
      const d = note(s, lt('The longer of each image’s tags and caption.') + ' ');
      if (over) d.append(link(ltn(over, '{n} is over the {max} set in Settings', '{n} are over the {max} set in Settings', { max }), () => ovGo(['long']), lt('List them.')), lt('.'));
    } }
}
function ovShowSize() { $('ovSideRow').style.display = S.ovUnit === 'mp' ? 'none' : ''; $('ovMPRow').style.display = S.ovUnit === 'mp' ? '' : 'none'; }
function wireOverview() { $('bOverview').onclick = ovOpen; $('bOvClose').onclick = () => { $('popOverview').hidden = true; }; ovShowSize(); }
