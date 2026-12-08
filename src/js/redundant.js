// SPDX-License-Identifier: MIT
/* ============================================================ tags that may be redundant */
/* A tag is redundant ("sure") when all its words end a longer tag of the same image: "dress" beside "red dress".
   Two tags are only possibly redundant ("maybe") when the longer one just strengthens the other ("long hair" beside
   "very long hair": both may be right, for two people), or when they give the same thing two values of one scale
   ("medium hair" and "long hair"). The sure ones can be removed in bulk; the others are only marked. A pair the user
   has said is fine (S.redunOk) is never marked. */
const INTENS = new Set(['very', 'extremely', 'absurdly', 'slightly', 'really', 'quite']);
const SCALES = [
  ['very short', 'short', 'medium', 'long', 'very long', 'absurdly long'],
  ['tiny', 'small', 'medium', 'large', 'big', 'huge', 'gigantic', 'flat'],
  ['thin', 'thick', 'narrow', 'wide'], ['light', 'dark', 'pale'],
];
const COLOURS = ['black', 'white', 'grey', 'gray', 'silver', 'blonde', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'aqua', 'purple', 'pink'];
const COLOUR_OF = new Set(['hair', 'eyes', 'skin', 'sclera', 'lips', 'pupils']);
function pairKey(a, b) { return [normText(a), normText(b)].sort().join('|'); }
function hereKey(e) { return (MS && MS.folder ? MS.folder : state.dir ? state.dir.name : '') + '|' + e.rel; }
function redundancy(tags, e) {
  const w = tags.map(t => normText(t).split(' ')), out = tags.map(() => null), ok = new Set((S.redunOk || []).concat(e && S.redunHere ? S.redunHere[hereKey(e)] || [] : []));
  const set = (i, kind, other) => { if (!out[i] || (kind === 'sure' && out[i].kind !== 'sure')) out[i] = { kind, other }; };
  for (let i = 0; i < w.length; i++) for (let j = 0; j < w.length; j++) {
    if (i === j || ok.has(pairKey(tags[i], tags[j]))) continue;
    const a = w[i], b = w[j];
    if (a.length < b.length && a.every((x, k) => x === b[b.length - a.length + k])) {         // a ends b
      if (b.slice(0, b.length - a.length).every(x => INTENS.has(x))) { set(i, 'maybe', j); set(j, 'maybe', i); } else set(i, 'sure', j);
    } else if (i < j && a.length > 1 && b.length > 1 && a[a.length - 1] === b[b.length - 1]) {
      const ma = a.slice(0, -1).join(' '), mb = b.slice(0, -1).join(' '), head = a[a.length - 1];
      if (ma !== mb && (SCALES.some(g => g.includes(ma) && g.includes(mb)) || (COLOUR_OF.has(head) && COLOURS.includes(ma) && COLOURS.includes(mb)))) { set(i, 'maybe', j); set(j, 'maybe', i); }
    }
  }
  return out;
}
function showRedunList() { const el = $('redunList'); if (el && document.activeElement !== el) el.value = (S.redunOk || []).map(k => k.replace('|', ' | ')).join('\n'); }
/* A right-click on a marked tag: what can be done about it. Shift with the right-click gives the browser's own menu. */
function redunMenu(e) {
  const ta = $('tagText'); if (!S.redunMark || e.shiftKey || ta.readOnly) return;
  const tags = tagRects(), hit = tags.findIndex(t => t.rects.some(q => e.clientX >= q.left - 2 && e.clientX <= q.right + 2 && e.clientY >= q.top && e.clientY <= q.bottom));
  const mark = hit >= 0 ? redundancy(tags.map(t => t.text), curEntry())[hit] : null; if (!mark) return;
  e.preventDefault();
  const me = tags[hit].text, other = tags[mark.other].text, menu = $('ctx'); menu.textContent = '';
  const head = document.createElement('div'); head.className = 'note'; head.textContent = mark.kind === 'sure' ? `“${me}” is already said by “${other}”.` : `“${me}” and “${other}” may say the same thing.`; menu.append(head);
  const item = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { menu.hidden = true; fn(); }; menu.append(b); };
  const drop = (name) => setTagText(joinTags(tags.map(t => t.text).filter(t => t !== name)));
  item(`Remove “${me}”`, () => drop(me)); item(`Remove “${other}”`, () => drop(other));
  item('Both are right in this image', () => { const k = hereKey(curEntry()), all = Object.assign({}, S.redunHere); all[k] = (all[k] || []).concat(pairKey(me, other)); setSetting('redunHere', all); });
  item('Never underline this pair, in any image', () => setSetting('redunOk', (S.redunOk || []).concat(pairKey(me, other))));
  menu.hidden = false;
  menu.style.left = Math.min(e.clientX, innerWidth - menu.offsetWidth - 6) + 'px'; menu.style.top = Math.min(e.clientY, innerHeight - menu.offsetHeight - 6) + 'px';
}

