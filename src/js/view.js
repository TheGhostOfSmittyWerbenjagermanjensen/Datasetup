// SPDX-License-Identifier: MIT
/* ============================================================ view / drawing */
const canvas = $('view'), ctx = canvas.getContext('2d');
const ovCanvas = document.createElement('canvas'), ovCtx = ovCanvas.getContext('2d');
let view = { scale: 1, ox: 0, oy: 0 }, cssW = 1, cssH = 1, dpr = 1, drawQueued = false;
let pointer = { x: 0, y: 0, inside: false };

function resize() {
  const r = $('stage').getBoundingClientRect(); dpr = window.devicePixelRatio || 1;
  cssW = Math.max(1, r.width); cssH = Math.max(1, r.height);
  if (doc && doc.view === view) reseat(doc);
  canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
  draw();                                                    // at once: a canvas is emptied by a change of size, and waiting a frame shows it blank
}
let topInset = 0;                  // the height of the bars lying over the top of the image area (selection, crop)
function fitFor(d, w, h, inset) { const hh = Math.max(40, h - inset), s = Math.min(w / d.w, hh / d.h) * 0.95; return { scale: s, ox: (w - d.w * s) / 2, oy: inset + (hh - d.h * s) / 2, cw: w, ch: h, ci: inset }; }
/* The space for the image changed (the window, a panel, or a bar opening over it). An image that was fitted to the
   old space is fitted to the new one; one that was zoomed or moved keeps its zoom and its place relative to the middle. */
