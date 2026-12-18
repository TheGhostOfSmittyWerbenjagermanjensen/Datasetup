// SPDX-License-Identifier: MIT
/* ============================================================ keys */
/* [id, what it does, its original key]. Changed keys are kept in S.keys. */
const ACTIONS = [
  ['tool.brush', ltx('Brush'), 'b'], ['tool.eraser', ltx('Eraser'), 'e'], ['tool.swap', ltx('Switch between brush and eraser'), 'x'],
  ['tool.fill', ltx('Fill'), 'g'], ['tool.select', ltx('Select'), 'v'], ['tool.lasso', ltx('Lasso'), 'w'], ['tool.sam', ltx('SAM click'), 's'], ['tool.pan', ltx('Pan'), 't'], ['tool.inpaint', ltx('Inpaint brush'), 'i'], ['inp.erase', ltx('Erase what is marked from the image'), 'shift+i'],
  ['size.down', ltx('Smaller brush'), '1'], ['size.up', ltx('Larger brush'), '2'], ['soft.down', ltx('Harder brush'), '3'], ['soft.up', ltx('Softer brush'), '4'],
  ['img.prev', ltx('Previous image'), 'a'], ['img.next', ltx('Next image'), 'd'],
  ['view.cycle', ltx('Next view mode'), 'tab'], ['view.peek', ltx('Show or hide the mask'), 'c'], ['view.fit', ltx('Fit to window'), 'f'],
  ['wheel', ltx('Action wheel (hold)'), 'q'],
  ['undo', ltx('Undo'), 'ctrl+z'], ['redo', ltx('Redo'), 'ctrl+y'], ['save', ltx('Save this mask'), 'ctrl+s'], ['saveall', ltx('Save all'), 'ctrl+shift+s'],
  ['copy', ltx('Copy mask'), 'ctrl+c'], ['paste', ltx('Paste mask'), 'ctrl+v'], ['pasteprev', ltx('Paste the previous image’s mask'), 'ctrl+shift+v'],
  ['grow', ltx('Grow'), 'shift+d'], ['shrink', ltx('Shrink'), 'shift+a'], ['smooth', ltx('Smooth edges'), 'shift+s'],
  ['holes', ltx('Fill holes'), 'shift+f'], ['specks', ltx('Remove specks'), 'shift+r'],
  ['sel.invert', ltx('Invert selection'), 'shift+v'], ['sel.erase', ltx('Erase inside the selection'), 'ctrl+x'],
  ['sam.detect', ltx('Detect from words'), 'shift+w'], ['box.clear', ltx('Clear the selection'), 'escape'],
];
/* Other keys that also work, while no action has been given them: the right-hand keys from earlier versions. */
const ALT_KEYS = { 'img.prev': ['pageup', 'arrowleft'], 'img.next': ['pagedown', 'arrowright'], 'redo': ['ctrl+shift+z'], 'tool.lasso': ['l'], 'tool.pan': ['h'], 'tool.select': ['r'],
  'view.peek': ['m'], 'size.down': ['['], 'size.up': [']'], 'soft.down': ['{'], 'soft.up': ['}'], 'grow': ['='], 'shrink': ['-'], 'sam.detect': ['ctrl+enter'] };
