// SPDX-License-Identifier: MIT
/* ============================================================ Danbooru's tag names and e621's */
/* The two sites name many things alike and some differently ("thighhighs" there, "thigh highs" here). Bulk's
   "Convert tag names…" renames a dataset's tags from one site's names to the other's. What it goes by:
     1. the user's own pairs (S.convMine), which win;
     2. the two autocomplete lists, each with its tags' other names: a tag converts when its name, or one of its
        other names on its own site, is a tag or another name of a tag on the other site.
   A tag that is the same on both, or that nothing is known about, stays. Every change is shown first, with the
   number of images it is in, and can be unticked. */
const conv = { lists: new Map(), rows: [], dir: 'd2e' };
/* A list as two maps: name -> row number, and other name -> row number (the most used tag wins a shared one). */
function convIndex(list) {
  const name = new Map(), other = new Map();
  list.names.forEach((n, i) => name.set(normText(n), i));
  list.names.forEach((n, i) => { for (const a of list.alias[i].split(',')) { const k = normText(a); if (!k || name.has(k)) continue; const was = other.get(k); if (was === undefined || list.counts[i] > list.counts[was]) other.set(k, i); } });
  return { list, name, other };
}
/* The user's pairs, one a line: "a = b" both ways, "a > b, c" only from Danbooru to e621, "a < b" only the other
   way; the Danbooru side is on the left. -> Map from -> [to, …] for the direction asked. */
