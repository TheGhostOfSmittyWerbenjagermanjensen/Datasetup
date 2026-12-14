// SPDX-License-Identifier: MIT
/* ============================================================ action wheel */
/* Icons in this part that come from Lucide are covered by the notices at the top of the page (src/page.html). */
/* A ring of eight actions at the pointer, opened by holding a key: move towards one and let go to run it. S.wheel is
   a list of layers, each eight action ids clockwise from the top ('' = an empty place). */
const WHEEL_POS = [ltx('Top of the wheel'), ltx('Top right of the wheel'), ltx('Right of the wheel'), ltx('Bottom right of the wheel'), ltx('Bottom of the wheel'), ltx('Bottom left of the wheel'), ltx('Left of the wheel'), ltx('Top left of the wheel')];
const WHEEL_GRID = [7, 0, 1, 6, -1, 2, 5, 4, 3];            // where each place sits in the editor's 3 x 3 grid
const WHEEL_EXTRA = {                                        // actions the wheel can hold that have no key of their own
  'mask.invert': [ltx('Invert the whole mask'), () => $('bInvert').click()], 'mask.clear': [ltx('Clear the whole mask'), () => $('bClear').click()],
  'mask.fill': [ltx('Fill the whole mask'), () => $('bFillAll').click()], 'mask.blur': [ltx('Blur'), () => $('bBlur').click()], 'mask.bw': [ltx('Black and white'), () => $('bThr').click()],
};
const WHEEL_SHORT = { 'tool.swap': ltx('Brush / eraser'), 'size.down': ltx('Smaller'), 'size.up': ltx('Larger'), 'soft.down': ltx('Harder'), 'soft.up': ltx('Softer'), 'img.prev': ltx('Previous'), 'img.next': ltx('Next'),
  'view.cycle': ltx('Next view'), 'view.peek': ltx('Show / hide'), 'view.fit': ltx('Fit'), 'save': ltx('Save'), 'saveall': ltx('Save all'), 'copy': ltx('Copy mask'), 'paste': ltx('Paste mask'), 'pasteprev': ltx('Paste previous'),
  'smooth': ltx('Smooth'), 'specks': ltx('Specks'), 'sel.invert': ltx('Invert sel.'), 'sel.erase': ltx('Erase in sel.'), 'sam.detect': ltx('Detect'), 'box.clear': ltx('Clear sel.'),
  'mask.invert': ltx('Invert mask'), 'mask.clear': ltx('Clear mask'), 'mask.fill': ltx('Fill mask'), 'mask.bw': ltx('Threshold') };
