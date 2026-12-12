// SPDX-License-Identifier: MIT
/* ============================================================ tag implications */
/* On the sites the tags come from, some tags imply others: "cat ears" implies "animal ears", a character implies
   the series it is from. A model learns the narrower tag well enough by itself, so the implied one beside it is
   usually not wanted in training: it is underlined (dotted) like a redundant tag, with the same menu, and Bulk can
   remove such tags, or add the implied ones that are missing, for those who train the other way.

   The lists are Danbooru's and e621's, fetched by the server when asked, or a file of the user's own. A list is
   read into imp.map (tag -> the tags it implies directly); impOf follows the chain. */
const imp = { map: new Map(), memo: new Map(), files: new Map(), info: null, own: null };
function impWanted() { return S.impList === 'both' ? ['imp-danbooru', 'imp-e621'] : S.impList === 'danbooru' ? ['imp-danbooru'] : S.impList === 'e621' ? ['imp-e621'] : S.impList === 'file' ? ['file'] : []; }
function impActive() { return imp.map.size > 0 && S.impList !== 'off'; }
/* Pairs out of any of the forms such a list comes in: the sites' own CSV (columns antecedent_name, consequent_name
   and status, of which only "active" counts), a JSON object { tag: [implied, …] }, or lines "tag -> implied",
   "tag => implied", "tag<TAB>implied" or "tag,implied". */
