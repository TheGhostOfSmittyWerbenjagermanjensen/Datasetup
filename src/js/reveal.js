// SPDX-License-Identifier: MIT
/* ============================================================ showing a file in the system's file manager
   A right-click on an image in the list, on a tile of the chosen images, on the file name above the Tags or
   Caption box, or on the name in the status bar offers the files that go with the image. Only the server can
   start the file manager, so without it the menu says so. */
function revealWord() { const os = MS && MS.os || ''; return os === 'win32' ? lt('Show in File Explorer') : os === 'darwin' ? lt('Show in Finder') : lt('Show in the file manager'); }
/* The files of the image `e` that are there: [{ label, rel, ext }]. `only` keeps one kind: 'tags' or 'caption'. */
function revealItems(e, only) {
  const out = [];
  if (!only) out.push({ label: ltf('Image: {name}', { name: e.name }), rel: e.rel });
  for (const kind of ['tags', 'caption']) {
    if ((only && only !== kind) || !(e.has && e.has[kind])) continue;
    const name = e.stem + extOf(kind);
    out.push({ label: kind === 'tags' ? ltf('Tags file: {name}', { name }) : ltf('Caption file: {name}', { name }), rel: e.rel, ext: extOf(kind) });
  }
  if (!only && e.hasMask && e.maskName) out.push({ label: ltf('Mask: {name}', { name: e.maskName }), rel: relOf(e, maskLane(), e.maskName) });
  return out;
}
async function revealGo(item) {
  try {
    const q = new URLSearchParams({ rel: item.rel }); if (item.ext) q.set('ext', item.ext);
    const r = await (await api('/api/reveal?' + q, { method: 'POST' })).json();
    if (!r.selected) toast(lt('The folder is open. This file manager cannot be told which file to select.'));
  } catch (err) { toast(err.message || String(err), true); }
}
function revealMenu(ev, e, only) {
  if (!e || ev.shiftKey) return;                           // with Shift, the browser's own menu
  ev.preventDefault();
  const menu = $('ctx'); menu.textContent = '';
  const head = document.createElement('div'); head.className = 'note'; menu.append(head);
  const items = MS ? revealItems(e, only) : [];
  head.textContent = !MS ? lt('Showing a file in the file manager needs Datasetup’s server.') : items.length ? revealWord() : lt('That file is not there yet. It is written when you save.');
  for (const it of items) { const b = document.createElement('button'); b.textContent = it.label; b.onclick = () => { menu.hidden = true; revealGo(it); }; menu.append(b); }
  menu.hidden = false;
  menu.style.left = Math.max(6, Math.min(ev.clientX, innerWidth - menu.offsetWidth - 6)) + 'px'; menu.style.top = Math.max(6, Math.min(ev.clientY, innerHeight - menu.offsetHeight - 6)) + 'px';
}
function wireReveal() {
  $('tagInfo').addEventListener('contextmenu', (ev) => revealMenu(ev, curEntry(), 'tags'));
  $('capInfo').addEventListener('contextmenu', (ev) => revealMenu(ev, curEntry(), 'caption'));
  $('sName').addEventListener('contextmenu', (ev) => revealMenu(ev, curEntry()));
}
