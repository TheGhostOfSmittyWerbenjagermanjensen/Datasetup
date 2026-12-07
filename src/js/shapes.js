// SPDX-License-Identifier: MIT
/* ============================================================ shapes: boxes and outlines that can be moved and resized */
/* {kind:'rect', x0, y0, x1, y1} or {kind:'free'|'poly'|'spline', pts}. All in mask pixels. */
function shapeOutline(s) {
  if (s.kind === 'rect') { const a = Math.min(s.x0, s.x1), b = Math.min(s.y0, s.y1), c = Math.max(s.x0, s.x1), e = Math.max(s.y0, s.y1); return [{ x: a, y: b }, { x: c, y: b }, { x: c, y: e }, { x: a, y: e }]; }
  return s.kind === 'spline' ? splinePoints(s.pts) : s.pts;
}
function shapeBox(s) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of shapeOutline(s)) { if (q.x < x0) x0 = q.x; if (q.x > x1) x1 = q.x; if (q.y < y0) y0 = q.y; if (q.y > y1) y1 = q.y; }
  return { x0, y0, x1, y1 };
}
function shapeClone(s) { return s.kind === 'rect' ? Object.assign({}, s) : { kind: s.kind, pts: s.pts.map(q => ({ x: q.x, y: q.y })) }; }
/* `orig` carried from box `a` to box `b`: a move when they are the same size, a stretch otherwise. */
function shapeFit(orig, a, b) {
  const fx = (b.x1 - b.x0) / Math.max(1e-6, a.x1 - a.x0), fy = (b.y1 - b.y0) / Math.max(1e-6, a.y1 - a.y0);
  const mx = (x) => b.x0 + (x - a.x0) * fx, my = (y) => b.y0 + (y - a.y0) * fy;
  if (orig.kind === 'rect') return { kind: 'rect', x0: mx(Math.min(orig.x0, orig.x1)), y0: my(Math.min(orig.y0, orig.y1)), x1: mx(Math.max(orig.x0, orig.x1)), y1: my(Math.max(orig.y0, orig.y1)) };
  return { kind: orig.kind, pts: orig.pts.map(q => ({ x: mx(q.x), y: my(q.y) })) };
}
function pointInShape(s, x, y) {
  const o = shapeOutline(s); let inside = false;
  for (let i = 0, j = o.length - 1; i < o.length; j = i++) { const a = o[i], b = o[j]; if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside; }
  return inside;
}
/* Where a resize handle is drawn and taken hold of: a little outside the shape's box, so it never sits on the outline
   or on one of the shape's own points. In mask pixels; the distance out follows the handle size setting. */
function handleSize() { return clamp(+S.handleSize || 7, 5, 40); }
function handleAt(b, fx, fy) { const out = (handleSize() / 2 + 6) / view.scale; return { x: b.x0 + (b.x1 - b.x0) * fx + (fx * 2 - 1) * out, y: b.y0 + (b.y1 - b.y0) * fy + (fy * 2 - 1) * out }; }
const HANDLES = [['nw', 0, 0], ['n', 0.5, 0], ['ne', 1, 0], ['e', 1, 0.5], ['se', 1, 1], ['s', 0.5, 1], ['sw', 0, 1], ['w', 0, 0.5]];
/* What of a shape is under the pointer: one of its points, a resize handle, its outline, or its inside. A point is
   looked for first, so one that sits on a resize handle can still be taken hold of and moved away. */
function hitShape(s, p, handlesOnly) {
  const b = shapeBox(s), tol = Math.max(8, handleSize() / 2 + 4) / view.scale, pointed = s.kind === 'poly' || s.kind === 'spline';
  if (pointed && !handlesOnly) for (let i = s.pts.length - 1; i >= 0; i--) if (Math.abs(p.x - s.pts[i].x) <= tol && Math.abs(p.y - s.pts[i].y) <= tol) return { part: 'point', idx: i };
  for (const [id, fx, fy] of HANDLES) { const h = handleAt(b, fx, fy); if (Math.abs(p.x - h.x) <= tol && Math.abs(p.y - h.y) <= tol) return { part: 'handle', id }; }
  if (handlesOnly) return null;
  if (pointed) { const e = nearestOnOutline(s, p); if (e && e.dist <= 6 / view.scale) return { part: 'edge', after: e.after, x: e.x, y: e.y }; }
  return pointInShape(s, p.x, p.y) ? { part: 'inside' } : null;
}
/* The place on a lines or curve shape's outline nearest to p: {x, y, dist, after} - `after` is the index of the point
   the place comes after, so a new point there goes in at after + 1. */
