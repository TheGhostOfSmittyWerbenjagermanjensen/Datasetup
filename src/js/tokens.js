// SPDX-License-Identifier: MIT
/* ============================================================ counting tokens */
/* How many tokens a text is to the text encoder of the model being trained: CLIP's (Stable Diffusion 1.5, SDXL and
   the models built on them) or T5's (Flux, SD3 and others). The counting is done here in the page; the server only
   hands over the vocabulary: CLIP's merge table, which comes with the SAM engine, or T5's pieces, which are
   downloaded on request. Without the server there is no vocabulary and so no count. Both counts leave out the
   start and end markers that a trainer adds. Written from the published descriptions of the two methods (byte-pair
   encoding as CLIP uses it; SentencePiece's unigram model as T5 uses it), not from either project's code. */
const tok = { clip: null, t5: null, asked: {}, have: { clip: false, t5: false } };

/* ---- CLIP: byte-pair encoding. Text is lower-cased and cut into words, numbers one digit at a time, and runs of
   other signs; each is turned into its UTF-8 bytes and joined pair by pair, in the order of the merge table. */
const CLIP_SPLIT = /<\|startoftext\|>|<\|endoftext\|>|'s|'t|'re|'ve|'m|'ll|'d|\p{L}+|\p{N}|[^\s\p{L}\p{N}]+/gu;
function clipBytes() {                     // the printable stand-in for each byte, as the merge table writes them
  const keep = []; for (const [a, b] of [[33, 126], [161, 172], [174, 255]]) for (let i = a; i <= b; i++) keep.push(i);
  const out = new Array(256); let n = 0;
  for (let b = 0; b < 256; b++) out[b] = String.fromCodePoint(keep.includes(b) ? b : 256 + n++);
  return out;
}
function clipLoad(text) {
  const rank = new Map(), lines = text.split('\n');
  for (let i = 1; i < lines.length && rank.size < 49152 - 256 - 2; i++) { const l = lines[i].trim(); if (l) rank.set(l, rank.size); }
  return { rank, bytes: clipBytes(), memo: new Map(), enc: new TextEncoder() };
}
function clipWord(T, word) {
  if (T.memo.has(word)) return T.memo.get(word);
  if (word === '<|startoftext|>' || word === '<|endoftext|>') return 1;
  let parts = [...T.enc.encode(word)].map(b => T.bytes[b]); parts[parts.length - 1] += '</w>';
  while (parts.length > 1) {
    let best = Infinity, at = -1;
    for (let i = 0; i < parts.length - 1; i++) { const r = T.rank.get(parts[i] + ' ' + parts[i + 1]); if (r !== undefined && r < best) { best = r; at = i; } }
    if (at < 0) break;
    const a = parts[at], b = parts[at + 1], next = [];
    for (let i = 0; i < parts.length; i++) { if (i < parts.length - 1 && parts[i] === a && parts[i + 1] === b) { next.push(a + b); i++; } else next.push(parts[i]); }
    parts = next;
  }
  if (T.memo.size > 20000) T.memo.clear();
  T.memo.set(word, parts.length); return parts.length;
}
function clipCount(T, text) {
  let n = 0; for (const m of String(text).normalize('NFC').replace(/\s+/g, ' ').toLowerCase().matchAll(CLIP_SPLIT)) n += clipWord(T, m[0]);
  return n;
}

/* Where in `text` each further run of 75 tokens begins: the places a trainer that joins runs cuts the text. A run
   may begin inside a long word; the place given is then the start of that word. Nothing when the words found in
   the text as it stands do not add up to the count (a rare text that normalising changes). */
function clipRuns(T, text) {
  const out = []; let n = 0;
  for (const m of String(text).matchAll(new RegExp(CLIP_SPLIT.source, 'giu'))) {
    const k = clipWord(T, m[0].normalize('NFC').toLowerCase());
    if (n > 0 && Math.floor((n + k - 1) / 75) > Math.floor((n - 1) / 75)) out.push(m.index);
    n += k;
  }
  return n === clipCount(T, text) ? out : [];
}
function tokRuns(text) { return tokKind() === 'clip' && tok.clip ? clipRuns(tok.clip, text) : []; }

