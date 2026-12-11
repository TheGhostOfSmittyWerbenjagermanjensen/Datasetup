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

/* A name or a tag inside a sentence, in the quotation marks of the language. */
function lq(s) { return ltf('“{x}”', { x: new String(s) }); }      // as an object, so that a tag that happens to read like one of the page's own texts is never translated