function reseat(d) {
  const v = d.view; if (!v || !(v.cw > 1) || (v.cw === cssW && v.ch === cssH && v.ci === topInset)) return;
  const f = fitFor(d, v.cw, v.ch, v.ci || 0);
  if (Math.abs(v.scale - f.scale) < 1e-6 && Math.abs(v.ox - f.ox) < 0.5 && Math.abs(v.oy - f.oy) < 0.5) Object.assign(v, fitFor(d, cssW, cssH, topInset));
  else { v.ox += (cssW - v.cw) / 2; v.oy += (cssH - v.ch) / 2; v.cw = cssW; v.ch = cssH; v.ci = topInset; }
}
function setInset() {
  const n = ($('selBar').hidden ? 0 : $('selBar').offsetHeight) + ($('cropBar').hidden ? 0 : $('cropBar').offsetHeight);
  if (n === topInset) return;
  topInset = n; if (doc && doc.view === view) { reseat(doc); requestDraw(); }
}
function fitView() {
  if (!doc) return;
  view = doc.view = fitFor(doc, cssW, cssH, topInset);
  updateUi(); requestDraw();
}
function zoomAt(cx, cy, factor) {
  if (!doc) return;
  const ns = clamp(view.scale * factor, 0.02, 64), k = ns / view.scale;
  view.ox = cx - (cx - view.ox) * k; view.oy = cy - (cy - view.oy) * k; view.scale = ns;
  updateUi(); requestDraw();
}
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rebuildOverlay(x0, y0, x1, y1) {
  if (!doc) return;
  const W = doc.w, H = doc.h, m = doc.mask;
  if (x0 === undefined) { x0 = 0; y0 = 0; x1 = W - 1; y1 = H - 1; }
  x0 = clamp(x0 | 0, 0, W - 1); y0 = clamp(y0 | 0, 0, H - 1); x1 = clamp(x1 | 0, 0, W - 1); y1 = clamp(y1 | 0, 0, H - 1);
  const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w <= 0 || h <= 0) return;
  const img = ovCtx.createImageData(w, h), px = img.data, mode = S.viewMode, op = S.viewOpacity / 100;
  const [cr, cg, cb] = hexRgb(S.viewColor), [sr, sg, sb] = hexRgb(S.selColor), picked = doc.sel && doc.sel.type === 'objects' ? doc.sel.cov : null;
  for (let y = 0; y < h; y++) {
    let i = (y0 + y) * W + x0, p = y * w * 4;
    for (let x = 0; x < w; x++, i++, p += 4) {
      const v = m[i];
      if (picked && picked[i] && mode !== 'mask') { px[p] = sr; px[p + 1] = sg; px[p + 2] = sb; px[p + 3] = Math.max(v, 60) * Math.max(op, 0.6); continue; }
      if (mode === 'mask') { px[p] = px[p + 1] = px[p + 2] = v; px[p + 3] = 255; }
      else if (mode === 'dim') { px[p + 3] = (255 - v) * op; }
      else { px[p] = cr; px[p + 1] = cg; px[p + 2] = cb; px[p + 3] = v * op; }
    }
  }
  ovCtx.putImageData(img, x0, y0);
}
function requestDraw() { if (!drawQueued) { drawQueued = true; requestAnimationFrame(draw); } }
function draw() {
  drawQueued = false;
  inpTick();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#101216'; ctx.fillRect(0, 0, cssW, cssH);
  if (!doc) return;
  const { scale, ox, oy } = view, dw = doc.w * scale, dh = doc.h * scale;
  ctx.fillStyle = '#2a2d35'; ctx.fillRect(ox, oy, dw, dh);
  ctx.imageSmoothingEnabled = scale < 3;
  if ((S.viewMode !== 'mask' || ws === 'tags') && doc.bmp) ctx.drawImage(doc.bmp, ox, oy, dw, dh);
  if (S.viewMode !== 'image' && ws !== 'tags') ctx.drawImage(ovCanvas, ox, oy, dw, dh);
  ctx.strokeStyle = '#4a5060'; ctx.lineWidth = 1; ctx.strokeRect(ox - 0.5, oy - 0.5, dw + 1, dh + 1);
  if (crop) drawCrop();
  if (ws === 'tags') return;
  inpDraw(ox, oy, dw, dh);                                   // the image alone: no mask, selection or brush
  if (doc.sel && doc.sel.type === 'region') {
    const shapes = doc.sel.shapes;
    if (shapes.length === 1) {                                 // shade the part actions will not touch
      ctx.beginPath(); if (!doc.sel.inv) ctx.rect(ox, oy, dw, dh);
      shapeOutline(shapes[0]).forEach((q, i) => { const x = ox + q.x * scale, y = oy + q.y * scale; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath();
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fill('evenodd');
    }
    for (const sh of shapes) drawShape(sh, ox, oy, scale, S.selColor, tool === 'select' || tool === 'sam');
  }
  if (doc.sel && doc.sel.type === 'objects' && S.selAnts) drawAreaOutline(doc, ox, oy, scale);
  if (selDrag) drawShape({ kind: 'rect', x0: selDrag.x0, y0: selDrag.y0, x1: selDrag.x1, y1: selDrag.y1 }, ox, oy, scale, S.selColor, false);
  drawLasso(ox, oy, scale); drawSamPend(ox, oy, scale); placingShow();
  if (tool === 'sam' && doc.samQ && doc.samQ.id === doc.stateId) for (const q of doc.samQ.pts) {     // the points behind the last SAM answer
    const x = ox + q.x * scale, y = oy + q.y * scale;
    ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.2832); ctx.fillStyle = q.l ? '#62d48a' : '#ff6b6b'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#000'; ctx.stroke(); ctx.lineWidth = 1;
  }
  if (tool === 'inpaint' && inpStroke && inpStroke.shape) {             // a box or a lasso being dragged
    const q = inpStroke; ctx.lineWidth = 1.5; ctx.setLineDash(q.shape === 'box' ? [5, 4] : []); ctx.strokeStyle = q.on ? '#3fe88a' : '#ff8a8a'; ctx.beginPath();
    if (q.shape === 'box') ctx.rect(ox + Math.min(q.x0, q.x) * scale, oy + Math.min(q.y0, q.y) * scale, Math.abs(q.x - q.x0) * scale, Math.abs(q.y - q.y0) * scale);
    else q.pts.forEach((p, i) => i ? ctx.lineTo(ox + p.x * scale, oy + p.y * scale) : ctx.moveTo(ox + p.x * scale, oy + p.y * scale));
    ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
  }
  if (pointer.inside && tool === 'inpaint' && S.inpShape === 'brush' && !panning) {
    const r = S.inpSize / 2 * scale; ctx.lineWidth = 1;
    ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.arc(pointer.x, pointer.y, r + 1, 0, 6.2832); ctx.stroke();
    ctx.strokeStyle = '#3fe88a'; ctx.beginPath(); ctx.arc(pointer.x, pointer.y, r, 0, 6.2832); ctx.stroke();
  }
  if (pointer.inside && (tool === 'brush' || tool === 'eraser') && !panning) {
    const r = S.size / 2 * scale, hard = r * (1 - S.soft / 100);
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.arc(pointer.x, pointer.y, r + 1, 0, 6.2832); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(pointer.x, pointer.y, r, 0, 6.2832); ctx.stroke();
    if (S.soft > 0 && hard > 1) { ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(pointer.x, pointer.y, hard, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]); }
  }
}

