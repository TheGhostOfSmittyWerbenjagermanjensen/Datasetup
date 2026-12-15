// SPDX-License-Identifier: MIT
/* ============================================================ colour picker */
/* Icons in this part that come from Lucide are covered by the notices at the top of the page (src/page.html). */
/* A small picker of our own, used wherever a colour is chosen, in place of the operating system's. It opens beside
   the swatch that asked for it and reports every change as it is made. */
const ICON_DOWN = '<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>', ICON_X = '<svg viewBox="0 0 24 24"><path d="M18 6 6 18"/> <path d="m6 6 12 12"/></svg>';
let cpState = null;
function hsvRgb(h, s, v) {
  const f = (n) => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); };
  return [f(5), f(3), f(1)];
}
function rgbHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, mx ? d / mx : 0, mx];
}
function rgbHex(r, g, b) { return '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join(''); }
function parseColor(text) {
  const t = String(text).trim().replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(t)) return '#' + t.toLowerCase();
  if (/^[0-9a-f]{3}$/i.test(t)) return '#' + [...t.toLowerCase()].map(c => c + c).join('');
  const m = /^(?:rgb\()?\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*\)?$/i.exec(String(text).trim());
  return m && m.slice(1).every(v => +v <= 255) ? rgbHex(+m[1], +m[2], +m[3]) : null;
}
function closeColorPicker() { if (cpState) { cpState = null; $('cp').hidden = true; } }
/* The operating system's picker: chosen in Settings, and used by itself whenever ours cannot be shown. */
function systemPicker(anchor, hex, onInput) {
  let el = $('cpNative');
  if (!el) { el = document.createElement('input'); el.type = 'color'; el.id = 'cpNative'; el.tabIndex = -1; el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;border:0;padding:0'; document.body.append(el); }
  const a = anchor.getBoundingClientRect(); el.style.left = Math.round(a.left) + 'px'; el.style.top = Math.round(a.bottom) + 'px';
  el.value = parseColor(hex) || '#ffffff'; el.oninput = () => onInput(el.value);
  try { if (el.showPicker) el.showPicker(); else el.click(); } catch (e) { el.click(); }
}
function openColorPicker(anchor, hex, onInput) {
  if (cpState && cpState.anchor === anchor) { closeColorPicker(); return; }
  if (S.sysPicker) { closeColorPicker(); systemPicker(anchor, hex, onInput); return; }
  try { ownPicker(anchor, hex, onInput); const r = $('cp').getBoundingClientRect(); if (r.width < 50 || r.height < 50) throw new Error('the picker did not appear'); }
  catch (e) { console.error(e); cpState = null; $('cp').hidden = true; systemPicker(anchor, hex, onInput); }
}
function ownPicker(anchor, hex, onInput) {
  const start = parseColor(hex) || '#ffffff', [r, g, b] = hexRgb(start), [h, s, v] = rgbHsv(r, g, b);
  cpState = { anchor, onInput, h, s, v };
  const el = $('cp'); el.hidden = false; $('cpMsg').textContent = '';
  const a = anchor.getBoundingClientRect(), w = el.offsetWidth, ht = el.offsetHeight;
  let x = a.right + 8; if (x + w > innerWidth - 6) x = a.left - w - 8; if (x < 6) x = clamp(a.left, 6, innerWidth - w - 6);
  el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(clamp(a.top - 20, 6, Math.max(6, innerHeight - ht - 6))) + 'px';
  cpShow(null);
}
/* Put the picker's current colour on screen; `from` is the field being typed in, which is left as typed. */
function cpShow(from) {
  const c = cpState, [r, g, b] = hsvRgb(c.h, c.s, c.v), sv = $('cpSV'), hue = $('cpHue');
  sv.style.backgroundColor = rgbHex(...hsvRgb(c.h, 1, 1));
  sv.firstElementChild.style.left = c.s * 100 + '%'; sv.firstElementChild.style.top = (1 - c.v) * 100 + '%'; sv.firstElementChild.style.background = rgbHex(r, g, b);
  hue.firstElementChild.style.left = c.h / 360 * 100 + '%'; hue.firstElementChild.style.background = rgbHex(...hsvRgb(c.h, 1, 1));
  if (from !== 'hex') $('cpHex').value = rgbHex(r, g, b);
  if (from !== 'rgb') { $('cpR').value = r; $('cpG').value = g; $('cpB').value = b; }
}
function cpSet(hex, from) {
  const [r, g, b] = hexRgb(hex), [h, s, v] = rgbHsv(r, g, b), c = cpState;
  if (s > 0 && v > 0) c.h = h;                               // a grey has no hue of its own: keep the one in use
  c.s = s; c.v = v; cpShow(from); c.onInput(hex);
}
function cpEmit() { const c = cpState; cpShow(null); c.onInput(rgbHex(...hsvRgb(c.h, c.s, c.v))); }
function wireColorPicker() {
  const drag = (el, fn) => el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); el.setPointerCapture(e.pointerId);
    const at = (m) => { const r = el.getBoundingClientRect(); fn(clamp((m.clientX - r.left) / r.width, 0, 1), clamp((m.clientY - r.top) / r.height, 0, 1)); cpEmit(); };
    const up = () => { el.removeEventListener('pointermove', at); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
    el.addEventListener('pointermove', at); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); at(e);
  });
  drag($('cpSV'), (x, y) => { cpState.s = x; cpState.v = 1 - y; });
  drag($('cpHue'), (x) => { cpState.h = Math.min(359.999, x * 360); });
  $('cpHex').oninput = () => { const hex = parseColor($('cpHex').value); if (hex && $('cpHex').value.trim().replace('#', '').length === 6) cpSet(hex, 'hex'); };
  for (const id of ['cpR', 'cpG', 'cpB']) $(id).oninput = () => { const v = ['cpR', 'cpG', 'cpB'].map(i => parseInt($(i).value, 10)); if (v.every(n => n >= 0 && n <= 255)) cpSet(rgbHex(...v), 'rgb'); };
  for (const id of ['cpHex', 'cpR', 'cpG', 'cpB']) { $(id).onkeydown = (e) => { if (e.key === 'Enter') closeColorPicker(); }; $(id).onblur = () => { if (cpState) cpShow(null); }; }
  for (const c of HL_COLORS) { const b = document.createElement('button'); b.style.background = c; b.title = c; b.onclick = () => cpSet(c, null); $('cpSw').append(b); }
  $('cpCopy').onclick = async () => { try { await navigator.clipboard.writeText($('cpHex').value); $('cpMsg').textContent = ltf('Copied {colour}', { colour: $('cpHex').value }); } catch (e) { $('cpMsg').textContent = lt('Copying was not allowed.'); } };
  $('cpPaste').onclick = async () => {
    let text = null; try { text = await navigator.clipboard.readText(); } catch (e) {}
    if (!cpState) return;                                   // closed while the browser was asked for the clipboard
    const hex = text === null ? null : parseColor(text);
    if (hex) { cpSet(hex, null); $('cpMsg').textContent = ''; } else $('cpMsg').textContent = text === null ? lt('Pasting was not allowed: type the colour instead.') : lt('That is not a colour (#rrggbb or r, g, b).');
  };
  $('cpDone').onclick = closeColorPicker;
  document.addEventListener('pointerdown', (e) => { if (cpState && !e.target.closest('#cp') && e.target !== cpState.anchor) closeColorPicker(); }, true);
  document.querySelectorAll('[data-color]').forEach(b => { const k = b.dataset.color; b.style.background = S[k]; b.onclick = (e) => { e.preventDefault(); openColorPicker(b, S[k], (hex) => setSetting(k, hex)); }; });
}