/* ---- T5: a unigram model. Every piece of the vocabulary has a score; the text (spaces written as "▁") is cut into
   the pieces whose scores add up highest. A character no piece covers counts as unknown, and unknowns in a row
   count as one. */
function t5Load(text) {
  const score = new Map(); let min = 0, longest = 1;
  for (const line of text.split('\n')) { const i = line.lastIndexOf('\t'); if (i < 1) continue; const p = line.slice(0, i), s = parseFloat(line.slice(i + 1)); score.set(p, s); if (s < min) min = s; const len = [...p].length; if (len > longest) longest = len; }
  return { score, unk: min - 10, longest };
}
function t5Count(T, text) {
  const clean = String(text).normalize('NFKC').replace(/[\u0000-\u0008\u000e-\u001f\u007f]/g, '').replace(/[\s​-‏]+/g, ' ').trim();
  if (!clean) return 0;
  const ch = [...('▁' + clean.replace(/ /g, '▁'))], n = ch.length;
  const best = new Float64Array(n + 1).fill(-Infinity), from = new Int32Array(n + 1), isUnk = new Uint8Array(n + 1); best[0] = 0;
  for (let i = 0; i < n; i++) {
    if (best[i] === -Infinity) continue;
    let piece = '', single = false;
    for (let j = i; j < n && j - i < T.longest; j++) {
      piece += ch[j]; const s = T.score.get(piece);
      if (s !== undefined) { if (j === i) single = true; if (best[i] + s > best[j + 1]) { best[j + 1] = best[i] + s; from[j + 1] = i; isUnk[j + 1] = 0; } }
    }
    if (!single && best[i] + T.unk > best[i + 1]) { best[i + 1] = best[i] + T.unk; from[i + 1] = i; isUnk[i + 1] = 1; }
  }
  let count = 0, lastUnk = false;
  for (let j = n; j > 0; j = from[j]) { if (!(isUnk[j] && lastUnk)) count++; lastUnk = !!isUnk[j]; }
  return count;
}

/* ---- in the page */
function tokKind() { return MS && (S.tokKind === 'clip' || S.tokKind === 't5') ? S.tokKind : ''; }
/* The count of `text` with the tokenizer in use, or null while there is none (switched off, no server, not fetched
   yet). Asking for one that is not loaded starts loading it; the info lines are drawn again when it arrives. */
function tokCount(text) {
  const k = tokKind(); if (!k) return null;
  if (!tok[k]) { tokFetch(k); return null; }
  return k === 'clip' ? clipCount(tok.clip, text) : t5Count(tok.t5, text);
}
async function tokFetch(k) {
  if (tok.asked[k]) return; tok.asked[k] = true;
  try {
    const r = await fetch('/api/tokens?kind=' + k, { headers: { 'X-MS-Token': MS.token } });
    if (r.ok) { const text = await r.text(); tok[k] = k === 'clip' ? clipLoad(text) : t5Load(text); tok.have[k] = true; memNote('tok:' + k, text.length, () => !!tok[k]); }
  } catch (e) { tok.asked[k] = false; }
  tokShow(); renderBacks(); textInfo('tags'); textInfo('caption'); if (tokLongOn()) applyFilter();
}
/* ---- the list's filter "Over the token limit" */
function tokLimit() { return S.tokKind === 'clip' ? S.tokMaxClip : S.tokMaxT5; }
function tokLongOn() { return filtOn('long'); }
/* Which of an image's two texts count above the limit, unsaved edits included: { tags: n, caption: n } with 0 for
   one that is within it; null when neither is over. Counts are kept with the text they were made for. */