function nearestOnOutline(s, p) {
  const n = s.pts.length; if (n < 2) return null;
  let best = null;
  const tryRun = (run, after) => {
    for (let k = 0; k + 1 < run.length; k++) {
      const a = run[k], c = run[k + 1], vx = c.x - a.x, vy = c.y - a.y, L = vx * vx + vy * vy;
      const t = L ? clamp(((p.x - a.x) * vx + (p.y - a.y) * vy) / L, 0, 1) : 0, x = a.x + vx * t, y = a.y + vy * t, dist = Math.hypot(p.x - x, p.y - y);
      if (!best || dist < best.dist) best = { x, y, dist, after };
    }
  };
  if (s.kind === 'poly') for (let i = 0; i < n; i++) tryRun([s.pts[i], s.pts[(i + 1) % n]], i);
  else for (let i = 0; i < n; i++) {                          // the curve between point i and the next one, as splinePoints draws it
    const q = s.pts, a = q[(i - 1 + n) % n], b = q[i], c = q[(i + 1) % n], d = q[(i + 2) % n], run = [];
    const steps = Math.max(6, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / 2));
    for (let k = 0; k <= steps; k++) { const t = k / steps, t2 = t * t, t3 = t2 * t;
      run.push({ x: 0.5 * ((2 * b.x) + (-a.x + c.x) * t + (2 * a.x - 5 * b.x + 4 * c.x - d.x) * t2 + (-a.x + 3 * b.x - 3 * c.x + d.x) * t3),
                 y: 0.5 * ((2 * b.y) + (-a.y + c.y) * t + (2 * a.y - 5 * b.y + 4 * c.y - d.y) * t2 + (-a.y + 3 * b.y - 3 * c.y + d.y) * t3) }); }
    tryRun(run, i);
  }
  return best;
}
let edit = null;                     // a shape being moved or resized: {orig, box, hit, start, apply(shape), done()}
function beginEdit(shape, hit, p, apply, done) { edit = { orig: shapeClone(shape), box: shapeBox(shape), hit, start: { x: p.x, y: p.y }, apply, done }; }
function moveEdit(p) {
  const e = edit, a = e.box, dx = p.x - e.start.x, dy = p.y - e.start.y; let out;
  if (e.hit.part === 'inside') out = shapeFit(e.orig, a, { x0: a.x0 + dx, y0: a.y0 + dy, x1: a.x1 + dx, y1: a.y1 + dy });
  else if (e.hit.part === 'point') { out = shapeClone(e.orig); out.pts[e.hit.idx] = { x: e.orig.pts[e.hit.idx].x + dx, y: e.orig.pts[e.hit.idx].y + dy }; }
  else {
    const b = Object.assign({}, a), id = e.hit.id;
    // the edge moves by as much as the pointer has: the handle is held where it was taken, a little outside the box
    if (id.includes('w')) b.x0 = Math.min(a.x0 + dx, a.x1 - 4); if (id.includes('e')) b.x1 = Math.max(a.x1 + dx, a.x0 + 4);
    if (id.includes('n')) b.y0 = Math.min(a.y0 + dy, a.y1 - 4); if (id.includes('s')) b.y1 = Math.max(a.y1 + dy, a.y0 + 4);
    out = shapeFit(e.orig, a, b);
  }
  e.apply(out); requestDraw();
}
function drawShape(s, ox, oy, scale, colour, handles) {
  const o = shapeOutline(s); if (o.length < 2) return;
  ctx.beginPath(); o.forEach((q, i) => { const x = ox + q.x * scale, y = oy + q.y * scale; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath();
  ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.stroke(); ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]); ctx.lineDashOffset = S.selAnts ? -antsPhase : 0; ctx.strokeStyle = colour; ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.lineWidth = 1;
  if (!handles) return;
  const b = shapeBox(s);
  const hs = handleSize(), half = hs / 2;
  for (const [, fx, fy] of HANDLES) { const h = handleAt(b, fx, fy), x = ox + h.x * scale, y = oy + h.y * scale; ctx.fillStyle = '#fff'; ctx.fillRect(x - half, y - half, hs, hs); ctx.strokeStyle = '#000'; ctx.strokeRect(x - half - 0.5, y - half - 0.5, hs + 1, hs + 1); }
  if (s.kind === 'poly' || s.kind === 'spline') for (const q of s.pts) { const x = ox + q.x * scale, y = oy + q.y * scale; ctx.fillStyle = '#5aa9ff'; ctx.beginPath(); ctx.arc(x, y, half, 0, 6.2832); ctx.fill(); ctx.strokeStyle = '#000'; ctx.stroke(); }
}

