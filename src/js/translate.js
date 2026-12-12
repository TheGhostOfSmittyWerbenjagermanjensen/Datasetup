// SPDX-License-Identifier: MIT
/* ============================================================ translations */
/* Two things. As a help in reading and finding: what a tag is called in another language, shown when the pointer
   rests on it and beside the suggestions while typing; typing in that language finds the tag. And as text for
   training models that take prompts in two languages: Bulk's "Translate…" writes the tags or captions of many
   images in another language, as a second file, a second line, or in place.

   The translations come from a dictionary (Japanese names for Danbooru's tags, fetched by the server when asked) or
   from the user's own language model, the one set up for captions, which is asked for each tag once: what it says
   is kept (tr.memo, in the browser's storage) per language. */
const tr = { dict: null, rev: null, info: null, memo: new Map(), busy: false, stop: false };
const TR_KEY = 'datasetup.translations';
function trOn() { return S.trFrom === 'ja' ? !!tr.dict : S.trFrom === 'llm'; }
function trLang() { return String(S.trLang || '').trim() || 'Simplified Chinese'; }
/* What is known for a tag now, without asking anyone: -> text or ''. */
function trOf(tag) {
  const k = normText(tag); if (!k) return '';
  if (S.trFrom === 'ja') { const n = tr.dict && tr.dict.get(k); return n ? n.join(', ') : ''; }
  if (S.trFrom === 'llm') return tr.memo.get(trLang().toLowerCase() + '\n' + k) || '';
  return '';
}
function trMemoSave() { try { const all = [...tr.memo]; localStorage.setItem(TR_KEY, JSON.stringify(all.slice(-20000))); } catch (e) {} }
async function trLoad() {
  if (S.trFrom === 'ja' && !tr.dict && MS) {
    try {
      const r = await fetch('/api/know/read?id=ja', { headers: { 'X-MS-Token': MS.token } });
      if (r.ok) { const d = new Map(), rev = new Map(), text = await r.text(); memNote('tr', text.length, () => !!tr.dict); for (const line of text.split('\n')) { const c = line.split('\t'); if (c.length < 2) continue; const k = normText(c[0]); d.set(k, c.slice(1)); for (const n of c.slice(1)) if (!rev.has(n)) rev.set(n, k); } tr.dict = d; tr.rev = rev; }
    } catch (e) {}
  }
  trShowSettings();
}
function trShowSettings() {
  const files = (tr.info && tr.info.files) || {}, need = S.trFrom === 'ja' && !tr.dict;
  $('trLangRow').style.display = S.trFrom === 'llm' ? '' : 'none';
  $('trState').textContent = S.trFrom === 'off' ? lt('Tags are not translated.')
    : S.trFrom === 'ja' ? (tr.dict ? ltf('In use: Japanese names for {n} tags.', { n: tr.dict.size.toLocaleString('en') }) : MS ? lt('The dictionary is not on this computer yet.') : lt('The dictionary is fetched by Datasetup’s server.'))
    : ltf('Your language model is asked, once for each tag, when you rest the pointer on Bulk’s “Translate…” or run it. {n} tags are known in {lang} so far.', { n: [...tr.memo.keys()].filter(k => k.startsWith(trLang().toLowerCase() + '\n')).length.toLocaleString('en'), lang: trLang() });
  $('bTrGet').style.display = MS && need ? '' : 'none'; $('bTrGet').textContent = ltf('Download the dictionary ({mb} MB)', { mb: ((files.ja || {}).mb || 6.9).toFixed(1) });
  $('bTrKnown').style.display = S.trFrom === 'llm' ? '' : 'none';
}
async function trGet() {
  if (!MS) return;
  if (await ask(lt('Download the dictionary of Japanese names for Danbooru’s tags (6.9 MB)? It comes from p1atdev’s dataset on Hugging Face (October 2024; the names were gathered and filled in by a language model, without review by a person), and is kept on this computer. Nothing about your images is sent.'), [['yes', lt('Download'), true], ['no', lt('Cancel')]]) !== 'yes') return;
  $('popSettings').hidden = false; secReveal('bTrGet');
  try { await withDownload(async () => { tr.info = await (await api('/api/know/get?id=ja', { method: 'POST' })).json(); await trLoad(); }); toast(lt('The dictionary is ready.')); } catch (e) { toast(e.message || String(e), true); }
}
/* One question to the user's language model, text only. */
async function trAsk(system, user, max) {
  const j = await (await api('/api/caption', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system, user, max_tokens: max, temperature: 0.2, think: 'off' }) })).json();
  return String(j.text || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}
