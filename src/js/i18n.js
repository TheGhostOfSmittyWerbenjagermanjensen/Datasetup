// SPDX-License-Identifier: MIT
/* ============================================================ the interface in other languages */
/* The page is written in English. Another language is a file beside it, lang/<code>.js, loaded when chosen (so
   the page stays one file for English and small for everyone). The file gives a translation for each English text
   of the page ("text") and for each description shown when the pointer rests on a control ("tips").

   What is translated: everything written in the page itself (labels, buttons, headings, notes, choices, hints in
   empty boxes) and the descriptions. Text that parts of the program make as they go is English until it goes
   through lt(), which is the next step. A text is replaced only while it is still what was last put there, so that
   something the program has since written is never overwritten. */
const I18N = { code: 'en', text: null, tips: null, nodes: [], names: { en: 'English', es: 'Español', ja: '日本語', zh: '简体中文' } };
/* What a text was made from, for the texts made last: so that one kept for later (the name of a step in Bulk's
   undo list) can be said again in the language of that later time. */
const langMade = new Map();
function langNote(r, again) { if (langMade.size > 600) langMade.delete(langMade.keys().next().value); langMade.set(r, again); return r; }
/* -> a function that says `text` again in the language then chosen, or null if it was not made by lt, ltf or ltn. */
function langAgain(text) { return langMade.get(text) || null; }
function langFind(s) { return (I18N.text && I18N.text[s]) || s; }
function lt(s) { return langNote(langFind(s), () => lt(s)); }
/* A text with places to fill: ltf('Renamed {n} images.', { n }). The English text, braces and all, is what is looked up. */
function ltf(s, v) {
  const fill = (vals) => langFind(s).replace(/\{(\w+)\}/g, (m, k) => (vals && k in vals ? vals[k] : m));
  const parts = {}; if (v) for (const k in v) parts[k] = (typeof v[k] === 'string' && langMade.get(v[k])) || v[k];       // a filled-in phrase that was itself made here
  return langNote(fill(v), () => { const now = {}; for (const k in parts) now[k] = typeof parts[k] === 'function' ? parts[k]() : parts[k]; return langNote(fill(now), langMade.get(fill(now)) || (() => fill(now))); });
}
/* One of two texts by a number, as English needs: ltn(n, '{n} image', '{n} images'). Each is looked up by itself, so
   a language with other rules for numbers translates both as it needs; {n} is the number. */
function ltn(n, one, many, v) { return ltf(n === 1 ? one : many, Object.assign({ n }, v)); }
/* Marks a text kept in a table for the list of texts to translate; the place that shows it calls lt(). */
function ltx(s) { return s; }
function tipText(key, en) { return (I18N.tips && I18N.tips[key]) || en; }
function langWanted() {
  const s = S.lang; if (s && s !== 'auto') return I18N.names[s] ? s : 'en';
  const n = String(navigator.language || 'en').toLowerCase(); return n.startsWith('es') ? 'es' : n.startsWith('ja') ? 'ja' : n.startsWith('zh') ? 'zh' : 'en';
}
/* Every text of the page as it is written, found once, before anything is added to it. */
(function langCollect() {
  const INLINE = new Set(['B', 'I', 'CODE', 'BR', 'KBD', 'EM', 'STRONG', 'U']), SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'svg', 'SVG', 'CANVAS']);
  const letters = /[A-Za-z]{2}|[A-Za-z] & [A-Za-z]/, tidy = (s) => s.replace(/\s+/g, ' ').trim();
  const walk = (el) => {
    if (SKIP.has(el.tagName) || el.hasAttribute('data-notr')) return;
    for (const a of ['placeholder', 'aria-label', 'title', 'data-name']) { const v = el.getAttribute(a); if (v && letters.test(v)) I18N.nodes.push({ el, attr: a, en: v, shown: v }); }
    const kids = [...el.childNodes], els = kids.filter(k => k.nodeType === 1);
    if (!els.length || els.every(k => INLINE.has(k.tagName) && !k.id && !k.attributes.length)) {
      const html = tidy(el.innerHTML); if (html && letters.test(el.textContent)) I18N.nodes.push({ el, html: true, en: html, shown: html });
      return;
    }
    for (const k of kids) {
      if (k.nodeType === 3) { const s = tidy(k.nodeValue); if (s && letters.test(s)) I18N.nodes.push({ node: k, en: s, shown: s }); }
      else if (k.nodeType === 1) walk(k);
    }
  };
  walk(document.body);
})();
function langRead(n) { const tidy = (s) => s.replace(/\s+/g, ' ').trim(); return n.attr ? n.el.getAttribute(n.attr) || '' : n.html ? tidy(n.el.innerHTML) : tidy(n.node.nodeValue); }
function langApply() {
  for (const n of I18N.nodes) {
    if (langRead(n) !== n.shown) continue;                 // the program has written something else there since
    const now = lt(n.en); if (now === n.shown) continue;
    if (n.attr) n.el.setAttribute(n.attr, now); else if (n.html) n.el.innerHTML = now; else n.node.nodeValue = n.node.nodeValue.replace(/\S[\s\S]*\S|\S/, now);
    n.shown = n.attr ? now : langRead(n);
  }
  document.documentElement.lang = I18N.code === 'zh' ? 'zh-Hans' : I18N.code;
  if (typeof applyTips === 'function') applyTips();
  if (typeof secRelabel === 'function') secRelabel();
  langRefresh();
  if (typeof fitHeader === 'function') fitHeader();                    // the words in the top bar are of another length now
}
/* The parts of the page that the program writes itself are written again, now in the language chosen: each of
   these draws one of them from what is known, and none changes anything else. */
