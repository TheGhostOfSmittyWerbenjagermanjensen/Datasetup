// SPDX-License-Identifier: MIT
/* ============================================================ toast / busy */
let toastTimer = 0;
function toast(msg, isErr) {
  const t = $('toast'); t.textContent = msg; t.className = isErr ? 'err' : ''; t.style.display = 'block';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.style.display = 'none'; }, isErr ? 7000 : 3200);
}
async function withBusy(label, fn) {
  $('busy').textContent = label; $('busy').style.display = 'block';
  await nextFrame();
  try { return await fn(); }
  catch (e) { console.error(e); toast(String(e && e.message || e), true); }
  finally { $('busy').style.display = 'none'; }
}