/* Translations for tags, asking the model for those not known yet, some at a time. -> Map tag (as normText) -> text */
async function trTags(tags, lang, useDict, onStep) {
  const out = new Map(), todo = [], pre = lang.toLowerCase() + '\n';
  for (const t of new Set(tags.map(normText))) {
    const d = useDict && tr.dict && tr.dict.get(t); if (d) { out.set(t, d[0]); continue; }
    const m = tr.memo.get(pre + t); if (m) out.set(t, m); else todo.push(t);
  }
  for (let i = 0; i < todo.length && !tr.stop; i += 30) {
    const part = todo.slice(i, i + 30); if (onStep) onStep(i, todo.length);
    const text = await trAsk(`You translate short tags that describe images (the kind used on image boards) into ${lang}. Give the usual ${lang} word or short phrase for each. Keep names of people, characters and works as they are usually written in ${lang}. Answer with one line for each tag, in the same order, in the form "number. translation", and nothing else.`,
      part.map((t, k) => `${k + 1}. ${t}`).join('\n'), 60 + part.length * 24);
    for (const line of text.split('\n')) { const m = line.match(/^\s*(\d+)\s*[.)、：:]\s*(.+?)\s*$/); if (!m) continue; const t = part[+m[1] - 1]; if (t && !out.has(t)) { out.set(t, m[2]); tr.memo.set(pre + t, m[2]); } }
    trMemoSave();
  }
  return out;
}
async function trCaption(text, lang) {
  return trAsk(`You translate captions that describe images into ${lang}. Translate faithfully and completely, in natural ${lang}, keeping the order of what is described. Keep names and any word in quotation marks as they are. Answer with the translation only.`, text, Math.min(4000, 200 + text.length * 2));
}
/* The pointer rests on a tag: its translation as the box's tooltip. */
function trHover(e) {
  const ta = $('tagText'); if (!trOn() || linesOn()) { if (ta.dataset.tr) { ta.title = ''; delete ta.dataset.tr; } return; }
  const hit = tagRects().find(t => t.rects.some(q => e.clientX >= q.left - 2 && e.clientX <= q.right + 2 && e.clientY >= q.top && e.clientY <= q.bottom)), text = hit ? trOf(hit.text) : '';
  const tip = text ? hit.text + ' · ' + text : ''; if ((ta.dataset.tr || '') !== tip) { ta.title = tip; if (tip) ta.dataset.tr = tip; else delete ta.dataset.tr; }
}
/* For the suggestions while typing: tags whose name in the other language begins with, or holds, what was typed. */
function trFind(typed, most) {
  const out = []; if (S.trFrom !== 'ja' || !tr.rev || !/[^\u0000-ɏ]/.test(typed)) return out;
  const q = typed.trim(); for (const [name, tag] of tr.rev) { if (name.startsWith(q)) { out.push({ name: tag.replace(/ /g, '_'), kind: '', count: 0, via: name }); if (out.length >= most) return out; } }
  if (q.length >= 2) for (const [name, tag] of tr.rev) { if (!name.startsWith(q) && name.includes(q)) { out.push({ name: tag.replace(/ /g, '_'), kind: '', count: 0, via: name }); if (out.length >= most) break; } }
  return out;
}
/* ---- Bulk: write translations */
function trOpen() {
  if (!state.entries.length) { toast(lt('Open a folder first.'), true); return; }
  if (!MS) { toast(lt('Translating runs through Datasetup’s server.'), true); return; }
  closePops(); $('popTr').hidden = false; $('trInto').value = trLang(); trShow();
}
function trShow() {
  if ($('popTr').hidden) return;
  const cap = bulkIn === 'caption', n = bulkTargets().length, how = $('trHow').value;
  $('trWhat').textContent = cap ? ltn(n, 'The captions of {n} image (Bulk’s “Apply to” and “In”)', 'The captions of {n} images (Bulk’s “Apply to” and “In”)') : ltn(n, 'The tags of {n} image (Bulk’s “Apply to” and “In”)', 'The tags of {n} images (Bulk’s “Apply to” and “In”)');
  $('trHow').querySelector('option[value="line"]').disabled = !cap; if (!cap && how === 'line') $('trHow').value = 'file';
  $('trEndRow').style.display = $('trHow').value === 'file' ? '' : 'none';
  const lang = $('trInto').value.trim().toLowerCase(), code = { 'simplified chinese': 'zh', chinese: 'zh', 'traditional chinese': 'zh-tw', japanese: 'ja', '简体中文': 'zh', '中文': 'zh', '中国語': 'zh', '簡体字中国語': 'zh', '中国語（簡体字）': 'zh', '日本語': 'ja', '日语': 'ja', 'español': 'es', 'chino simplificado': 'zh', 'japonés': 'ja', '西班牙语': 'es', 'スペイン語': 'es', spanish: 'es', korean: 'ko', french: 'fr', german: 'de', english: 'en' }[lang] || lang.replace(/[^a-z0-9]+/g, '-').slice(0, 12) || 'xx';
  if (!$('trEnd').dataset.typed) $('trEnd').value = code;
  const ext = extOf(cap ? 'caption' : 'tags'), end = '.' + ($('trEnd').value.trim().replace(/^\.+/, '') || code) + ext;
  $('trDictRow').style.display = !cap && tr.dict ? '' : 'none';
  $('trNote').textContent = ($('trHow').value === 'file' ? (cap ? ltf('Each image gets a second file, name{end}, written at once; the caption file itself is not touched. A file of that name that is there already is replaced.', { end }) : ltf('Each image gets a second file, name{end}, written at once; the tags file itself is not touched. A file of that name that is there already is replaced.', { end }))
    : $('trHow').value === 'line' ? lt('The translation is added as a second line of the caption, for trainers that take one line at random. Nothing is written until you save, and Undo takes it back.')
    : lt('The translation takes the place of the text. Nothing is written until you save, and Undo takes it back.')) + ' ' + (!cap && tr.dict && $('trDict').checked ? lt('The translating is done by the language model set up for captions, for the tags the dictionary does not have.') : lt('The translating is done by the language model set up for captions.'));
}
async function trGo() {
  if (tr.busy) return;
  const cap = bulkIn === 'caption', kind = cap ? 'caption' : 'tags', lang = $('trInto').value.trim(), how = $('trHow').value, entries = bulkTargets();
  if (!lang) { toast(lt('Name the language to translate into.'), true); return; }
  const end = ($('trEnd').value.trim().replace(/^\.+/, '') || 'xx');
  if (how === 'file' && !/^[a-z0-9_-]{1,16}$/i.test(end)) { toast(lt('The ending can hold letters, digits, - and _ only.'), true); return; }
  setSetting('trLang', lang); tr.busy = true; tr.stop = false; $('popTr').hidden = true;
  const made = new Map(); let failed = null;
  await withBusy(lt('Translating…'), async () => {
    try {
      await loadAllTexts();
      const src = entries.map(e => { const t = texts.get(e.rel); return [e, t && t[kind].loaded ? t[kind].text : '']; }).filter(([, text]) => text.trim());
      if (!cap) {
        const all = src.flatMap(([, text]) => tagsOf(text)), map = await trTags(all, lang, $('trDict').checked && !!tr.dict, (i, n) => { $('busy').textContent = ltf('Translating: tag {i} of {n} not known yet', { i: i + 1, n }); });
        for (const [e, text] of src) made.set(e, joinTags(tagsOf(text).map(t => map.get(normText(t)) || t)));
      } else {
        let i = 0; for (const [e, text] of src) { $('busy').textContent = ltf('Translating: caption {i} of {n}', { i: ++i, n: src.length }); const first = how === 'line' ? text.split('\n')[0] : text; const out = await trCaption(first, lang); if (out) made.set(e, out); }
      }
      if (how === 'file') { const ext = '.' + end.toLowerCase() + extOf(kind); let n = 0; for (const [e, text] of made) { $('busy').textContent = ltf('Writing file {i} of {n}', { i: ++n, n: made.size }); await backend.writeText(e, ext, text, false); } }
    } catch (e) { failed = e; }
  });
  tr.busy = false; trShowSettings();
  if (failed) { await ask(ltf('The translating stopped: {error}', { error: failed.message || failed }) + '\n\n' + (how === 'file' && made.size ? lt('The files written before that are in the folder.') : lt('Nothing was changed.')), [['ok', lt('OK'), true]]); return; }
  if (!made.size) { toast(lt('There was nothing to translate.')); return; }
  if (how === 'file') { toast(ltn(made.size, 'Wrote {n} file ending in {end}.', 'Wrote {n} files ending in {end}.', { end: '.' + end.toLowerCase() + extOf(kind) })); return; }
  await applyBulk(ltf('Translate into {lang}', { lang }), [...made.keys()], kind, (text, e) => how === 'line' ? text.split('\n')[0].replace(/\s+$/, '') + '\n' + made.get(e) : made.get(e), false);
}
function wireTranslate() {
  try { for (const [k, v] of JSON.parse(localStorage.getItem(TR_KEY) || '[]')) tr.memo.set(k, v); } catch (e) {}
  $('bTrGet').onclick = trGet; $('bBulkTr').onclick = trOpen; $('bTrGo').onclick = trGo; $('bTrCancel').onclick = () => { $('popTr').hidden = true; };
  $('bTrKnown').onclick = async () => {
    if (!state.entries.length) { toast(lt('Open a folder first.'), true); return; }
    await loadAllTexts(); const all = state.entries.flatMap(e => { const t = texts.get(e.rel); return t && t.tags.loaded ? tagsOf(t.tags.text) : []; }), n = new Set(all.map(normText)).size;
    try { await withBusy(lt('Translating…'), async () => { await trTags(all, trLang(), false, (i, m) => { $('busy').textContent = ltf('Translating: tag {i} of {n} not known yet', { i: i + 1, n: m }); }); }); toast(ltf('This folder’s {n} tags are known in {lang} now.', { n, lang: trLang() })); } catch (e) { toast(e.message || String(e), true); }
    trShowSettings();
  };
  for (const id of ['trInto', 'trEnd']) $(id).addEventListener('input', (e) => { if (id === 'trEnd') $('trEnd').dataset.typed = '1'; trShow(); });
  $('trHow').onchange = trShow; $('trDict').onchange = trShow;
  $('tagText').addEventListener('mousemove', trHover);
  (async () => { if (MS) { try { tr.info = await samApi('/api/know'); } catch (e) {} } await trLoad(); })();
}
