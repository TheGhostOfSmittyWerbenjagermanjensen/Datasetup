// SPDX-License-Identifier: MIT
/* ============================================================ the sections of Settings */
/* Settings is a list of sections down the left with one section's settings beside it, and a box above both that
   finds a setting by its name or description in any section. The sections are the <section> elements of the
   panel; their names (data-name) make the list. A setting is hidden with the class "sHide", never with its own
   style, which other code uses to show and hide rows for reasons of its own. */
let secCur = '';
function secAll() { return [...document.querySelectorAll('#setBody section[data-sec]')]; }
function secShow(name) {
  const all = secAll(); if (!all.some(s => s.dataset.sec === name)) name = all[0].dataset.sec;
  secCur = name; $('setQ').value = ''; $('setBody').classList.remove('finding'); $('setNone').hidden = true;
  for (const el of document.querySelectorAll('#setBody .sHide')) el.classList.remove('sHide');
  for (const s of all) s.hidden = s.dataset.sec !== name;
  for (const b of $('setNav').children) { const on = b.dataset.sec === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); }
  $('setBody').scrollTop = 0;
  try { localStorage.setItem('datasetup.setSec', name); } catch (e) {}
}
/* Show the section that holds a control (an element, an id, or a setting's key). */
function secReveal(what) {
  const el = typeof what === 'string' ? ($(what) || document.querySelector(`#popSettings [data-k="${what}"], #popSettings [data-color="${what}"]`)) : what, s = el && el.closest('section[data-sec]');
  if (s && (s.hidden || $('setQ').value)) secShow(s.dataset.sec);
}
function secText(el) {
  let t = el.textContent + ' ' + (el.title || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.placeholder || '');
  for (const c of el.querySelectorAll('[title], [aria-label], [placeholder]')) t += ' ' + (c.title || '') + ' ' + (c.getAttribute('aria-label') || '') + ' ' + (c.placeholder || '');
  return t.toLowerCase();
}
function secFind() {
  const words = $('setQ').value.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) { secShow(secCur); return; }
  const hit = (t) => words.every(w => t.includes(w)); let any = false;
  $('setBody').classList.add('finding'); for (const b of $('setNav').children) { b.classList.remove('on'); b.setAttribute('aria-selected', 'false'); }
  for (const s of secAll()) {
    const whole = hit(s.dataset.name.toLowerCase()); let shown = false, head = null, headHit = false, headUsed = false;
    for (const el of s.children) {
      if (el.classList.contains('secName')) continue;
      if (el.tagName === 'H3') { if (head) head.classList.toggle('sHide', !headUsed); head = el; headHit = whole || hit(el.textContent.toLowerCase()); headUsed = false; continue; }
      const ok = headHit || whole || hit(secText(el)); el.classList.toggle('sHide', !ok); if (ok) { headUsed = true; shown = true; }
    }
    if (head) head.classList.toggle('sHide', !headUsed);
    s.hidden = !shown; any = any || shown;
  }
  $('setNone').hidden = any; $('setBody').scrollTop = 0;
}
/* The sections' names, in the list and above each section when finding: written again when the language changes. */
function secRelabel() {
  for (const s of secAll()) {
    const b = $('setNav').querySelector(`[data-sec="${s.dataset.sec}"]`), n = s.querySelector('.secName'); if (!b || !n) continue;
    b.textContent = n.textContent = s.dataset.name; b.title = s.dataset.name + ': ' + [...s.querySelectorAll('h3')].map(h => h.textContent.toLowerCase()).join(', ') + '.';
  }
}
function wireSections() {
  for (const s of secAll()) {
    const b = document.createElement('button'); b.dataset.sec = s.dataset.sec; b.setAttribute('role', 'tab'); b.onclick = () => secShow(s.dataset.sec); $('setNav').append(b);
    const n = document.createElement('div'); n.className = 'secName'; s.prepend(n);
  }
  secRelabel();
  let was = ''; try { was = localStorage.getItem('datasetup.setSec') || ''; } catch (e) {}
  secShow(was); $('setQ').addEventListener('input', secFind);
  $('bSettings').addEventListener('click', () => { if (!$('popSettings').hidden && $('setQ').value) secShow(secCur); });
}
