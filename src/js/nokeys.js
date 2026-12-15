// SPDX-License-Identifier: MIT
/* ============================================================ without the keyboard
   What the Masks workspace did only with a key held has a control on the tool's bar as well; the keys stay.
   - Select: New / Add says what a new shape does to the selection (Shift flips it while held), and a right-click on
     a point of an outline offers to remove it.
   - Brush, eraser, inpaint brush: with Straight lines on, each click joins to where the last stroke ended.
   - SAM click: with Collect points on, clicks place points and SAM waits for Run, which comes up beside the toggle.
   - A shape being placed, by the lasso or by Select: buttons to close it, to take back a point and to cancel. */
let selAdd = false, straight = false, samCollect = false;
function selAddShow() { $('bSelNew').classList.toggle('on', !selAdd); $('bSelAdd').classList.toggle('on', selAdd); }
/* A right-click on a point of the selection's outline: a menu for it. -> whether there was a point there. */
function selPointMenu(d, p, e) {
  if (!d.sel || d.sel.type !== 'region') return false;
  for (let i = d.sel.shapes.length - 1; i >= 0; i--) {
    const sh = d.sel.shapes[i], hit = hitShape(sh, p, false); if (!hit || hit.part !== 'point') continue;
    const menu = $('ctx'); menu.textContent = '';
    const item = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { menu.hidden = true; fn(); }; menu.append(b); };
    item(lt('Remove this point'), () => { if (sh.pts.length > 3) { sh.pts.splice(hit.idx, 1); d.sel.cov = null; d.samBlob = null; selChanged(d); } else toast(lt('A shape needs at least three points.')); });
    item(lt('Select none'), selectNone);
    ctxAt(e, menu); return true;
  }
  return false;
}
function straightShow() { for (const b of document.querySelectorAll('button.straight')) { b.classList.toggle('on', straight); b.setAttribute('aria-pressed', straight); } }
/* The points collected for SAM on this image, each {x, y, l: 1 this | 0 not this}. */
function samPend(d) { return (d && d.samPend) || []; }
function samCollectShow() {
  const n = samPend(doc).length;
  $('bSamCollect').classList.toggle('on', samCollect); $('bSamCollect').setAttribute('aria-pressed', samCollect);
  $('bSamRun').hidden = $('bSamPendClear').hidden = !samCollect || !n;
  $('bSamRun').textContent = ltf('Run ({n})', { n });
}
function samPoint(x, y, remove) {
  const d = doc, a = samArea(d); if (!a) { toast(lt(EMPTY_SEL)); return; }
  if (x < a.x || y < a.y || x >= a.x + a.w || y >= a.y + a.h) return;
  (d.samPend = d.samPend || []).push({ x, y, l: remove ? 0 : 1 }); samCollectShow(); requestDraw();
}
async function samRunPend() {
  const d = doc, pts = samPend(d).slice(), a = d && samArea(d); if (!d || !pts.length || !a) return;
  if (!pts.some(p => p.l === 1)) { toast(lt('Place at least one point on what you want: a left click.')); return; }
  await withBusy(lt('SAM is looking…'), async () => {
    const raw = await samCall(d, a, '/point', (img) => ({ points: pts.map(p => `${((p.x - a.x) / a.w * img.w).toFixed(1)},${((p.y - a.y) / a.h * img.h).toFixed(1)},${p.l}`).join(';') }));
    if (doc !== d) return;
    const mode = S.samMode, first = pts.find(p => p.l === 1), found = tidyFound(d, raw, first, a, mode === 'subtract' || mode === 'intersect');
    const res = combine(d, found, mode, a); pruneAreas(d);
    if (res === 'ok') { d.samQ = { pts, mode, id: d.stateId }; d.samPend = []; }
    else if (res === 'none') toast(lt('SAM found no object at those points.'));
    else if (res === 'same') toast(lt('What SAM found there changes nothing in the mask.'));
    samCollectShow(); requestDraw();
  });
}
function drawSamPend(ox, oy, scale) {
  if ($('bSamRun').hidden === (samCollect && samPend(doc).length > 0)) samCollectShow();      // another image came up
  if (tool !== 'sam' || !samCollect) return;
  for (const q of samPend(doc)) { const x = ox + q.x * scale, y = oy + q.y * scale;
    ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.2832); ctx.fillStyle = q.l ? '#62d48a' : '#ff6b6b'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.lineWidth = 1; }
}
/* While a shape is being placed point by point, its bar shows the three buttons in place of the hint. */
let placingShown = null;
function placingShow() {
  const on = !!(lasso && !lasso.dragging), where = on ? (lasso.purpose === 'select' ? 'sel' : 'lasso') : '';
  if (where === placingShown) return; placingShown = where;
  $('opts').style.minHeight = on ? $('opts').offsetHeight + 'px' : '';      // the bar keeps its height while the hint is away, or the image under the pointer would move
  for (const [k, hint] of [['lasso', 'lassoHint'], ['sel', 'selHint']]) { $(k + 'Placing').hidden = where !== k; $(hint).hidden = where === k; }
}
function wireNoKeys() {
  $('bSelNew').onclick = () => { selAdd = false; selAddShow(); }; $('bSelAdd').onclick = () => { selAdd = true; selAddShow(); }; selAddShow();
  for (const b of document.querySelectorAll('button.straight')) b.onclick = () => { straight = !straight; straightShow(); };
  $('bSamCollect').onclick = () => { samCollect = !samCollect; samCollectShow(); requestDraw(); };
  $('bSamRun').onclick = samRunPend; $('bSamPendClear').onclick = () => { if (doc) doc.samPend = []; samCollectShow(); requestDraw(); };
  for (const k of ['lasso', 'sel']) { const g = $(k + 'Placing'), [close, undo, cancel] = g.querySelectorAll('button');
    close.onclick = () => { if (lasso && lasso.pts.length >= 3) finishLasso(); else toast(lt('A shape needs at least three points.')); };
    undo.onclick = () => { if (!lasso) return; lasso.pts.pop(); if (!lasso.pts.length) lasso = null; requestDraw(); };
    cancel.onclick = cancelLasso; }
  samCollectShow(); placingShow();
}
