// SPDX-License-Identifier: MIT
/* ============================================================ the order of the image list */
/* The button with two arrows above the list opens a short menu: by name (as the folder is read), by the date the
   file was last changed, by the image's size in pixels or the file's in bytes, by how many tags an image has, or
   by the length of its caption; and the other way round. The order is that of state.entries itself, so everything
   that goes through the list (A and D, a range chosen with Shift, numbering when renaming) follows it. Dates and
   sizes come from the overview's reading of the files; tags and captions from the texts, as they are when the
   order is chosen: editing does not move an image while you work on it. */
const SORTS = { name: 'Name', date: 'Date changed', pixels: 'Image size', bytes: 'File size', tags: 'Number of tags', cap: 'Caption length' };
const SORT_TIPS = { name: 'By file name, numbers in their natural order: the order the folder is read in.', date: 'By when each image file was last changed, oldest first.', pixels: 'By the number of pixels (width × height), smallest first.',
  bytes: 'By the size of the image file, smallest first.', tags: 'By how many tags each image has, fewest first: those without any come first.', cap: 'By the length of the caption, shortest first: those without one come first.' };
let sortEra = 0;
function sortBy() { return SORTS[S.sortBy] ? S.sortBy : 'name'; }
function sortName(a, b) { return a.rel.localeCompare(b.rel, undefined, { numeric: true, sensitivity: 'base' }); }
async function sortApply() {
  const by = sortBy(), list = state.entries, era = ++sortEra; sortShow();
  if (!list.length) return;
  try {
    if (by === 'date' || by === 'pixels' || by === 'bytes') await exSizes();
    if (by === 'tags' || by === 'cap') await loadAllTexts();
  } catch (e) { console.error(e); }
  if (era !== sortEra || list !== state.entries) return;                 // another order was chosen, or another folder opened
  const size = (e) => ov.sizes.get(e.rel) || { w: 0, h: 0, bytes: 0, t: 0 }, text = (e, kind) => { const t = texts.get(e.rel); return t && t[kind].loaded ? t[kind].text : ''; };
  const key = by === 'date' ? (e) => size(e).t || 0 : by === 'pixels' ? (e) => size(e).w * size(e).h : by === 'bytes' ? (e) => size(e).bytes
    : by === 'tags' ? (e) => text(e, 'tags').split(/[,\n]/).filter(x => x.trim()).length : by === 'cap' ? (e) => text(e, 'caption').trim().length : null;
  const k = new Map(); if (key) for (const e of list) k.set(e, key(e));
  const dir = S.sortRev ? -1 : 1, cur = curEntry();
  list.sort((a, b) => key ? dir * (k.get(a) - k.get(b)) || sortName(a, b) : dir * sortName(a, b));
  state.cur = cur ? list.indexOf(cur) : -1; pickAnchor = state.cur;
  const box = $('list'); for (const e of list) if (e.row) box.append(e.row);
  applyFilter(); updateUi();
  if (cur && cur.row) cur.row.scrollIntoView({ block: 'nearest' });
}
function sortShow() {
  const by = sortBy(), plain = by === 'name' && !S.sortRev;
  $('bSort').classList.toggle('on', !plain);
  $('bSort').title = (plain ? 'The order of the list: by name.' : `The order of the list: by ${SORTS[by].toLowerCase()}${S.sortRev ? ', reversed' : ''}.`) + ' Click to change it.';
  for (const b of $('sortMenu').querySelectorAll('[data-s]')) b.classList.toggle('on', b.dataset.s === by);
  $('bSortRev').classList.toggle('on', !!S.sortRev);
}
function sortMenu(open) { $('sortMenu').hidden = !open; }
function wireSort() {
  const menu = $('sortMenu');
  for (const [id, name] of Object.entries(SORTS)) { const b = document.createElement('button'); b.dataset.s = id; b.textContent = name; b.title = SORT_TIPS[id]; b.onclick = () => { sortMenu(false); setSetting('sortBy', id); }; menu.insertBefore(b, $('sortSep')); }
  $('bSortRev').onclick = () => { sortMenu(false); setSetting('sortRev', !S.sortRev); };
  $('bSort').onclick = (e) => { e.stopPropagation(); sortMenu(menu.hidden); };
  document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !e.target.closest('#sortSplit')) sortMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) sortMenu(false); });
  sortShow();
}