function applyTextLayout() {
  $('app').style.setProperty('--tw', clamp(S.tpanelW, 320, 1000) + 'px'); $('app').style.setProperty('--fw', clamp(S.filesW, 170, 900) + 'px');
  $('tagBox').style.height = clamp(S.tagBoxH, 60, 900) + 'px'; $('capBox').style.height = clamp(S.capBoxH, 60, 900) + 'px';
  $('allBox').style.height = clamp(S.allBoxH, 50, 600) + 'px'; $('someChips').style.height = clamp(S.someH, 60, 900) + 'px'; $('suggChips').style.height = clamp(S.autoH, 60, 900) + 'px';
  for (const [id, key] of [['pmBulk', 'bulkH'], ['pmCap', 'capH']]) $(id).style.height = S[key] ? clamp(S[key], 120, 4000) + 'px' : '';      // 0: as tall as what is in it
}
/* The text size of each part of the page, set under Settings in pixels: [setting, the part, the size its main text
   is drawn at as the page is made]. The main text is the tag and caption boxes in the first two and ordinary text
   in the rest. The whole part is scaled by what was asked over that size, so its other text and its controls keep
   their proportion to it. */
/* (The settings are named tsz…: under an earlier name they held per cent, and a value kept from then would be read
   as pixels.) */