function convMine(dir) {
  const out = new Map();
  for (const line of String(S.convMine || '').split('\n')) {
    const m = line.match(/^\s*([^#=<>][^=<>]*?)\s*([=<>])\s*(.+?)\s*$/); if (!m) continue;
    const left = tagsOf(m[1]).map(normText), right = tagsOf(m[3]).map(normText); if (!left.length || !right.length) continue;
    if (dir === 'd2e' && m[2] !== '<' && left.length === 1) out.set(left[0], right);
    if (dir === 'e2d' && m[2] !== '>' && right.length === 1) out.set(right[0], left);
  }
  return out;
}
/* What `tag` is called on the other site: -> { to: [names], sure } or null when it stays as it is. It is sure
   when the other site itself lists this tag's name among a tag's other names (its own rule for that name), or when
   each site lists the other's name; found only through this site's other names, it is a guess: those are often
   wider or narrower words, not the same thing. */
function convOne(tag, from, to, mine) {
  const k = normText(tag);
  if (mine.has(k)) { const t = mine.get(k); return t.length === 1 && t[0] === k ? null : { to: t, sure: true, mine: true }; }
  if (to.name.has(k)) return null;                                            // the same there
  const row = from.name.has(k) ? from.name.get(k) : from.other.get(k), main = row === undefined ? k : normText(from.list.names[row]);
  if (main !== k && to.name.has(main)) return { to: [main], sure: true };      // an old name here, for a tag that is the same there
  const names = (list, r) => [normText(list.names[r]), ...list.alias[r].split(',').map(normText).filter(Boolean)];
  const known = row === undefined ? [k] : names(from.list, row);
  for (const n of [k, main]) { const r = to.other.get(n); if (r !== undefined) return { to: [normText(to.list.names[r])], sure: true }; }
  let best = -1, mutual = false;
  for (const n of known) {
    const r = to.name.has(n) ? to.name.get(n) : to.other.get(n); if (r === undefined) continue;
    const back = names(to.list, r).some(x => x === k || x === main);
    if (best < 0 || (back && !mutual) || (back === mutual && to.list.counts[r] > to.list.counts[best])) { best = r; mutual = back; }
  }
  if (best < 0) return null;
  const n = normText(to.list.names[best]); return n === k ? null : { to: [n], sure: mutual };
}
async function convLists() {
  for (const id of ['danbooru', 'e621']) {
    if (conv.lists.get(id)) continue;
    const have = tcLists.get(id);
    if (have) { conv.lists.set(id, convIndex(have)); continue; }
    if (!MS) continue;
    try { const r = await fetch('/api/taglist?' + new URLSearchParams({ id }), { headers: { 'X-MS-Token': MS.token } }); if (r.ok) { const text = await r.text(); conv.lists.set(id, convIndex(parseTagList(text, id))); memNote('conv:' + id, text.length, () => !!conv.lists.get(id)); } } catch (e) {}
  }
  return ['danbooru', 'e621'].filter(id => !conv.lists.get(id));
}
async function convOpen() {
  if (!state.entries.length) { toast(lt('Open a folder first.'), true); return; }
  let missing = await convLists();
  if (missing.length) {
    if (!MS) { await ask(lt('Converting goes by the two sites’ tag lists, which Datasetup’s server fetches. Start Datasetup with its server to use it.'), [['ok', lt('OK'), true]]); return; }
    const mb = missing.reduce((a, id) => a + (((tcInfo && tcInfo.lists) || {})[id] || {}).mb || 0, 0);
    if (await ask(lt('Converting goes by Danbooru’s and e621’s tag lists, the ones autocomplete uses.') + ' ' + (missing.length > 1 ? lt('Neither is on this computer yet.') : missing[0] === 'e621' ? lt('e621’s is not on this computer yet.') : lt('Danbooru’s is not on this computer yet.')) + ' ' + (missing.length > 1 ? (mb ? ltf('Download them ({mb} MB) from DraconicDragon’s archive on GitHub?', { mb: mb.toFixed(1) }) : lt('Download them from DraconicDragon’s archive on GitHub?')) : (mb ? ltf('Download it ({mb} MB) from DraconicDragon’s archive on GitHub?', { mb: mb.toFixed(1) }) : lt('Download it from DraconicDragon’s archive on GitHub?'))) + ' ' + lt('Nothing about your images is sent.'), [['yes', lt('Download'), true], ['no', lt('Cancel')]]) !== 'yes') return;
    try { await withDownload(async () => { for (const id of missing) tcInfo = await (await api('/api/taglist/get?id=' + id, { method: 'POST' })).json(); }); } catch (e) { toast(e.message || String(e), true); return; }
    tcShowSettings(); missing = await convLists(); if (missing.length) { toast(lt('The lists could not be read.'), true); return; }
  }
  await loadAllTexts();
  closePops(); $('popConvert').hidden = false; $('convDir').value = conv.dir; $('convFind').value = ''; convBuild();
}
/* The table: every tag of the images in Bulk's scope that would get another name. */
function convBuild() {
  conv.dir = $('convDir').value;
  const d = conv.lists.get('danbooru'), e = conv.lists.get('e621'), from = conv.dir === 'd2e' ? d : e, to = conv.dir === 'd2e' ? e : d, mine = convMine(conv.dir);
  const count = new Map(), entries = bulkTargets(); let stay = 0;
  for (const en of entries) { const t = texts.get(en.rel); if (!t || !t.tags.loaded) continue; for (const tag of new Set(tagsOf(t.tags.text).map(normText))) count.set(tag, (count.get(tag) || 0) + 1); }
  const was = new Map(conv.rows.map(r => [r.from, r.on]));
  conv.rows = [];
  for (const [tag, n] of count) { const t = convOne(tag, from, to, mine); if (t) conv.rows.push({ from: tag, to: t.to, n, sure: t.sure, on: was.has(tag) ? was.get(tag) : t.sure, mine: !!t.mine }); else if (!to.name.has(tag)) stay++; }
  conv.rows.sort((a, b) => b.n - a.n || a.from.localeCompare(b.from)); conv.stay = stay; conv.images = entries.length;
  convShow();
}
function convShow() {
  const q = normText($('convFind').value), body = $('convRows'); body.textContent = '';
  for (const r of conv.rows) {
    if (q && !r.from.includes(q) && !r.to.join(', ').includes(q)) continue;
    const tr = document.createElement('tr'), td = () => { const c = document.createElement('td'); tr.append(c); return c; };
    const box = document.createElement('input'); box.type = 'checkbox'; box.checked = r.on; box.setAttribute('aria-label', ltf('Convert {tag}', { tag: r.from })); box.onchange = () => { r.on = box.checked; convCount(); }; td().append(box);
    td().textContent = r.from; const cell = td(); cell.textContent = r.to.join(', '); if (r.mine || !r.sure) { const s = document.createElement('span'); s.className = 'note'; s.textContent = ' ' + (r.mine ? lt('(your list)') : lt('(a guess)')); if (!r.mine) s.title = lt('Found only through another name this tag has on its own site. Such names are often wider or narrower words, so it is not ticked until you tick it.'); cell.append(s); }
    const n = td(); n.textContent = r.n; n.className = 'n'; body.append(tr);
  }
  convCount();
}
function convCount() {
  const on = conv.rows.filter(r => r.on), rows = conv.rows.length, v = { on: on.length, images: conv.images };
  $('convNote').textContent = !rows ? (bulkScope === 'all' ? lt('No tag of all images has another name on the other site.') : bulkScope === 'filtered' ? lt('No tag of the images the list shows has another name on the other site.') : lt('No tag of the selected images has another name on the other site.')) + (conv.stay ? ' ' + ltn(conv.stay, '{n} tag is not known there and stays.', '{n} tags are not known there and stay.') : '')
    : (bulkScope === 'all' ? ltn(rows, '{on} of {n} tag will be renamed in all images ({images}).', '{on} of {n} tags will be renamed in all images ({images}).', v) : bulkScope === 'filtered' ? ltn(rows, '{on} of {n} tag will be renamed in the images the list shows ({images}).', '{on} of {n} tags will be renamed in the images the list shows ({images}).', v) : ltn(rows, '{on} of {n} tag will be renamed in the selected images ({images}).', '{on} of {n} tags will be renamed in the selected images ({images}).', v)) + (conv.rows.some(r => !r.sure) ? ' ' + lt('Guesses are not ticked to begin with.') : '') + (conv.stay ? ' ' + ltn(conv.stay, '{n} other tag is not known on the other site and stays as it is.', '{n} other tags are not known on the other site and stay as they are.') : '');
  $('bConvGo').disabled = !on.length; $('bConvGo').textContent = on.length ? ltn(on.length, 'Convert {n} tag', 'Convert {n} tags') : lt('Convert');
}
async function convGo() {
  const map = new Map(conv.rows.filter(r => r.on).map(r => [r.from, r.to])); if (!map.size) return;
  const fn = (text) => {
    const list = tagsOf(text), out = [], have = new Set(); let changed = false;
    for (const t of list) { const to = map.get(normText(t)); for (const x of to || [t]) { const k = normText(x); if (have.has(k)) { changed = true; continue; } have.add(k); out.push(x); } if (to) changed = true; }
    return changed ? joinTags(out) : text;
  };
  $('popConvert').hidden = true;
  await applyBulk(conv.dir === 'd2e' ? lt('Convert to e621’s names') : lt('Convert to Danbooru’s names'), bulkTargets(), 'tags', fn, false);
}
function wireConvert() {
  $('bBulkConvert').onclick = convOpen; $('convDir').onchange = () => { conv.rows = []; convBuild(); }; $('convFind').addEventListener('input', convShow);
  $('bConvAll').onclick = () => { for (const r of conv.rows) r.on = true; convShow(); }; $('bConvNone').onclick = () => { for (const r of conv.rows) r.on = false; convShow(); };
  $('bConvGo').onclick = convGo; $('bConvCancel').onclick = () => { $('popConvert').hidden = true; };
}