let peekMode = 'overlay', rebinding = null;
const RUN = {
  'tool.brush': () => setTool('brush'), 'tool.eraser': () => setTool('eraser'), 'tool.swap': () => setTool(tool === 'brush' ? 'eraser' : 'brush'),
  'tool.fill': () => setTool('fill'), 'tool.select': () => setTool('select'), 'tool.lasso': () => setTool('lasso'), 'tool.sam': () => setTool('sam'), 'tool.pan': () => setTool('pan'), 'tool.inpaint': () => setTool('inpaint'), 'inp.erase': () => inpErase(),
  'size.down': () => { const k = tool === 'inpaint' ? 'inpSize' : 'size'; setSetting(k, clamp(Math.round(S[k] / 1.15 - 1), 1, 2000)); }, 'size.up': () => { const k = tool === 'inpaint' ? 'inpSize' : 'size'; setSetting(k, clamp(Math.round(S[k] * 1.15 + 1), 1, 2000)); },
  'soft.down': () => setSetting('soft', clamp(S.soft - 10, 0, 100)), 'soft.up': () => setSetting('soft', clamp(S.soft + 10, 0, 100)),
  'img.prev': () => stepImage(-1), 'img.next': () => stepImage(1),
  'view.cycle': () => { const modes = ['overlay', 'dim', 'mask', 'image']; setSetting('viewMode', modes[(modes.indexOf(S.viewMode) + 1) % modes.length]); },
  'view.peek': () => { if (S.viewMode === 'image') setSetting('viewMode', peekMode); else { peekMode = S.viewMode; setSetting('viewMode', 'image'); } },
  'view.fit': () => fitView(), 'undo': () => undo(), 'redo': () => redo(), 'save': () => saveCurrent(), 'saveall': () => saveAll(),
  'copy': () => copyMask(), 'paste': () => pasteMask(), 'pasteprev': () => pastePrevious(),
  'grow': () => $('bGrow').click(), 'shrink': () => $('bShrink').click(), 'smooth': () => $('bSmooth').click(),
  'holes': () => $('bHoles').click(), 'specks': () => $('bSpecks').click(), 'sel.invert': () => invertSelection(), 'sel.erase': () => $('bSelErase').click(),
  'sam.detect': () => samText(),
  'box.clear': () => selectNone(),
  'wheel': () => {},                                          // opened on key down, see wheelOpen
};
function keyOf(id) { const o = S.keys && S.keys[id], a = ACTIONS.find(a => a[0] === id); return o !== undefined ? o : a ? a[2] : ''; }
function comboOf(e) {
  const k = e.key.toLowerCase();
  if (k === 'control' || k === 'shift' || k === 'alt' || k === 'meta') return '';
  let c = '';
  if (e.ctrlKey || e.metaKey) c += 'ctrl+';
  if (e.altKey) c += 'alt+';
  if (e.shiftKey && (k.length > 1 || /^[a-z0-9]$/.test(k))) c += 'shift+';     // a shifted symbol is its own key already
  return c + (k === ' ' ? 'space' : k);
}
function prettyKey(c) {
  if (!c) return '';
  return c.split('+').map(p => ({ ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', escape: 'Esc', arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓', pageup: 'PgUp', pagedown: 'PgDn', enter: 'Enter', tab: 'Tab', space: 'Space', backspace: 'Backspace', delete: 'Del' }[p] || (p.length === 1 ? p.toUpperCase() : p))).join('+');
}
function actionFor(combo) {
  if (!combo) return null;
  for (const [id] of ACTIONS) if (keyOf(id) === combo) return id;
  for (const id in ALT_KEYS) if (ALT_KEYS[id].includes(combo) && !ACTIONS.some(a => keyOf(a[0]) === combo)) return id;
  return null;
}
function refreshKeyHints() {
  document.querySelectorAll('kbd[data-key]').forEach(k => { k.textContent = prettyKey(keyOf(k.dataset.key)); });
  applyTips();
}
function renderKeys() {
  const list = $('keyList'); list.textContent = '';
  for (const [id, label] of ACTIONS) {
    const row = document.createElement('div'); row.className = 'keyrow';
    const name = document.createElement('span'); name.textContent = lt(label);
    if (ALT_KEYS[id]) { const s = document.createElement('small'); s.textContent = '  ' + ltf('also {keys}', { keys: ALT_KEYS[id].map(prettyKey).join(', ') }); name.append(s); }
    const b = document.createElement('button'); b.dataset.action = id;
    b.textContent = rebinding === id ? lt('Press a key…') : (prettyKey(keyOf(id)) || lt('none'));
    b.onclick = () => { rebinding = rebinding === id ? null : id; renderKeys(); };
    row.append(name, b); list.append(row);
  }
}
function rebind(e) {
  e.preventDefault(); e.stopPropagation();
  const combo = comboOf(e); if (!combo) return;
  const id = rebinding; rebinding = null;
  if (combo !== 'escape') {
    const keys = Object.assign({}, S.keys);
    if (combo === 'backspace' || combo === 'delete') keys[id] = '';
    else {
      const other = actionFor(combo);
      if (other && other !== id && !ALT_KEYS[other]?.includes(combo)) { keys[other] = ''; toast(ltf('{key} was “{action}”; that action now has no key.', { key: prettyKey(combo), action: lt(ACTIONS.find(a => a[0] === other)[1]) })); }
      keys[id] = combo;
    }
    S.keys = keys; saveSettings();
  }
  renderKeys(); refreshKeyHints();
}
function typing(e) { const t = e.target; return t && (t.tagName === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox' && t.type !== 'color' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'); }
const WHILE_TYPING = ['save', 'saveall', 'sam.detect'];
const TAGS_KEYS = ['img.prev', 'img.next', 'view.fit', 'save', 'saveall', 'undo', 'redo'];
window.addEventListener('keydown', (e) => {
  if (rebinding) { rebind(e); return; }
  if (wheelRebind) { wheelRebindKey(e); return; }
  if (wheel) { wheelKey(e); return; }
  if (e.key === 'Escape' && cpState) { closeColorPicker(); return; }
  if (e.key === 'Escape' && find && $('findBar').contains(e.target)) return;      // the find bar closes itself first, and nothing else with it
  if (e.key === 'Escape' && big && $('ctx').hidden && $('tc').hidden && !e.defaultPrevented) { bigClose(); return; }      // a menu or the suggestions close first
  if (e.key === 'Escape' && (!$('popOpt').hidden || !$('popSettings').hidden || !$('popKeys').hidden || !$('popSam').hidden || !$('popTag').hidden || !$('popCap').hidden || !$('popGen').hidden || !$('popMem').hidden || !$('popWheel').hidden)) { closePops(); return; }
  if (!$('dlg').hidden) { if (e.key === 'Escape') $('dlg')._done('cancel'); return; }
  if (lasso && !lasso.dragging && !typing(e)) {               // a shape being placed takes these three keys first
    if (e.key === 'Enter') { e.preventDefault(); finishLasso(); return; }
    if (e.key === 'Escape') { e.preventDefault(); cancelLasso(); return; }
    if (e.key === 'Backspace') { e.preventDefault(); lasso.pts.pop(); if (!lasso.pts.length) lasso = null; requestDraw(); return; }
  }
  if (e.key === ' ' && !typing(e) && !e.ctrlKey && !e.metaKey) { spaceDown = true; e.preventDefault(); return; }
  const combo = comboOf(e);
  if (crop && !typing(e)) {                                    // while cropping: Enter crops, Esc leaves, the arrows nudge
    const step = e.shiftKey ? 10 : 1, mv = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] }[e.key.toLowerCase()];
    if (e.key === 'Enter') { e.preventDefault(); cropApply(); return; }
    if (e.key === 'Escape') { e.preventDefault(); cropClose(); return; }
    if (mv) { e.preventDefault(); crop.x += mv[0]; crop.y += mv[1]; cropFit(null); cropShow(); requestDraw(); return; }
  }
  if (combo === 'ctrl+a' && document.activeElement && document.activeElement.id === 'acNow') { e.preventDefault(); getSelection().selectAllChildren(document.activeElement); return; }      // a text to read: all of it, not all the images
  if (ws === 'tags' && !typing(e) && combo === 'ctrl+a') { e.preventDefault(); pickAll(); return; }
  if (ws === 'tags' && !typing(e) && combo === 'escape' && picked.size > 1) { e.preventDefault(); pickOnly(); return; }
  if (ws === 'tags' && typing(e) && (combo === 'pageup' || combo === 'pagedown')) { e.preventDefault(); stepImage(combo === 'pageup' ? -1 : 1); return; }
  const id = actionFor(combo);
  if (!id) return;
  if (typing(e) && !WHILE_TYPING.includes(id)) return;
  if (ws === 'tags' && !TAGS_KEYS.includes(id)) return;       // mask tools and actions have no meaning there
  if (id === 'wheel') { e.preventDefault(); if (!e.repeat) wheelOpen(e.key.toLowerCase()); return; }
  if (id === 'copy' && window.getSelection().toString()) return;          // let selected text be copied as usual
  e.preventDefault();
  RUN[id]();
}, true);
window.addEventListener('keyup', (e) => { if (e.key === ' ') spaceDown = false; if (wheel && e.key.toLowerCase() === wheel.key) wheelRelease(); });
window.addEventListener('blur', () => wheelClose());
window.addEventListener('beforeunload', (e) => { if (anyDirty() && S.warnUnsaved && !exiting) { e.preventDefault(); e.returnValue = ''; } });

function stepImage(dir) {
  if (manyPicked()) {                                        // several chosen: step through those
    const list = pickedEntries(), e = list[list.indexOf(curEntry()) + dir];
    if (e) gotoIndex(state.entries.indexOf(e));
    return;
  }
  let i = state.cur + dir;
  while (i >= 0 && i < state.entries.length && state.entries[i].row.style.display === 'none') i += dir;
  if (i >= 0 && i < state.entries.length) gotoIndex(i);
}