const SIZES = [['tszImage', 'pmImage', 15], ['tszSel', 'pmSel', 15], ['tszBulk', 'pmBulk', 13], ['tszAuto', 'pmAuto', 13], ['tszCap', 'pmCap', 13], ['tszLow', 'lowSec', 13], ['tszFiles', 'files', 13], ['tszMasks', 'panel', 13]];
function applySizes() {
  for (const [key, id, base] of SIZES) {
    let v = Number(S[key]); if (!(v >= 8 && v <= 40)) { v = base; S[key] = base; showValue(key); }      // a value that is no size: the one it is made at
    $(id).style.zoom = v === base ? '' : String(v / base);
  }
}
/* The divider under a tab that has no box of its own to size: it sets how tall the tab is, and what is in the tab
   scrolls inside it; the part below takes the rest. Never taller than what the tab holds. Double-click: as tall as that. */
function dragFace(el, face, key) {
  el.title = lt('Drag to resize. Double-click to put it back to its usual size.'); el.style.cursor = '';
  el.addEventListener('dblclick', () => { setSetting(key, 0); });
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); el.setPointerCapture(e.pointerId);
    const z = parseFloat(face.style.zoom) || 1, from = e.clientY, was = face.offsetHeight, kept = face.style.height; face.style.height = ''; const most = face.scrollHeight; face.style.height = kept;
    const move = (m) => { const h = clamp(Math.round(was + (m.clientY - from) / z), 120, most); S[key] = h >= most ? 0 : h; applyTextLayout(); };
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); saveSettings(); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
}
/* Drag a divider: `key` is the setting it changes, `sign` which way the pointer makes it larger. */
function dragSize(el, key, axis, sign, lo, hi) {
  el.title = lt('Drag to resize. Double-click to put it back to its usual size.');
  el.addEventListener('dblclick', () => { setSetting(key, defaultOf(key)); });
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); el.setPointerCapture(e.pointerId);
    const from = axis === 'x' ? e.clientX : e.clientY, was = S[key];
    const move = (m) => { S[key] = clamp(Math.round(was + sign * ((axis === 'x' ? m.clientX : m.clientY) - from)), lo, hi); applyTextLayout(); };
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); saveSettings(); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
}
function wireTexts() {
  for (const kind in TEXT_KINDS) {
    const ta = textBox(kind);
    ta.addEventListener('beforeinput', () => { const e = curEntry(); if (e) textState(e)[kind].caret = ta.selectionStart; });
    ta.addEventListener('input', () => onTextInput(kind));
    ta.addEventListener('scroll', () => { ta.previousElementSibling.scrollTop = ta.scrollTop; });
    ta.addEventListener('focus', () => { lastTextKind = kind; updateUi(); });
    ta.addEventListener('keydown', (e) => {
      const c = comboOf(e);
      if (c === 'ctrl+z') { e.preventDefault(); textUndo(kind, false); }
      else if (c === 'ctrl+y' || c === 'ctrl+shift+z') { e.preventDefault(); textUndo(kind, true); }
    });
  }
  $('bTagCopy').onclick = () => copyText('tags'); $('bCapCopy').onclick = () => copyText('caption');
  $('bHlAdd').onclick = addHlGroup; $('bHlOpen').onclick = () => hlAll(true); $('bHlShut').onclick = () => hlAll(false);
  $('bWsMasks').onclick = () => setWorkspace('masks'); $('bWsTags').onclick = () => setWorkspace('tags');
  dragSize($('tgripW'), 'tpanelW', 'x', -1, 320, 1000);
  $('bTszReset').onclick = () => { for (const [key, , base] of SIZES) setSetting(key, base); toast(lt('The text sizes are as Datasetup is made again.')); };
  dragFace($('tgripBulk'), $('pmBulk'), 'bulkH'); dragFace($('tgripCapTab'), $('pmCap'), 'capH'); applySizes();
  dragSize($('tgripTags'), 'tagBoxH', 'y', 1, 60, 900); dragSize($('tgripCap'), 'capBoxH', 'y', 1, 60, 900);
  applyTextLayout(); renderHl(); kindOptions(); wireColorPicker();
}
async function copyText(kind) {
  const text = textBox(kind).value;
  try { await navigator.clipboard.writeText(text); toast(text ? lt('Copied.') : lt('There is nothing to copy.')); }
  catch (e) { toast(lt('The browser did not allow copying.'), true); }
}

