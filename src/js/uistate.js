// SPDX-License-Identifier: MIT
/* ============================================================ ui state */
function fmtMB(b) { return (b / 1048576).toFixed(b > 1e8 ? 0 : 1) + ' MB'; }
/* What Undo and Redo would do just now, as their descriptions: it depends on the workspace, the tab and the last action. */
function undoTip(redo) {
  if (ws !== 'tags' && tool === 'inpaint') return redo ? lt('Redo the change to the Inpaint strokes that was just undone.') : lt('Undo the last change to the Inpaint strokes. With another tool chosen, Undo works on the mask.');
  if (ws !== 'tags') return redo ? tipText('bRedo', TIPS.bRedo) : tipText('bUndo', TIPS.bUndo);
  const ops = redo ? bulkRedo : bulkUndo, op = (panelMode !== 'image' || bulkIsNext(lastTextKind, redo)) && ops[ops.length - 1];
  if (op) { const label = op.again ? op.again() : op.label; return redo ? ltf('Redo “{label}” in every image it changed.', { label }) : ltf('Undo “{label}” in every image it changed.', { label }); }
  if (panelMode !== 'image') return redo ? lt('Redo the action just undone.') : lt('Undo the last action on the images’ tags or captions.');
  if (lastTextKind === 'caption') return redo ? lt('Redo the change to this image’s caption that was just undone.') : lt('Undo the last change to this image’s caption.');
  return redo ? lt('Redo the change to this image’s tags that was just undone.') : lt('Undo the last change to this image’s tags.');
}
function undoTips() { $('bUndo').title = withKey(undoTip(false), 'undo'); $('bRedo').title = withKey(undoTip(true), 'redo'); }
function updateUi() {
  const has = !!doc, dirtyCount = dirtyEntries().length;
  $('bSave').disabled = !has || !entryDirty(doc.entry);
  $('bSaveAll').disabled = !dirtyCount; $('saveAllN').textContent = dirtyCount ? ` (${dirtyCount})` : ''; fitHeader();
  $('bUndo').disabled = !has || !doc.undo.length; $('bRedo').disabled = !has || !doc.redo.length;
  if (ws !== 'tags' && tool === 'inpaint') { $('bUndo').disabled = !has || !(doc.inpUndo || []).length; $('bRedo').disabled = !has || !(doc.inpRedo || []).length; }
  if (ws === 'tags') { const t = has && texts.get(doc.entry.rel), T = t && t[lastTextKind]; $('bUndo').disabled = !T || !T.undo.length; $('bRedo').disabled = !T || !T.redo.length;
    if (panelMode !== 'image') { $('bUndo').disabled = !bulkUndo.length; $('bRedo').disabled = !bulkRedo.length; } }
  undoTips();
  $('bPrev').disabled = state.cur <= 0; $('bNext').disabled = state.cur < 0 || state.cur >= state.entries.length - 1; $('bFit').disabled = !has; $('bCrop').disabled = !has; if (crop) { if (!has) cropClose(); else { cropFit(null); cropShow(); } }
  $('sCount').textContent = state.cur >= 0 ? `${state.cur + 1} / ${state.entries.length}` : '–';
  for (const id of ['bGrow', 'bShrink', 'bSmooth', 'bCopy', 'bBlur', 'bThr', 'bInvert', 'bClear', 'bFillAll', 'bSamText', 'bHoles', 'bSpecks']) $(id).disabled = !has;
  $('bDelete').disabled = !has || !doc.entry.hasMask;
  const sel = has && doc.sel;
  for (const id of ['bSelInvert', 'bSelNone', 'bSelErase', 'bSelFill']) $(id).disabled = !sel;
  $('scope').classList.toggle('on', !!sel); $('bScopeClear').hidden = !sel;
  $('scopeText').textContent = !sel ? lt('Actions and SAM use the whole mask') : sel.type === 'objects' ? lt('Actions and SAM: the selected mask areas')
    : sel.inv ? lt('Actions and SAM: outside the selection') : lt('Actions and SAM: inside the selection');
  $('bPaste').disabled = !has || !clip; $('bPastePrev').disabled = !has || state.cur <= 0;
  updateCursor();
  if (has) {
    $('sName').textContent = entryDirty(doc.entry) ? ltf('{name}  ·  unsaved', { name: doc.entry.rel }) : `${doc.entry.rel}`;
    $('sDims').innerHTML = ltf('image <b>{iw}×{ih}</b> mask <b>{w}×{h}</b>', { iw: doc.iw, ih: doc.ih, w: doc.w, h: doc.h });
    $('sHist').innerHTML = ltf('undo <b>{u}</b> redo <b>{r}</b>', { u: doc.undo.length, r: doc.redo.length });
    if (ws === 'tags') { $('sDims').innerHTML = ltf('image <b>{iw}×{ih}</b>', { iw: doc.iw, ih: doc.ih }); $('sHist').textContent = ''; }
    $('sZoom').innerHTML = ltf('zoom <b>{pct}%</b>', { pct: Math.round(view.scale * 100) });
  } else {
    $('sName').textContent = backend ? ltn(state.entries.length, '{n} image', '{n} images') : lt('No folder open');
    for (const id of ['sDims', 'sPos', 'sHist', 'sZoom']) $(id).textContent = '';
  }
  memPaint();
  document.title = (dirtyCount ? '● ' : '') + 'Datasetup';
}

/* The top bar shows each button's word and key beside its icon while they fit on one row. When they would wrap,
   the key hints go first ("snug"), then the words as well ("tight"), leaving the icons. Measured from the fullest
   form each time, so everything returns as soon as there is room. */
function fitHeader() {
  const h = document.querySelector('header'); if (!h) return;
  const wraps = () => { const first = h.firstElementChild, below = first.offsetTop + first.offsetHeight - 2;      // anything starting under the first row has wrapped
    for (const el of h.children) if (el.offsetParent && el.offsetHeight && el.offsetTop >= below) return true; return false; };
  h.classList.remove('snug', 'tight');
  if (wraps()) { h.classList.add('snug'); if (wraps()) h.classList.add('tight'); }
}

/* ============================================================ show / hide the mask */
function showEye() { const off = S.viewMode === 'image'; $('eyeOn').hidden = off; $('eyeOff').hidden = !off; }

