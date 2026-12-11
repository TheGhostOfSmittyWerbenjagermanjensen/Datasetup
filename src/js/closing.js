// SPDX-License-Identifier: MIT
/* ============================================================ closing */
/* The server stops itself once no Datasetup page is open. Each page says it is here every 20 seconds and says
   goodbye when it closes; a reload says hello again before the server's short wait is over. */
const CLIENT = Math.random().toString(36).slice(2) + Date.now().toString(36);
let serverSeen = !!MS, exiting = false, presenceTimer = 0;
function serverBase() { return MS ? '' : (serverSeen ? samBase() : null); }
function serverPresence() {
  clearInterval(presenceTimer);
  const b = serverBase(); if (b === null) return;
  if (!S.stopServer) { fetch(`${b}/forget?id=${CLIENT}`, { method: 'POST' }).catch(() => {}); return; }
  const hello = () => { fetch(`${b}/ping?id=${CLIENT}`, { method: 'POST', keepalive: true }).catch(() => {}); };
  hello(); presenceTimer = setInterval(hello, 20000);
}
window.addEventListener('pagehide', () => { const b = serverBase(); if (b !== null && S.stopServer) navigator.sendBeacon(`${b}/bye?id=${CLIENT}${exiting ? '&now=1' : ''}`); });
function ask(text, buttons) {
  return new Promise(resolve => {
    const tx = $('dlgText'); tx.textContent = '';                 // plain text, with any web address made into a link
    for (const part of String(text).split(/(https:\/\/[^\s]+)/)) { if (/^https:\/\//.test(part)) { const a = document.createElement('a'); a.href = part; a.target = '_blank'; a.rel = 'noopener'; a.textContent = part; tx.append(a); } else tx.append(part); }
    const box = $('dlgBtns'); box.textContent = '';
    const done = (v) => { $('dlg').hidden = true; resolve(v); };
    $('dlg')._done = done;
    for (const [value, label, primary] of buttons) { const b = document.createElement('button'); b.textContent = label; b.dataset.value = value; if (primary) b.className = 'primary'; b.onclick = () => done(value); box.append(b); }
    $('dlg').hidden = false; box.querySelector('.primary, button').focus();
  });
}
/* A question answered by typing: resolves to the text, or null when cancelled. */
async function askText(text, value, okLabel) {
  const inp = $('dlgInput'); inp.hidden = false; inp.value = value || '';
  const p = ask(text, [['ok', okLabel || lt('OK'), true], ['cancel', lt('Cancel')]]);
  inp.focus(); inp.select();
  inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('dlg')._done('ok'); } };
  const a = await p; inp.hidden = true;
  return a === 'ok' ? inp.value : null;
}
async function exitApp() {
  endStroke(); cancelLasso();
  const n = dirtyEntries().length;
  if (n && S.warnUnsaved) {
    const a = await ask(ltn(n, '{n} image has unsaved changes.', '{n} images have unsaved changes.'), [['save', lt('Save all and exit'), true], ['discard', lt('Exit without saving')], ['cancel', lt('Cancel')]]);
    if (a === 'cancel') return;
    if (a === 'save') { await saveAll(); if (anyDirty()) { toast(lt('Some changes could not be saved, so Datasetup is still open.'), true); return; } }
    if (a === 'discard') await recForget();                // left behind on purpose: nothing to offer next time
  }
  exiting = true;
  const b = serverBase(), stops = b !== null && S.stopServer;
  if (stops) { try { await fetch(`${b}/bye?id=${CLIENT}&now=1`, { method: 'POST', keepalive: true }); } catch (e) {} }
  $('closedText').textContent = (stops ? lt('The server has been told to stop.') + ' ' : b !== null ? lt('The server is still running (you turned off stopping it in Settings).') + ' ' : '') + lt('You can close this tab.');
  $('closed').hidden = false;
  window.close();                                // works when the browser allows a page to close itself
}

