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
/* The same for a small file the server fetches: the note also says how much of it has arrived. */
async function withDownload(fn) {
  let on = true;
  (async () => { while (on) { await new Promise(r => setTimeout(r, 400)); if (!on) break; try { busyBytes(await samApi('/api/fetching')); } catch (e) {} } })();
  try { return await withBusy(lt('Downloading…'), fn); } finally { on = false; }
}
function busyBytes(f) {
  if (!f || !f.on) return;
  const mb = n => (n / 1e6).toFixed(1);
  $('busy').textContent = f.total ? ltf('Downloading… {got} of {total} MB', { got: mb(f.got), total: mb(f.total) }) : ltf('Downloading… {got} MB', { got: mb(f.got) });
}

/* A name or a tag inside a sentence, in the quotation marks of the language. */
function lq(s) { return ltf('“{x}”', { x: new String(s) }); }      // as an object, so that a tag that happens to read like one of the page's own texts is never translated