function impParse(text) {
  const out = [], t = String(text).replace(/^﻿/, '');
  if (/^\s*\{/.test(t)) { try { const j = JSON.parse(t); for (const k in j) for (const v of [].concat(j[k])) out.push([k, String(v)]); return out; } catch (e) {} }
  const lines = t.split(/\r?\n/), head = lines[0].split(','), a = head.indexOf('antecedent_name'), b = head.indexOf('consequent_name'), st = head.indexOf('status');
  if (a >= 0 && b >= 0) {                                   // a real CSV: a field in quotes may hold commas and line ends
    let row = [], cur = '', quoted = false, first = true;
    const end = () => { row.push(cur); cur = ''; if (!first && row.length === head.length && (st < 0 || row[st] === 'active')) out.push([row[a], row[b]]); first = false; row = []; };
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (quoted) { if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else quoted = false; } else cur += ch; }
      else if (ch === '"') quoted = true; else if (ch === ',') { row.push(cur); cur = ''; } else if (ch === '\n') end(); else if (ch !== '\r') cur += ch;
    }
    if (cur || row.length) end();
    return out;
  }
  for (const line of lines) { const m = line.match(/^\s*(.+?)\s*(?:->|=>|\t|,)\s*(.+?)\s*$/); if (m && m[1][0] !== '#') out.push([m[1], m[2]]); }
  return out;
}
function impBuild() {
  imp.map = new Map(); imp.memo = new Map();
  for (const id of impWanted()) for (const [x, y] of imp.files.get(id) || []) {
    const k = normText(x), v = normText(y); if (!k || !v || k === v) continue;
    if (!imp.map.has(k)) imp.map.set(k, new Set()); imp.map.get(k).add(v);
  }
  renderBack('tags'); impShowMiss(); impShowSettings();
}
/* Everything a tag implies, however many steps away. */
function impOf(tag) {
  const k = normText(tag); let all = imp.memo.get(k);
  if (!all) {
    all = new Set(); const todo = [k];
    while (todo.length) { const n = imp.map.get(todo.pop()); if (n) for (const v of n) if (v !== k && !all.has(v)) { all.add(v); todo.push(v); } }
    if (imp.memo.size > 50000) imp.memo.clear(); imp.memo.set(k, all);
  }
  return all;
}
/* For the tags of one image: -> for each, the number of the tag that implies it, or -1. */
function impMarks(tags) {
  const out = tags.map(() => -1); if (!impActive()) return out;
  const norm = tags.map(normText), at = new Map(norm.map((t, i) => [t, i]));
  for (let j = 0; j < norm.length; j++) for (const v of impOf(norm[j])) { const i = at.get(v); if (i !== undefined && i !== j && out[i] < 0) out[i] = j; }
  return out;
}
/* The implied tags an image does not have, in the order found. */
function impMissing(tags) {
  if (!impActive()) return [];
  const have = new Set(tags.map(normText)), out = [];
  for (const t of tags) for (const v of impOf(t)) if (!have.has(v)) { have.add(v); out.push(v); }
  return out;
}
async function impLoad() {
  for (const id of impWanted()) {
    if (id === 'file') { if (!MS) { imp.files.set('file', imp.own); continue; } imp.files.delete('file'); if (!String(S.impFile).trim()) continue; }
    else if (imp.files.get(id)) continue;
    if (!MS) { imp.files.set(id, null); continue; }
    try {
      const r = await fetch('/api/know/read?' + new URLSearchParams(id === 'file' ? { path: S.impFile } : { id }), { headers: { 'X-MS-Token': MS.token } });
      if (!r.ok) { imp.files.set(id, null); if (id === 'file' && r.status !== 404) toast(ltf('Your list of implications could not be read: {error}', { error: (await r.text()).slice(0, 200) }), true); }
      else { const text = await r.text(); imp.files.set(id, impParse(text)); memNote('imp:' + id, text.length, () => !!imp.files.get(id)); }
    } catch (e) { imp.files.set(id, null); }
  }
  impBuild();
}
function impShowSettings() {
  const want = impWanted(), files = (imp.info && imp.info.files) || {}, missing = want.filter(id => id !== 'file' && !imp.files.get(id));
  $('impFileRow').style.display = S.impList === 'file' ? '' : 'none';
  const n = imp.map.size.toLocaleString('en');
  $('impState').textContent = S.impList === 'off' ? lt('Implied tags are not marked.')
    : S.impList === 'file' ? (imp.files.get('file') ? ltf('Your list is in use: {n} tags imply others.', { n }) : MS ? (String(S.impFile).trim() ? lt('That file could not be read, or holds no implications.') : lt('Choose your file.')) : lt('Choose your file; it is kept until this page closes.'))
    : !MS ? lt('The lists are fetched by Datasetup’s server. Opened as a file, use a file of your own.')
    : missing.length ? (missing.length < want.length ? lt('One of the two lists is not on this computer yet.') : want.length > 1 ? lt('The lists are not on this computer yet.') : lt('The list is not on this computer yet.'))
    : ltf('In use: {n} tags imply others.', { n });
  $('bImpGet').style.display = MS && missing.length ? '' : 'none';
  const mb = missing.reduce((a, id) => a + ((files[id] || {}).mb || 0), 0).toFixed(1);
  $('bImpGet').textContent = missing.length > 1 ? ltf('Download the lists ({mb} MB)', { mb }) : ltf('Download the list ({mb} MB)', { mb });
  for (const id of ['bBulkImplied', 'bBulkImplyAdd']) $(id).disabled = !impActive();
}
async function impGet() {
  const missing = impWanted().filter(id => id !== 'file' && !imp.files.get(id)); if (!MS || !missing.length) return;
  const both = missing.length > 1, e6 = missing[0] === 'imp-e621';
  const what = both ? lt('Download Danbooru’s and e621’s lists of tag implications?') : e6 ? lt('Download e621’s list of tag implications?') : lt('Download Danbooru’s list of tag implications?');
  const from = both ? lt('They come from the deepghs collection on Hugging Face (Danbooru, June 2024) and DraconicDragon’s archive on GitHub (e621’s export of May 2025), and are kept on this computer.') : e6 ? lt('It comes from DraconicDragon’s archive on GitHub (e621’s export of May 2025), and is kept on this computer.') : lt('It comes from the deepghs collection on Hugging Face (Danbooru, June 2024), and is kept on this computer.');
  if (await ask(what + ' ' + from + ' ' + lt('Nothing about your images is sent.'), [['yes', lt('Download'), true], ['no', lt('Cancel')]]) !== 'yes') return;
  $('popSettings').hidden = false; secReveal('bImpGet');
  try { await withDownload(async () => { for (const id of missing) imp.info = await (await api('/api/know/get?id=' + id, { method: 'POST' })).json(); await impLoad(); }); toast(lt('The list of implications is ready.')); }
  catch (e) { toast(e.message || String(e), true); }
}
/* Under the Tags box, when asked for: the implied tags this image does not have, each a click away. */
function impShowMiss() {
  const box = $('impMissBox'), e = curEntry(), T = e && texts.get(e.rel);
  const miss = S.impMiss && ws === 'tags' && T && T.tags.loaded && !$('tagText').readOnly ? impMissing(tagsOf(T.tags.text)) : [];
  box.hidden = !miss.length; box.textContent = ''; if (!miss.length) return;
  const lead = document.createElement('span'); lead.textContent = lt('Implied, not here:'); box.append(lead);
  for (const m of miss.slice(0, 12)) { const b = document.createElement('button'); b.textContent = '+ ' + m; b.title = ltf('Add “{tag}” to this image’s tags.', { tag: m }); b.onclick = () => setTagText(joinTags(tagsOf(texts.get(curEntry().rel).tags.text).concat(m))); box.append(b); }
  if (miss.length > 12) { const more = document.createElement('span'); more.textContent = ltf('and {n} more', { n: miss.length - 12 }); box.append(more); }
}
function wireImplies() {
  $('bImpGet').onclick = impGet;
  $('bImpFile').onclick = async () => { if (!MS) { $('impFilePick').click(); return; } try { const j = await samApi('/api/pick?what=knowfile&start=', 'POST'); if (j.path) setSetting('impFile', j.path); else if (j.unavailable) toast(lt('No file window could be shown here. Type or paste the path instead.')); } catch (e) { toast(e.message || String(e), true); } };
  $('impFilePick').onchange = async () => { const f = $('impFilePick').files[0]; if (!f) return; const text = await f.text(); imp.own = impParse(text); memNote('imp:own', text.length, () => !!imp.own); await impLoad(); toast(lt('Your list is in use until this page closes.')); };
  (async () => { if (MS) { try { imp.info = await samApi('/api/know'); } catch (e) {} } await impLoad(); })();
}