const WHEEL_AMOUNT = { 'grow': ['growPx', 1, 500], 'shrink': ['growPx', 1, 500], 'smooth': ['smoothPx', 1, 200], 'holes': ['cleanPx', 1, 500], 'specks': ['cleanPx', 1, 500], 'mask.blur': ['blurPx', 0, 200] };
const WHEEL_ICON = {
  'grow': '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>', 'shrink': '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  'smooth': '<path d="M3 14c3-8 6-8 9 0s6 8 9 0"/>', 'holes': '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>',
  'specks': '<circle cx="6" cy="7" r="1.5"/><circle cx="17" cy="6" r="1"/><circle cx="12" cy="13" r="1.5"/><circle cx="6" cy="18" r="1"/><circle cx="18" cy="17" r="1.5"/>',
  'sel.invert': '<rect x="4" y="4" width="16" height="16" stroke-dasharray="3 3"/>', 'sel.erase': '<path d="M4 16l8-9 8 9-3 4H7z"/><path d="M9 20h11"/>',
  'box.clear': '<path d="M6 6l12 12M18 6L6 18"/>', 'undo': '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', 'redo': '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  'copy': '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>', 'paste': '<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/>',
  'pasteprev': '<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M14 10l-4 3 4 3"/>', 'save': '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h7"/>',
};
let wheel = null, mouse = { x: 0, y: 0 }, wheelRebind = null;      // wheelRebind: which layer key is waiting for a key press
window.addEventListener('pointermove', (e) => { mouse = { x: e.clientX, y: e.clientY }; if (wheel) wheelAim(); }, true);
function wheelActions() { return ACTIONS.filter(a => a[0] !== 'wheel').map(a => [a[0], a[1]]).concat(Object.keys(WHEEL_EXTRA).map(id => [id, WHEEL_EXTRA[id][0]])); }
function wheelLabel(id) { const a = ACTIONS.find(a => a[0] === id); return WHEEL_EXTRA[id] ? WHEEL_EXTRA[id][0] : a ? a[1] : ''; }
function wheelLayers() { const L = (Array.isArray(S.wheel) ? S.wheel : []).filter(l => Array.isArray(l) && l.length === 8); return L.length ? L : FACTORY.wheel; }
function wheelOpen(key) {
  if (wheel || !doc || !$('dlg').hidden) return;
  endStroke(); closePops();
  const m = 190, x = clamp(mouse.x || innerWidth / 2, m, Math.max(m, innerWidth - m)), y = clamp(mouse.y || innerHeight / 2, m, Math.max(m, innerHeight - m));
  wheel = { key, x, y, layer: 0, pick: -1, at: performance.now(), sticky: false };
  $('wheelRing').style.left = x + 'px'; $('wheelRing').style.top = y + 'px';
  $('wheel').classList.add('on'); wheelDraw(); wheelAim();
}
function wheelClose() { if (!wheel) return; wheel = null; $('wheel').classList.remove('on'); }
function wheelDraw() {
  const ring = $('wheelRing'), ids = wheelLayers()[wheel.layer];
  ring.querySelectorAll('.wslot').forEach(b => b.remove());
  ids.forEach((id, i) => {
    const b = document.createElement('button'), a = i * Math.PI / 4, label = wheelLabel(id);
    b.className = 'wslot' + (label ? '' : ' empty'); b.dataset.i = i; b.disabled = !label; b.title = label ? lt(label) : lt('Empty');
    b.style.left = (178 + 120 * Math.sin(a)) + 'px'; b.style.top = (178 - 120 * Math.cos(a)) + 'px';
    if (WHEEL_ICON[id]) b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + WHEEL_ICON[id] + '</svg>';
    const sp = document.createElement('span'); sp.textContent = label ? lt(WHEEL_SHORT[id] || label) : '·'; b.append(sp);
    b.onclick = (e) => { e.stopPropagation(); if (wheel) { wheel.pick = i; wheelRun(); } };
    ring.append(b);
  });
  const n = wheelLayers().length;
  const lk = [S.wheelPrev, S.wheelNext].filter(Boolean).map(prettyKey).join(' / ');
  $('wheelHint').textContent = lt('Move towards an action and let go of the key to run it · the mouse wheel changes its amount · Esc cancels') + (n > 1 ? ' · ' + (lk ? ltf('{keys} or right-click: other layers', { keys: lk }) : lt('right-click: other layers')) : '');
  wheelShow();
}
function wheelShow() {
  if (!wheel) return;
  const ids = wheelLayers()[wheel.layer], id = wheel.pick >= 0 ? ids[wheel.pick] : '', n = wheelLayers().length, mid = $('wheelMid');
  $('wheelRing').querySelectorAll('.wslot').forEach(b => b.classList.toggle('on', +b.dataset.i === wheel.pick));
  mid.textContent = '';
  const line = (t, big) => { const el = document.createElement(big ? 'b' : 'span'); el.textContent = t; mid.append(el); };
  if (id) { line(lt(WHEEL_SHORT[id] || wheelLabel(id))); if (WHEEL_AMOUNT[id]) { line(S[WHEEL_AMOUNT[id][0]] + ' px', true); line(lt('wheel: amount')); } else if (keyOf(id)) line(prettyKey(keyOf(id))); }
  else { line(n > 1 ? ltf('Layer {i} of {n}', { i: wheel.layer + 1, n }) : lt('Action wheel')); line(wheel.sticky ? lt('click an action') : lt('let go here to cancel')); }
}
function wheelAim() {
  const dx = mouse.x - wheel.x, dy = mouse.y - wheel.y, ids = wheelLayers()[wheel.layer];
  let pick = -1;
  if (dx * dx + dy * dy > 40 * 40) { pick = ((Math.round(Math.atan2(dx, -dy) / (Math.PI / 4)) % 8) + 8) % 8; if (!wheelLabel(ids[pick])) pick = -1; }
  if (pick !== wheel.pick) { wheel.pick = pick; wheelShow(); }
}
function wheelRun() {
  const id = wheel && wheel.pick >= 0 ? wheelLayers()[wheel.layer][wheel.pick] : '';
  wheelClose();
  if (!id) return;
  if (WHEEL_EXTRA[id]) WHEEL_EXTRA[id][1](); else if (RUN[id]) RUN[id]();
}
function wheelRelease() {
  if (!wheel || wheel.sticky) return;
  if (wheel.pick < 0 && performance.now() - wheel.at < 250) { wheel.sticky = true; wheelShow(); return; }   // a quick tap: the wheel stays open for a click
  wheelRun();
}
function wheelLayer(dir) { const n = wheelLayers().length; if (n < 2) return; wheel.layer = (wheel.layer + dir + n) % n; wheel.pick = -1; wheelDraw(); wheelAim(); }
function wheelKey(e) {
  e.preventDefault(); e.stopPropagation();
  const k = e.key === ' ' ? 'space' : e.key.toLowerCase();
  if (k === 'escape') wheelClose();
  else if (k === S.wheelNext) wheelLayer(1);
  else if (k === S.wheelPrev) wheelLayer(-1);
  else if (/^[1-4]$/.test(k) && +k <= wheelLayers().length) { wheel.layer = +k - 1; wheel.pick = -1; wheelDraw(); wheelAim(); }
  else if (k === wheel.key && wheel.sticky && !e.repeat) wheelClose();
  else if (k === 'enter' && wheel.sticky) wheelRun();
}
$('wheel').addEventListener('wheel', (e) => {
  e.preventDefault(); if (!wheel) return;
  const up = e.deltaY < 0, id = wheel.pick >= 0 ? wheelLayers()[wheel.layer][wheel.pick] : '', am = WHEEL_AMOUNT[id];
  if (am) { setSetting(am[0], clamp(S[am[0]] + (up ? 1 : -1), am[1], am[2])); wheelShow(); }
  else if (wheel.pick < 0) wheelLayer(up ? -1 : 1);
}, { passive: false });
$('wheel').addEventListener('pointerdown', (e) => { if (!e.target.closest('.wslot')) { e.preventDefault(); if (e.button === 2) wheelLayer(1); else wheelClose(); } });
$('wheel').addEventListener('contextmenu', (e) => e.preventDefault());
/* The two keys that move between layers while the wheel is open: click one, then press its new key. */
function showWheelKeys() { for (const k of ['wheelPrev', 'wheelNext']) { const b = document.querySelector(`[data-wk="${k}"]`); b.textContent = wheelRebind === k ? lt('Press a key…') : (prettyKey(S[k]) || lt('none')); } }
function wheelRebindKey(e) {
  e.preventDefault(); e.stopPropagation();
  const k = e.key.toLowerCase(), which = wheelRebind;
  if (k === 'control' || k === 'shift' || k === 'alt' || k === 'meta') return;
  wheelRebind = null;
  if (k === 'escape') { showWheelKeys(); return; }
  if (k === 'backspace' || k === 'delete') { setSetting(which, ''); showWheelKeys(); return; }
  const other = which === 'wheelPrev' ? 'wheelNext' : 'wheelPrev', open = keyOf('wheel').split('+').pop();
  if (k === open) toast(lt('That key opens the wheel, so it cannot also change layer.'), true);
  else if (/^[1-4]$/.test(k) || k === 'enter') toast(lt('That key already does something while the wheel is open.'), true);
  else { if (S[other] === k) setSetting(other, ''); setSetting(which, k === ' ' ? 'space' : k); }
  showWheelKeys();
}
/* The editor: each layer as a 3 x 3 grid of choices, laid out as the wheel is. */
function renderWheelEditor() {
  const box = $('wheelLayers'), layers = wheelLayers().map(l => l.slice()), acts = wheelActions();
  box.textContent = '';
  layers.forEach((ids, li) => {
    const card = document.createElement('div'); card.className = 'wlayer';
    const head = document.createElement('div'); head.className = 'head'; head.append(ltf('Layer {n}', { n: li + 1 }));
    if (layers.length > 1) { const del = document.createElement('button'); del.textContent = lt('Remove'); del.title = lt('Remove this layer from the wheel.'); del.onclick = () => { layers.splice(li, 1); setSetting('wheel', layers); renderWheelEditor(); }; head.append(del); }
    const grid = document.createElement('div'); grid.className = 'wgrid';
    for (const pos of WHEEL_GRID) {
      if (pos < 0) { const mid = document.createElement('div'); mid.className = 'mid'; mid.textContent = lt('centre'); grid.append(mid); continue; }
      const sel = document.createElement('select'); sel.title = lt(WHEEL_POS[pos]); sel.dataset.layer = li; sel.dataset.pos = pos;
      const none = document.createElement('option'); none.value = ''; none.textContent = lt('(empty)'); sel.append(none);
      for (const [id, label] of acts) { const o = document.createElement('option'); o.value = id; o.textContent = lt(label); sel.append(o); }
      sel.value = wheelLabel(ids[pos]) ? ids[pos] : '';
      sel.onchange = () => { layers[li][pos] = sel.value; setSetting('wheel', layers); };
      grid.append(sel);
    }
    card.append(head, grid); box.append(card);
  });
  $('bWheelAdd').disabled = layers.length >= 4;
  showWheelKeys();
}