function tokOver(e) {
  const k = tokKind(), max = tokLimit(), t = texts.get(e.rel); if (!k || !tok[k] || !(max > 0) || !t) return null;
  const out = {}; let any = false;
  for (const kind in TEXT_KINDS) {
    const T = t[kind]; if (!T.loaded) { out[kind] = 0; continue; }
    if (!T.tokMemo || T.tokMemo[0] !== k || T.tokMemo[1] !== T.text) T.tokMemo = [k, T.text, T.text ? tokCount(T.text) : 0];
    out[kind] = T.tokMemo[2] > max ? T.tokMemo[2] : 0; if (out[kind]) any = true;
  }
  return any ? out : null;
}
/* Called by the list's filter while that choice is made: can it be answered yet? Starts what is missing. */
let tokSaid = false, tokAgain = 0;
function tokLongReady() {
  const k = tokKind(); if (!k) return false;
  if (!tok[k]) { tokFetch(k); if (k === 't5' && tok.asked.t5 && !tokSaid) { tokSaid = true; setTimeout(() => { if (!tok.t5 && tokLongOn()) toast(lt('T5’s vocabulary is not on this computer yet. Settings offers to download it.'), true); }, 600); } return false; }
  if (allTextsState !== 2) { loadAllTexts().then(() => { if (allTextsState === 2 && tokLongOn()) applyFilter(); }); return false; }
  return true;
}
/* After an edit: the count on the row at once, and the list a moment later, so that an image trimmed to within the
   limit leaves it. */
function tokEdited(e) { if (!tokLongOn()) return; clearTimeout(tokAgain); tokAgain = setTimeout(() => { if (tokLongOn()) applyFilter(); }, 500); }
/* " · 31 tokens", and the limit when it is passed. */
function tokNote(text) {
  const n = tokCount(text); if (n === null) return '';
  const clip = S.tokKind === 'clip', max = clip ? S.tokMaxClip : S.tokMaxT5, over = max > 0 && n > max;
  const runs = clip && n > 75 ? Math.ceil(n / 75) : 0, of = max > 0 ? Math.ceil(max / 75) : 0;      // CLIP reads 75 at a time
  const count = ltn(n, '{n} token', '{n} tokens');
  const shown = over ? ltf('{count} (over {max})', { count, max }) : runs ? (of >= runs ? ltf('{count} · {runs} of {of} runs', { count, runs, of }) : ltf('{count} · {runs} runs', { count, runs })) : count;
  const tip = (clip ? lt('CLIP tokens, without the start and end markers a trainer adds.') : lt('T5 tokens, without the start and end markers a trainer adds.')) + (runs ? ' ' + lt('CLIP reads 75 tokens at a time; a trainer that joins runs cuts the text where the orange marks are.') : '') + (over ? ' ' + ltf('More than the {max} set in Settings.', { max }) : '');
  return ` · <span class="tok${over ? ' over' : ''}" title="${tip.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">${shown}</span>`;
}
function tokShow() {
  const k = S.tokKind, row = (id, on) => { const el = $(id); if (el) el.style.display = on ? '' : 'none'; };
  row('tokMaxClipRow', k === 'clip'); row('tokMaxT5Row', k === 't5');
  const note = $('tokState'); if (!note) return;
  const need = MS && k === 't5' && tok.asked.t5 && !tok.t5;
  $('bTokGet').style.display = $('bTokGet').parentElement.style.display = need ? '' : 'none';
  note.textContent = !MS ? lt('Tokens are counted through Datasetup’s server, which hands the page the vocabulary. Opened as a file, the page shows no count.')
    : k === 'clip' && tok.asked.clip && !tok.clip ? lt('CLIP’s vocabulary was not found: it is in the folder sam_engine/clip_tokenizer, beside the server.')
    : need ? lt('T5’s vocabulary is not on this computer yet. It is one file of 0.8 MB, from Google’s T5 v1.1 on Hugging Face (Apache License 2.0).') : '';
  note.style.display = note.textContent ? '' : 'none'; optHints();
}
async function tokGet() {
  try { await withDownload(async () => { await api('/api/tokens/get', { method: 'POST' }); tok.asked.t5 = false; await tokFetch('t5'); }); }
  catch (e) { toast(e.message || String(e), true); }
}
function wireTokens() { $('bTokGet').onclick = tokGet; tokShow(); if (tokKind()) tokFetch(tokKind()); }
if (typeof module !== 'undefined') module.exports = { clipLoad, clipCount, clipRuns, t5Load, t5Count };