const LANG_REDRAW = ['emptyHowSet', 'updateUi', 'showPanels', 'showTexts', 'renderHl', 'renderLines', 'paintPicked', 'filterCount', 'kindOptions', 'sortShow', 'lassoHint', 'setClipState', 'tokShow',
  'renderKeys', 'refreshKeyHints', 'showWheelKeys', 'renderWheelEditor', 'impShowSettings', 'impShowMiss', 'tcShowSettings', 'trShowSettings', 'trShow', 'renShow', 'bakShow', 'maskShow', 'ovRender', 'dupArrange',
  'cropShow', 'inpShow', 'exApply', 'exShapeShow'];      // the set-up panels of SAM, the tagger and the captioner draw from the server's answer, the next time they ask
function langRefresh() {
  I18N.errors = [];
  const call = (name, ...a) => { try { const f = window[name]; if (typeof f === 'function') { const r = f(...a); if (r && r.catch) r.catch(() => {}); } } catch (e) { I18N.errors.push(name + ': ' + e.message); console.error(name, e); } };
  if (typeof state === 'undefined' || typeof backend === 'undefined') return;          // the page is still starting: it draws itself
  for (const name of LANG_REDRAW) { if ((name === 'exApply' || name === 'exShapeShow') && $('popExport').hidden) continue; call(name); }
  if (!$('popConvert').hidden) call('convShow');
  for (const e of state.entries) call('updateRow', e);
  const sel = $('cropAspect'); if (sel && typeof CROP_ASPECTS !== 'undefined') for (const o of sel.options) { const a = CROP_ASPECTS.find(x => x[0] === o.value); if (a) o.textContent = lt(a[1]); }
}
/* Load the wanted language's file and show the page in it. English needs no file. */
function langSet() {
  const code = langWanted();
  if (code === I18N.code) return Promise.resolve();
  if (code === 'en') { I18N.code = 'en'; I18N.text = I18N.tips = null; langApply(); return Promise.resolve(); }
  return new Promise((done) => {
    const s = document.createElement('script'); s.src = 'lang/' + code + '.js?' + Date.now();
    s.onload = () => { const L = window.DATASETUP_LANG; s.remove(); if (L && L.code === code && langWanted() === code) { I18N.code = code; I18N.text = Object.assign({}, L.msgs, L.text); I18N.tips = L.tips || {}; langApply(); } done(); };
    s.onerror = () => { s.remove(); toast(`The file lang/${code}.js was not found beside datasetup.html, so the page stays in English.`, true); done(); };
    document.head.append(s);
  });
}
/* For the makers of language files: every text and description there is to translate. */
function langKeys() {
  const tips = {}; for (const k in TIPS) tips[k] = TIPS[k]; for (const k in TOOL_TIPS) tips['tool.' + k] = TOOL_TIPS[k];
  return { text: [...new Set(I18N.nodes.map(n => n.en))], tips };
}
