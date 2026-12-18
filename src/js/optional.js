// SPDX-License-Identifier: MIT
/* ============================================================ the optional features: a checklist, and hints
   What Datasetup can fetch but does not come with: the tag lists, the list of implied tags, the Japanese names, T5's
   vocabulary, the tagger, the model that erases, SAM and the program that runs a caption model. Each has its own
   panel or button already. The checklist puts them in one place: it shows which are on this computer (the server
   is asked each time it opens), and sets up the ticked ones one after another with the calls those panels use,
   after one question that names every licence. It opens by itself when Datasetup starts while something is
   missing, until its box is ticked, and from Settings > General at any time.
   A hint is one line shown where a feature is used before its download, with a button for that download. */
const optSize = (mb) => mb >= 1000 ? ltf('about {n} GB', { n: (mb / 1000).toFixed(1) }) : ltf('{n} MB', { n: Math.round(mb * 10) / 10 });
const optSleep = (ms) => new Promise(r => setTimeout(r, ms));
/* Start a set-up that runs as a job on the server, and wait until it has ended. */
async function optJob(start, status, id) {
  await samApi(start, 'POST');
  for (;;) { await optSleep(700); const j = await samApi(status), job = j.job || {}; if (job.running) { optChip(id, 'busy', job.step ? String(job.step) : lt('Working…')); continue; } if (job.error) throw new Error(job.error); return; }
}
const optTagModel = () => (optInfo.tagger.models.find(m => m.id === $('optTagModel').value) || optInfo.tagger.models[0] || { id: '', gb: 0, licence: '' });
/* id, megabytes still to fetch, state ('ok', 'part' or ''), what to run, and the licence line for the question. */
const OPT = [
  { id: 'dan', tick: true, mb: s => s.lists.danbooru.mb, state: s => s.lists.danbooru.have ? 'ok' : '', lic: () => lt('Danbooru tag list: public domain (the Unlicense), from DraconicDragon’s archive on GitHub. It includes adult terms.'),
    run: async () => { await api('/api/taglist/get?id=danbooru', { method: 'POST' }); await tcLoad(); } },
  { id: 'e6', tick: true, mb: s => s.lists.e621.mb, state: s => s.lists.e621.have ? 'ok' : '', lic: () => lt('e621 tag list: public domain (the Unlicense), from DraconicDragon’s archive on GitHub. It includes adult terms.'),
    run: async () => { await api('/api/taglist/get?id=e621', { method: 'POST' }); await tcLoad(); } },
  { id: 'imp', tick: true, mb: s => ['imp-danbooru', 'imp-e621'].reduce((a, k) => a + (s.know[k].have ? 0 : s.know[k].mb), 0) || 3.5, state: s => { const n = ['imp-danbooru', 'imp-e621'].filter(k => s.know[k].have).length; return n === 2 ? 'ok' : n ? 'part' : ''; },
    lic: () => lt('Implied tags: Danbooru’s list from the deepghs collection on Hugging Face, e621’s from DraconicDragon’s archive on GitHub.'),
    run: async () => { for (const k of ['imp-danbooru', 'imp-e621']) if (!optInfo.know[k].have) await api('/api/know/get?id=' + k, { method: 'POST' }); await impLoad(); } },
  { id: 'ja', mb: s => s.know.ja.mb, state: s => s.know.ja.have ? 'ok' : '', lic: () => lt('Japanese names for tags: p1atdev’s dataset on Hugging Face.'),
    run: async () => { await api('/api/know/get?id=ja', { method: 'POST' }); await trLoad(); } },
  { id: 't5', mb: s => s.t5.mb, state: s => s.t5.have ? 'ok' : '', lic: () => lt('T5 vocabulary: Google’s T5 v1.1 from Hugging Face, Apache License 2.0.'),
    run: async () => { await api('/api/tokens/get', { method: 'POST' }); tok.asked.t5 = false; if (S.tokKind === 't5') await tokFetch('t5'); } },
  { id: 'tag', mb: s => (s.tagger.model ? 0 : optTagModel().gb * 1000) + (s.tagger.python ? 0 : 1000), state: s => s.tagger.ready ? 'ok' : s.tagger.python || s.tagger.model || s.tagger.models.some(m => m.have) ? 'part' : '',
    lic: () => ltf('Auto-tagging: the model {id} under the {licence}; onnxruntime is Microsoft’s, under the MIT License; NVIDIA’s libraries, fetched only when an NVIDIA card is found, come under NVIDIA’s own licence terms.', { id: optTagModel().id, licence: licenceWords(optTagModel().licence) }),
    run: async () => { await optJob('/api/tagger/setup?' + new URLSearchParams({ get: optTagModel().id }), '/api/tagger', 'tag'); tgRefresh(); } },
  { id: 'lama', mb: s => s.eraser.model ? 0 : s.eraser.mb, state: s => s.eraser.ready ? 'ok' : s.eraser.python || s.eraser.model ? 'part' : '', lic: () => lt('Erasing: the LaMa model, Apache License 2.0, in the ONNX form published by Carve on Hugging Face. It runs with the tagger’s onnxruntime, which is set up as well if it is not there.'),
    run: async () => { await optJob('/api/eraser/setup', '/api/eraser', 'lama'); erRefresh(); } },
  { id: 'sam', mb: () => 5000, state: s => s.sam.ready ? 'ok' : s.sam.own_exists ? 'part' : '', lic: () => lt('SAM 3.1: Meta’s model under Meta’s SAM License, which is not an open-source licence: among other things it forbids military, weapons, nuclear and espionage uses, and requires that copies be passed on only under the same licence. PyTorch is installed to run it.'),
    run: async () => { await optJob('/api/sam/setup?model=', '/api/sam', 'sam'); samRefresh(); } },
  { id: 'cap', mb: () => 920, state: s => s.captioner.ready || s.captioner.own_ready ? 'ok' : s.captioner.own_exists ? 'part' : '', lic: () => lt('Auto-captioning: JamePeng’s build of llama-cpp-python, MIT License; NVIDIA’s CUDA libraries, fetched only when an NVIDIA card is found, come under NVIDIA’s own licence terms. No model is downloaded.'),
    run: async () => { await optJob('/api/captioner/setup?version=', '/api/captioner', 'cap'); cnRefresh(); } },
];
let optInfo = null, optBusy = false, optOnly = null;
function optChip(id, kind, text) { const c = $('os_' + id); c.className = 'ochip' + (kind ? ' ' + kind : ''); c.textContent = text; }
function optDraw(fresh) {
  const s = optInfo; if (!s) return;
  const sel = $('optTagModel');
  if (!sel.options.length && s.tagger.models.length) { for (const m of s.tagger.models) sel.append(new Option(`${m.id} (${m.gb} GB)`, m.id)); sel.value = s.tagger.models.some(m => m.id === 'wd-eva02-large-tagger-v3') ? 'wd-eva02-large-tagger-v3' : s.tagger.models[0].id; }
  $('optTagRow').hidden = s.tagger.ready || s.tagger.model || !s.tagger.models.length;
  for (const it of OPT) {
    const st = it.state(s), box = $('oc_' + it.id), row = box.closest('.oi');
    if (fresh) box.checked = st !== 'ok' && (optOnly ? optOnly.includes(it.id) : !!it.tick);
    box.style.visibility = st === 'ok' ? 'hidden' : ''; if (st === 'ok') box.checked = false; const other = row.querySelector('.side .linkish'); if (other) other.hidden = st === 'ok'; box.disabled = optBusy; row.classList.toggle('done', st === 'ok');
    if (!row.classList.contains('busy') && !row.classList.contains('bad')) optChip(it.id, st, st === 'ok' ? lt('Installed') : st === 'part' ? lt('Partly installed') : lt('Not installed'));
    const z = row.querySelector('.osz'); if (z) z.textContent = st === 'ok' ? '' : optSize(it.mb(s)) + ' · ';
  }
  // one box for all of them: ticked when every item still to fetch is ticked, a dash when only some are
  const can = OPT.filter(it => it.state(s) !== 'ok'), on = can.filter(it => $('oc_' + it.id).checked).length, all = $('optAll');
  all.checked = !!can.length && on === can.length; all.indeterminate = on > 0 && on < can.length; all.disabled = optBusy || !can.length;
  $('optAllOn').hidden = all.checked; $('optAllOff').hidden = !all.checked; $('optAllRow').style.visibility = can.length ? '' : 'hidden';
  const p = OPT.filter(it => $('oc_' + it.id).checked), mb = p.reduce((a, it) => a + it.mb(s), 0);
  $('optTotal').textContent = optBusy ? lt('Working through the selected items…') : p.length ? ltn(p.length, '{n} selected · {size} to download', '{n} selected · {size} to download', { size: optSize(mb) }) : lt('Nothing is selected.');
  $('bOptGo').disabled = optBusy || !p.length; sel.disabled = optBusy;
}
async function optRefresh(fresh) { if (!MS) return false; try { optInfo = await samApi('/api/optional'); } catch (e) { return false; } optDraw(fresh); return true; }
/* Open the checklist; `only` ticks just those items, for a hint that leads here. */
async function optOpen(only) {
  closePops(); optOnly = only || null; $('optNoServer').hidden = !!MS; $('optBody').hidden = !MS; $('popOpt').hidden = false;
  for (const r of document.querySelectorAll('#popOpt .oi')) r.classList.remove('busy', 'bad');
  await optRefresh(true);
}
async function optGo() {
  const p = OPT.filter(it => $('oc_' + it.id).checked); if (!p.length || optBusy) return;
  const q = ltn(p.length, 'Download and set up this {n} item? It keeps its owner’s licence and is not part of Datasetup.', 'Download and set up these {n} items? Each keeps its owner’s licence and is not part of Datasetup.') + '\n\n' + p.map(it => '• ' + it.lic()).join('\n') + '\n\n' + lt('This needs an internet connection, and the larger ones take several minutes.');
  if (await ask(q, [['yes', lt('Download'), true], ['no', lt('Cancel')]]) !== 'yes') return;
  $('popOpt').hidden = false; optBusy = true; optDraw();
  let failed = 0;
  for (const it of p) {
    const row = $('oc_' + it.id).closest('.oi'); row.classList.remove('bad'); row.classList.add('busy'); optChip(it.id, 'busy', lt('Working…'));
    try { await it.run(); row.classList.remove('busy'); $('oc_' + it.id).checked = false; }
    catch (e) { failed++; row.classList.remove('busy'); row.classList.add('bad'); optChip(it.id, 'bad', lt('Failed')); $('os_' + it.id).title = e.message || String(e); toast(e.message || String(e), true); }
    await optRefresh();
  }
  optBusy = false; await optRefresh(); optHints();
  if (!failed) toast(lt('The selected features are set up.'));
}
/* ---- hints: one line where a feature is used before its download */
const hintLater = new Set(); let optTyped = false;
const HINTS = {
  taglist: { slot: 'hintTags', on: () => MS && S.tcOn && optTyped && panelMode === 'image' && tcWanted().some(id => id !== 'file' && !tcLists.get(id)),
    text: () => lt('Suggestions come from this dataset’s own tags only. A tag list adds the rest.'), btn: () => lt('Download the list'), act: () => tcGet() },
  t5: { slot: 'hintTags', on: () => MS && S.tokKind === 't5' && tok.asked.t5 && !tok.t5 && panelMode === 'image',
    text: () => lt('T5 token counts need T5’s vocabulary, a file of 0.8 MB (Google, Apache License 2.0).'), btn: () => lt('Download (0.8 MB)'), act: () => tokGet() },
  tagger: { slot: 'hintAuto', on: () => MS && panelMode === 'auto' && tgInfo && !tgInfo.ready && !tgInfo.fixed && !(tgInfo.job && tgInfo.job.running),
    text: () => lt('Auto-tagging needs a tagging model and a Python that can run it. Datasetup can fetch both.'), btn: () => lt('Set up'), act: async () => { await optOpen(['tag']); optGo(); }, more: [() => lt('Choose a model'), () => openTagger()] },
};
function optHints() {
  const shown = {};
  for (const key in HINTS) { const h = HINTS[key]; if (shown[h.slot] || hintLater.has(key) || (S.hintOff || {})[key] || !h.on()) continue; shown[h.slot] = key; }
  for (const slot of ['hintTags', 'hintAuto']) { const el = $(slot), key = shown[slot] || '';
    if (el.dataset.key === key) continue; el.dataset.key = key; el.textContent = ''; el.hidden = !key; if (!key) continue;
    const h = HINTS[key], t = document.createElement('span'); t.className = 't'; t.textContent = h.text(); el.append(t);
    const b = (label, fn, cls) => { const x = document.createElement('button'); x.textContent = label; if (cls) x.className = cls; x.onclick = fn; el.append(x); return x; };
    b(h.btn(), h.act, 'primary').title = lt('Start this download. Where it has a licence, you are asked first.');
    if (h.more) b(h.more[0](), h.more[1]).title = lt('Open its own panel, with every choice.');
    b(lt('Not now'), () => { hintLater.add(key); optHints(); }).title = lt('Hide this hint until Datasetup is started again.');
    b(lt('Do not show again'), () => { setSetting('hintOff', Object.assign({}, S.hintOff, { [key]: true })); optHints(); }, 'linkish').title = lt('Hide this hint for good. Settings > General can bring the hints back.');
  }
}
function wireOptional() {
  for (const it of OPT) $('oc_' + it.id).onchange = () => optDraw();
  $('optAll').onchange = () => { const v = $('optAll').checked; for (const it of OPT) if (it.state(optInfo) !== 'ok') $('oc_' + it.id).checked = v; optDraw(); };
  $('optTagModel').onchange = () => optDraw();
  $('bOptGo').onclick = optGo; $('bOptLater').onclick = $('bOptClose').onclick = () => { $('popOpt').hidden = true; };
  $('bOptOpen').onclick = () => optOpen(); $('bHintsBack').onclick = () => { hintLater.clear(); setSetting('hintOff', {}); optHints(); toast(lt('The hints will be shown again.')); };
  $('bOptCap').onclick = openCaptioner; $('bOptSam').onclick = openSam; $('bOptComfy').onclick = openGen;
  // by itself at the start, while something is missing and the box has not been ticked (not in the automated checks)
  const asked = new URLSearchParams(location.search).get('optional') === '1';
  if (MS && !S.optHide && (!MS.test || asked)) optRefresh(true).then((ok) => { if (ok && OPT.some(it => it.state(optInfo) !== 'ok')) optOpen(); });
}
