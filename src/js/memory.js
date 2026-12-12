// SPDX-License-Identifier: MIT
/* ============================================================ what the page holds in memory
   The figure in the status bar, and the panel it opens. Two things have a limit: the masks with their undo history
   (the Memory setting) and the thumbnails. The rest is counted or estimated without one. Lists and dictionaries
   say what they hold with memNote when they are read; texts are estimated from their length. */
const memNotes = new Map();          // key -> { bytes, alive() }
function memNote(key, chars, alive) { memNotes.set(key, { bytes: chars * 4, alive }); }   // parsed, a list takes a few times its text
let memTextAt = 0, memTextBytes = 0;
function memParts() {
  let masks = 0; for (const d of docs.values()) masks += d.mask.length + (d.manual ? d.manual.length : 0);
  if (performance.now() - memTextAt > 2000) {
    memTextAt = performance.now(); memTextBytes = 0;
    for (const t of texts.values()) for (const k of ['tags', 'caption']) if (t[k]) memTextBytes += 2 * ((t[k].text || '').length + (t[k].saved || '').length);
  }
  let lists = 0; for (const n of memNotes.values()) if (n.alive()) lists += n.bytes;
  const image = doc ? doc.iw * doc.ih * 4 : 0;
  const erase = inpPending ? inpPending.blob.size + (inpPending.orig ? image : 0) : 0;
  const p = { masks, undo: histBytes, thumbs: thumbBytes, image, text: memTextBytes, lists, erase };
  p.total = masks + histBytes + thumbBytes + image + memTextBytes + lists + erase;
  return p;
}
let memTimer = 0, memSoonTimer = 0;
function memPaint() {
  const p = memParts();
  $('sMem').innerHTML = p.total ? ltf('memory <b>{mb}</b>', { mb: fmtMB(p.total) }) : ''; $('sMem').hidden = !p.total;
  if (!$('popMem').hidden) memShow(p);
}
function memPaintSoon() { if (!memSoonTimer) memSoonTimer = setTimeout(() => { memSoonTimer = 0; memPaint(); }, 400); }
function memShow(p) {
  const body = $('memBody'), el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const mb = n => n > 0 && n < 10485760 ? (n / 1048576).toFixed(1) : Math.round(n / 1048576).toLocaleString('en-US');
  body.textContent = ''; $('memTitle').textContent = ltf('Memory: {mb}', { mb: fmtMB(p.total) });
  body.append(el('h3', '', lt('With a limit')));
  const rows = el('div', 'ovrows');
  const limited = (label, used, cap, sub) => {
    const track = el('span', 'track'), fill = el('span', 'fill' + (used >= cap * 0.9 ? ' warn' : '')); fill.style.cssText = 'display:block;width:' + Math.min(100, 100 * used / cap).toFixed(1) + '%'; track.append(fill);
    rows.append(el('span', 'l', label), track, el('span', 'n', ltf('{used} of {cap} MB', { used: mb(used), cap: mb(cap) })), sub);
  };
  const s1 = el('span', 'memsub', ltn(docs.size, '{n} mask, {mb}', '{n} masks, {mb}', { mb: fmtMB(p.masks) }) + ' · ' + ltf('undo history, {mb}', { mb: fmtMB(p.undo) }) + ' · ');
  const go = el('a', '', lt('Change the limit')); go.href = '#'; go.onclick = (e) => { e.preventDefault(); closePops(); $('popSettings').hidden = false; secReveal('memMB'); }; s1.append(go);
  limited(lt('Masks and undo'), p.masks + p.undo, S.memMB * 1048576, s1);
  limited(lt('Thumbnails'), p.thumbs, thumbCap, el('span', 'memsub', ltn(thumbs.size, '{n} image', '{n} images')));
  body.append(rows);
  const free = [[lt('The image on screen'), p.image], [lt('Tags and captions read so far'), p.text], [lt('Tag lists and dictionaries'), p.lists], [lt('Unsaved erase result'), p.erase]].filter(r => r[1] > 0);
  if (free.length) {
    body.append(el('h3', '', lt('Without a limit')));
    const plain = el('div', 'memplain'); for (const [l, n] of free) plain.append(el('span', '', l), el('span', 'n', fmtMB(n))); body.append(plain);
  }
  body.append(el('div', 'note', lt('The browser uses more than this for the page itself, and the figures for text and lists are estimates. Models for SAM, tagging and captioning run in separate programs and are not counted here.')));
}
function memToggle() {
  const open = $('popMem').hidden; closePops(); clearInterval(memTimer);
  if (!open) return;
  $('popMem').hidden = false; memTextAt = 0; memPaint();
  memTimer = setInterval(() => { if ($('popMem').hidden) clearInterval(memTimer); else memPaint(); }, 1000);
}
function wireMemory() { $('sMem').onclick = memToggle; }
