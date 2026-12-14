// SPDX-License-Identifier: MIT
/* ---------------------------------------------------------------- letting go of a model
   The models Datasetup runs itself are each held by a helper: SAM's, the tagger's (which the model that erases
   shares) and the captioner's. A helper keeps its model on the graphics card until it is stopped, so each place a
   model is used has a button that stops its helper; the model loads again when it is next needed. The buttons are
   dimmed while their helper is not running, which the server is asked now and then while one of them is in view. */
let heldModels = {};
function heldShow(j) {
  heldModels = j || {};
  for (const b of document.querySelectorAll('button.eject')) { b.hidden = !MS; b.disabled = !heldModels[b.dataset.which] || (b.dataset.which === 'captioner' && !!acRun); }
}
async function heldRefresh() { if (!MS) { heldShow({}); return; } try { heldShow(await samApi('/api/models')); } catch (e) {} }
async function heldUnload(which) {
  try {
    heldShow(await samApi('/api/models/unload?which=' + which, 'POST'));
    toast(lt('The model was unloaded, and its memory on the graphics card is free. It loads again when it is next needed.'));
    if (which === 'captioner') cnRefresh();
  } catch (e) { toast(e.message, true); }
}
function wireUnload() {
  for (const b of document.querySelectorAll('button.eject')) b.onclick = () => heldUnload(b.dataset.which);
  heldRefresh();
  if (MS) setInterval(() => { if (!document.hidden && [...document.querySelectorAll('button.eject')].some(b => b.offsetParent)) heldRefresh(); }, 4000);
}
