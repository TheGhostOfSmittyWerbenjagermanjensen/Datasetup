// SPDX-License-Identifier: MIT
// The texts that JavaScript produces, collected from the source: every literal given to lt(), ltf(), ltx() and the
// two given to ltn(). Used by lang.js; run by itself it prints what it found and any call it could not read.
const fs = require('fs'), path = require('path');
function literal(src, i) {                       // a string literal starting at i: -> [text, index after it] or null
  const q = src[i]; if (q !== "'" && q !== '"' && q !== '`') return null;
  let out = '', j = i + 1;
  for (; j < src.length; j++) {
    const c = src[j];
    if (c === '\\') { const n = src[++j]; out += n === 'n' ? '\n' : n === 't' ? '\t' : n === 'u' ? String.fromCharCode(parseInt(src.slice(j + 1, (j += 4) + 1), 16)) : n; continue; }
    if (c === q) return [out, j + 1];
    if (q === '`' && c === '$' && src[j + 1] === '{') return null;
    out += c;
  }
  return null;
}
function skipArg(src, i) {                       // from i to the comma that ends this argument
  let depth = 0;
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === "'" || c === '"' || c === '`') { let j = i + 1; for (; j < src.length; j++) { if (src[j] === '\\') j++; else if (src[j] === c) break; } i = j; continue; }
    if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) { if (!depth) return -1; depth--; } else if (c === ',' && !depth) return i + 1;
  }
  return -1;
}
function collect(dir) {
  const found = new Set(), bad = [];
  for (const name of fs.readdirSync(dir).filter(n => n.endsWith('.js')).sort()) {
    const src = fs.readFileSync(path.join(dir, name), 'utf8'), re = /(?<![.\w$])(lt|ltf|ltn|ltx)\(/g; let m;
    while ((m = re.exec(src))) {
      if (name === 'i18n.js') continue;                    // their own definitions
      let i = m.index + m[0].length; const ws = () => { while (/\s/.test(src[i])) i++; }, line = src.slice(0, m.index).split('\n').length;
      if (m[1] === 'ltn') { i = skipArg(src, i); if (i < 0) { bad.push(`${name}:${line} ltn`); continue; } }
      for (let k = 0; k < (m[1] === 'ltn' ? 2 : 1); k++) {
        ws(); const got = literal(src, i);
        if (!got) { if (m[1] !== 'lt' || k) bad.push(`${name}:${line} ${m[1]}: ${src.slice(m.index, m.index + 60).replace(/\n/g, ' ')}`); break; }       // lt(variable) is how a table's text is shown
        found.add(got[0]); i = got[1]; ws(); if (src[i] === ',') i++;
      }
    }
  }
  return { msgs: [...found], bad };
}
module.exports = { collect };
if (require.main === module) { const r = collect(path.join(__dirname, '..', 'src', 'js')); console.log(r.msgs.length, 'texts'); for (const b of r.bad) console.log('  could not read:', b); }
