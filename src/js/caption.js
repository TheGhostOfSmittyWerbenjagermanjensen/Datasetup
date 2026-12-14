// SPDX-License-Identifier: MIT
/* ============================================================ auto-captioning */
/* The fifth face of the right panel. A vision-language model writes a caption for each picture from your
   instructions, in which {tags} stands for the image's tags: they anchor the caption to what is known about the
   picture. The model is reached through the server (see datasetup_server.py, "the captioner"). A caption either
   goes straight into the image's caption text, or is held here for review; either way it is only text in memory
   until Save, and taking it into the caption is a step for Undo. */
const capNew = new Map();                  // rel -> the caption the model wrote, waiting for review
let cnVersions = null;
let capEra = -1, acRun = null, cnInfo = null, cnTyped = false, cnPoll = 0, cnWas = false;
function acTargets() { const c = curEntry(); return S.acScope === 'all' ? state.entries.slice() : S.acScope === 'filtered' ? state.entries.filter(e => !e.hide) : S.acScope === 'selected' ? pickedEntries() : c ? [c] : []; }
/* What the model wrote, without its thinking: a <think> block, or everything up to a stray </think>. */
function stripThink(text) { return String(text).replace(/<think(ing)?>[\s\S]*?<\/think(ing)?>/gi, '').replace(/^[\s\S]*<\/think(ing)?>/i, '').trim(); }
/* The instructions for one image: {tags}, {caption} and {name} are filled in. The model is given the tags only
   where {tags} is written. */
function acPrompts(e) {
  const t = texts.get(e.rel), tags = t && t.tags.loaded ? joinTags(tagsOf(t.tags.text)) : '', cap = t && t.caption.loaded ? t.caption.text.trim() : '';
  const fill = (s) => String(s).replace(/\{tags\}/gi, tags || '(none)').replace(/\{caption\}/gi, cap || '(none)').replace(/\{name\}/gi, e.stem || e.name);
  return { system: fill(S.acSystem), user: fill(S.acUser).trim() || 'Write a caption for this image.' };
}
async function acPicture(e) {
  const blob = await backend.readImage(e), side = S.acSide | 0;
  let out = blob;
  if (side || !/^image\/(jpeg|png|webp)$/.test(blob.type)) {
    const bmp = await bitmap(blob), s = side ? Math.min(1, side / Math.max(bmp.width, bmp.height)) : 1, w = Math.max(1, Math.round(bmp.width * s)), h = Math.max(1, Math.round(bmp.height * s));
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, w, h); bmp.close();
    out = await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
  }
  return new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => bad(r.error); r.readAsDataURL(out); });
}
/* The settings under Advanced that have been given a value; an empty box is left to the model. */
const AC_ADV = [['acTopP', 'top_p'], ['acTopK', 'top_k'], ['acMinP', 'min_p'], ['acTypP', 'typical_p'], ['acRepeat', 'repeat_penalty'], ['acPresence', 'presence_penalty'], ['acFrequency', 'frequency_penalty'], ['acSeed', 'seed'], ['acMiroTau', 'mirostat_tau'], ['acMiroEta', 'mirostat_eta']];
/* Which of them are set, as [the control, its name]: a box with anything in it, a list moved off its first choice. */
function acAdvSet() {
  const out = [];
  for (const k of AC_ADV.map(a => a[0]).concat(['acMiro', 'acThink', 'acEffort', 'acStop'])) { const el = document.querySelector(`#acAdv [data-k=${k}]`);
    if (String(S[k]).trim() !== (k === 'acMiro' ? '0' : k === 'acThink' || k === 'acEffort' ? 'auto' : '')) out.push([el, acNameOf(el)]); }
  return out;
}
function acNameOf(el) { const s = el.closest('label, .brow').querySelector('span'); return s.textContent.replace(/\s*[(（][^()（）]*[)）]\s*$/, ''); }
/* A section's count of what is set: the chip in its heading, whose tooltip names them, and an outline on each. */
function acBadge(id, set) {
  const b = $(id), sec = b.closest('details');
  b.hidden = !set.length; b.textContent = set.length ? ltf('{n} set', { n: set.length }) : '';
  b.title = set.length ? ltf('Set here: {list}', { list: set.map(x => x[1]).join(', ') }) : '';
  const on = new Set(set.map(x => x[0])); for (const el of sec.querySelectorAll('input, select')) el.classList.toggle('isset', on.has(el));
}
function acSampling() {
  const out = {};
  for (const [k, name] of AC_ADV) { const v = parseFloat(String(S[k]).replace(',', '.')); if (String(S[k]).trim() !== '' && isFinite(v)) out[name] = v; }
  if (S.acMiro !== '0') out.mirostat_mode = parseInt(S.acMiro, 10); else { delete out.mirostat_tau; delete out.mirostat_eta; }
  const stop = String(S.acStop).split('|').filter(t => t.trim()).map(t => t.replace(/\\n/g, '\n')); if (stop.length) out.stop = stop;
  if (S.acThink !== 'auto') out.think = S.acThink;
  if (S.acEffort !== 'auto' && S.acThink !== 'off') out.effort = S.acEffort;
  return out;
}
async function captionOne(e, run) {
  const p = acPrompts(e), r = await fetch('/api/caption', { method: 'POST', headers: { 'X-MS-Token': MS.token, 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ system: p.system, user: p.user, image: await acPicture(e), max_tokens: S.acMax, temperature: S.acTemp, run: run || '' }, acSampling())) });
  if (!r.ok) { const err = new Error((await r.text()).slice(0, 400) || ltf('The server answered {status}', { status: r.status })); err.fatal = r.status !== 400; throw err; }
  const j = await r.json(); let text = stripThink(j.text);
  if (S.acOneLine) text = text.replace(/\s*[\r\n]+\s*/g, ' ').trim();          // trainers read a caption file as one line
  if (j.stopped) { const err = new Error(lt('Stopped.')); err.stopped = true; throw err; }
  if (!text) throw new Error(j.finish === 'length' ? lt('the model used up its length before writing anything (it may have spent it thinking): raise Max tokens') : lt('the model wrote nothing'));
  return text;
}
/* The caption text after a new one is taken in, by the rule for images that already have one. */
function acJoin(old, fresh, how) { const o = String(old).trim(); return how === 'append' && o ? o + ' ' + fresh : fresh; }
function acSet(e, text, items) {
  const T = textState(e).caption; if (text === T.text) return;
  items.push({ e, kind: 'caption', before: T.text, after: text });
  T.undo.push({ text: T.text, c: 0 }); if (T.undo.length > 300) T.undo.shift(); T.redo.length = 0; T.at = 0; T.text = text;
  updateRow(e); if (e === curEntry()) { const ta = textBox('caption'); ta.value = T.text; renderBack('caption'); textInfo('caption'); }
}
async function acGo() {
  if (acRun) return;
  if (!MS) { toast(lt('Captions are written through Datasetup’s server.'), true); return; }
  if (!cnInfo) await cnRefresh(true);
  if (!cnInfo || !cnInfo.ready) { openCaptioner(); return; }
  if (cnInfo.remote && S.acRemoteOk !== cnInfo.url) {
    if (await ask(ltf('The model’s server is at {url}, which is not this computer or your local network. Each image, with its tags and your instructions, will be sent there. Go ahead?', { url: cnInfo.url }), [['yes', lt('Send'), true], ['no', lt('Cancel')]]) !== 'yes') return;
    setSetting('acRemoteOk', cnInfo.url);
  }
  let list = acTargets(); if (!list.length) { toast(lt('There are no images to caption.'), true); return; }
  await withBusy(lt('Reading the text files…'), async () => { for (const e of list) { const t = textState(e); if (!t.tags.loaded || !t.caption.loaded) { try { await loadTexts(e); } catch (err) {} } } });
  const how = S.acHave, total = list.length;
  if (how === 'skip') list = list.filter(e => !textState(e).caption.text.trim());
  if (!list.length) { toast(total === 1 ? lt('This image already has a caption. Change “If captioned” to replace it or add to it.') : ltf('All {n} images already have a caption. Change “If captioned” to replace them or add to them.', { n: total })); return; }
  let todo = S.acReview ? list.filter(e => !capNew.has(e.rel)) : list; if (!todo.length) todo = list;
  const run = acRun = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), n: todo.length, i: 0, stop: false, failed: 0, began: Date.now(), era: textsEra, items: [] }; let fatal = '', last = '';
  acRuns.add(run.id); drawPanels(); acLivePoll();
  for (const e of todo) {
    if (run.stop || run.era !== textsEra) break;
    try {
      acLiveName = e.rel;
      const text = await captionOne(e, run.id); if (run.era !== textsEra) break;
      if (S.acReview) capNew.set(e.rel, text);
      else { capNew.delete(e.rel); acSet(e, acJoin(textState(e).caption.text, text, how), run.items); if (S.acSave) await saveTexts(e); }
    } catch (err) { if (err.stopped) { run.stop = true; break; } if (err.fatal || err instanceof TypeError) { fatal = err.message || String(err); break; } run.failed++; last = `${e.name}: ${err.message}`; }
    run.i++; showPanels();
  }
  acRun = null; acLivePoll(true);
  if (run.items.length) { bulkUndo.push({ label: lt('Captions from the model'), again: () => lt('Captions from the model'), items: run.items }); if (bulkUndo.length > 200) bulkUndo.shift(); bulkRedo.length = 0; applyFilter(); updateUi(); }
  drawPanels();
  const ok = run.i - run.failed;
  if (fatal) { toast(ltf('The captioner stopped: {why}', { why: fatal }) + (ok ? ' ' + ltn(ok, '{n} caption had been written.', '{n} captions had been written.') : ''), true); cnRefresh(false); }
  else toast((run.stop ? lt('Stopped.') + ' ' : '') + (S.acReview ? ltn(ok, '{n} caption written, waiting for your review.', '{n} captions written, waiting for your review.') : S.acSave ? ltn(ok, '{n} caption written and saved.', '{n} captions written and saved.') : ltn(ok, '{n} caption written. Nothing is written to disk until you save.', '{n} captions written. Nothing is written to disk until you save.')) + (run.failed ? ' ' + ltf('{n} failed ({last}).', { n: run.failed, last }) : ''), !!run.failed);
}
/* Take reviewed captions into the caption text: of this image with the rule given, or of every image waiting. */
async function acApply(entries, how, sure) {
  const list = entries.filter(e => capNew.has(e.rel)); if (!list.length) return;
  const n = await applyBulk(list.length === 1 ? lt('Caption from the model') : lt('Captions from the model'), list, 'caption', (text, e) => acJoin(text, capNew.get(e.rel), how), sure);
  if (n || list.every(e => acJoin(textState(e).caption.text, capNew.get(e.rel), how) === textState(e).caption.text)) { for (const e of list) capNew.delete(e.rel); showPanels(); }
}
function drawCap() {
  if (capEra !== textsEra) { capNew.clear(); capEra = textsEra; }
  const cur = curEntry(), n = { image: cur ? 1 : 0, selected: pickedEntries().length, filtered: state.entries.filter(e => !e.hide).length, all: state.entries.length };
  for (const [id, k, word] of [['bAcImage', 'image', lt('This image')], ['bAcSelected', 'selected', ltf('Selected ({n})', { n: n.selected })], ['bAcFiltered', 'filtered', ltf('Filtered ({n})', { n: n.filtered })], ['bAcAll', 'all', ltf('All ({n})', { n: n.all })]]) { $(id).classList.toggle('on', S.acScope === k); $(id).textContent = word; }
  const st = $('acState'), j = cnInfo;
  st.innerHTML = `<span class="dot ${!MS ? '' : j && j.ready ? 'ok' : j && (j.problems || []).length ? 'bad' : ''}"></span>`;
  st.append(!MS ? lt('Captions are written through Datasetup’s server. Start Datasetup with its launcher and open this page there.')
    : !j ? lt('Checking the captioner…') : j.fixed ? ltf('Ready: {what}', { what: j.fixed }) : j.ready ? (j.remote ? ltf('{using} (not on this computer)', { using: j.using }) : j.using + '') : (j.problems || [])[0] || lt('The captioner is not set up yet.'));
  st.title = st.textContent; $('bAcSetup').hidden = !MS;
  acContextShow(); acLoadShow();
  for (const [id, k] of [['acSystem', 'acSystem'], ['acUser', 'acUser']]) if (document.activeElement !== $(id)) $(id).value = S[k];
  $('acSaveBox').hidden = !!S.acReview;
  if ($('acAdv').open !== !!S.acAdvOpen) $('acAdv').open = !!S.acAdvOpen;
  if ($('acLiveBox').open !== !!S.acLiveOpen) $('acLiveBox').open = !!S.acLiveOpen;
  acBadge('acAdvN', acAdvSet());
  const targets = acTargets(), waiting = targets.filter(e => capNew.has(e.rel));
  $('bAcRun').hidden = !!acRun; $('bAcStop').hidden = !acRun; $('bAcStop').disabled = !!(acRun && acRun.stop); $('bAcRun').disabled = !MS || !targets.length;
  $('bAcRun').textContent = targets.length > 1 ? ltf('Write captions ({n})', { n: S.acReview && waiting.length && waiting.length < targets.length ? targets.length - waiting.length : targets.length }) : lt('Write a caption');
  const pr = $('acProg'); pr.textContent = '';
  if (acRun) {
    const bar = document.createElement('progress'); bar.max = acRun.n; bar.value = acRun.i; pr.append(bar);
    const left = acRun.i ? (Date.now() - acRun.began) / acRun.i * (acRun.n - acRun.i) / 1000 : 0;
    pr.append(acRun.i ? (acRun.n - acRun.i > 0 && left >= 5 ? (left >= 90 ? ltf('{i} of {n} · about {min} min left', { i: acRun.i, n: acRun.n, min: Math.round(left / 60) }) : ltf('{i} of {n} · about {s} s left', { i: acRun.i, n: acRun.n, s: Math.round(left) })) : ltf('{i} of {n}', { i: acRun.i, n: acRun.n })) : acRun.n > 1 ? ltf('1 of {n}: the first takes longer while the model loads…', { n: acRun.n }) : lt('Writing… the first takes longer while the model loads'));
  } else if (waiting.length && targets.length > 1) pr.append(ltf('{n} waiting for review', { n: waiting.length }));
  const mine = cur && capNew.has(cur.rel), box = $('acNew'), T = cur && texts.get(cur.rel), now = T && T.caption.loaded ? T.caption.text : '';
  $('acNewSec').hidden = !mine;
  if (mine && document.activeElement !== box) box.value = capNew.get(cur.rel);
  $('bAcAdd').hidden = !now.trim(); $('bAcUse').textContent = now.trim() ? lt('Replace caption') : lt('Use as caption');
  $('bAcAllUse').hidden = waiting.length < 2; $('bAcAllUse').textContent = ltf('Apply all {n}', { n: waiting.length });
  $('acNow').textContent = now.trim() || (cur ? lt('This image has no caption yet.') : ''); $('acNow').classList.toggle('none', !now.trim());
}
/* The live feed: what the captioner does and writes, as it happens, asked of the server a few times a second while a
   run is on and the box is open (in the tab, or in the pop-up text box). Nothing in it is taken away: each image has
   its heading, then what the helper said while it loaded the model and read the picture, then the thinking, the
   caption and how fast it went, and the next image follows under it. Clear empties it. */
let acLiveTimer = 0, acLiveSeen = '', acLiveName = '', acLogSeen = 0, acFeedSkip = 0;
const acRuns = new Set();               // the runs this page started: only their captions are shown
const acFeed = { done: [], cur: null };
function acLiveWanted() { return $('acLiveBox').open || !!(big && big.el.contains($('acLive'))); }
function acLiveBody(j) {
  const mark = (s) => '— ' + s + ' —\n';
  if (j.thinking) return mark(lt('Thinking')) + j.thinking.trim() + (j.text ? '\n\n' + mark(lt('Caption')) + j.text.replace(/^\s+/, '') : '');
  let t = j.text.replace(/^\s*<think(ing)?>\s*/i, ''); const at = t.search(/<\/think(ing)?>/i);
  if (at >= 0) return mark(lt('Thinking')) + t.slice(0, at).trim() + '\n\n' + mark(lt('Caption')) + t.slice(at).replace(/^<\/think(ing)?>\s*/i, '');
  return t;
}
function acLiveSpeed(j) {
  return (j.wait ? ltf('First token after {s} s', { s: j.wait }) + ' · ' : '') + (j.pieces ? ltf('About {n} tokens in {s} s', { n: j.pieces, s: j.seconds }) + (j.rate ? ' · ' + ltf('{rate} tokens a second', { rate: j.rate }) : '') : ltf('{s} s so far', { s: j.seconds }))
    + (j.done ? ' · ' + (j.finish === 'stopped' ? lt('stopped') : j.finish === 'length' ? lt('cut off at Max tokens') : lt('finished')) : '');
}
function acFeedBlock(c) { return '=== ' + c.name + ' ===\n' + c.lines.join('\n') + (c.body ? (c.lines.length ? '\n\n' : '') + c.body : '') + (c.foot ? '\n\n' + c.foot : ''); }
function acLiveShow() {
  const box = $('acLive'), text = acFeed.done.concat(acFeed.cur ? [acFeedBlock(acFeed.cur)] : []).join('\n\n\n'), low = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  if (text !== acLiveSeen) { acLiveSeen = text; box.value = text; if (low) box.scrollTop = box.scrollHeight; }
}
async function acLivePoll(once) {
  clearTimeout(acLiveTimer); acLiveTimer = 0;
  if (!MS || !acLiveWanted()) return;
  try {
    const j = await (await api('/api/caption/live?after=' + acLogSeen)).json();
    if (j.n && j.n !== acFeedSkip && acRuns.has(j.run)) {
      if (!acFeed.cur || acFeed.cur.n !== j.n) {
        if (acFeed.cur) { acFeed.done.push(acFeedBlock(acFeed.cur)); if (acFeed.done.length > 80) acFeed.done.shift(); }
        acFeed.cur = { n: j.n, name: acLiveName || lt('caption'), lines: j.worker ? [] : [lt('Waiting for the model…')], body: '', foot: '' };
      }
      const c = acFeed.cur;
      for (const [k, line] of j.lines || []) if (k > acLogSeen) { acLogSeen = k; c.lines.push(line); }
      c.body = acLiveBody(j); c.foot = j.done ? acLiveSpeed(j) : '';
    }
    acLiveShow();
    $('acLiveNote').textContent = !acFeed.cur ? lt('Nothing has happened yet. Start a caption and what the captioner does and writes appears here.') : acFeed.cur.n === j.n ? acLiveSpeed(j) : acFeed.cur.foot;
  } catch (e) {}
  if (acRun && !once) acLiveTimer = setTimeout(() => acLivePoll(), 400);
}
/* How Datasetup loads the model, in the tab as well as in the set-up: [the box here, its name in the set-up kept by
   the server, the set-up's own box, how its value is written]. A change here is saved at once, and the set-up's boxes
   follow, as these follow the set-up. */
const AC_LOAD = [['alHandler', 'handler', 'cnHandler'], ['alGpu', 'gpu', 'cnGpu', 'n'], ['alBatch', 'batch', 'cnBatch', 'n'], ['alUbatch', 'ubatch', 'cnUbatch', 'n'], ['alImgTok', 'image_tokens', 'cnImgTok', 'n'],
  ['alCkpt', 'checkpoints', 'cnCkpt', 'n'], ['alThreads', 'threads', 'cnThreads', 'n'], ['alMainGpu', 'main_gpu', 'cnMainGpu', 'n'], ['alFlash', 'flash', 'cnFlash'], ['alMmap', 'mmap', 'cnMmap'],
  ['alMlock', 'mlock', 'cnMlock', 'b'], ['alKqv', 'kqv', 'cnKqv', 'b'], ['alSwa', 'swa', 'cnSwa'], ['alVerbose', 'verbose', 'cnVerbose', 'b'], ['alDevice', 'device', 'cnDevice'], ['alDtype', 'dtype', 'cnDtype']];
const AC_LOAD_DEF = { handler: '', gpu: -1, batch: 0, ubatch: 0, image_tokens: 0, checkpoints: -1, threads: 0, main_gpu: 0, flash: 'auto', mmap: 'auto', mlock: false, kqv: true, swa: 'auto', verbose: false, device: 'auto', dtype: 'auto' };
const acLoadKeys = (mode) => AC_LOAD.filter(a => (a[1] === 'device' || a[1] === 'dtype') === (mode === 'hf'));
function acLoadShow() {
  const j = cnInfo || {}, own = !j.fixed && (j.mode === 'llama' || j.mode === 'hf');
  $('acLoad').hidden = !own; if (!own) return;
  $('acLoadLlama').hidden = j.mode !== 'llama'; $('acLoadHf').hidden = j.mode !== 'hf';
  if ($('acLoad').open !== !!S.acLoadOpen) $('acLoad').open = !!S.acLoadOpen;
  const hs = $('alHandler'), from = $('cnHandler');
  if (hs.options.length !== from.options.length || [...hs.options].some((o, i) => o.value !== from.options[i].value || o.textContent !== from.options[i].textContent)) { hs.textContent = ''; for (const o of from.options) hs.append(new Option(o.textContent, o.value)); }
  const shown = (v, how) => how === 'b' ? (v ? 'on' : 'off') : String(v);
  for (const [id, key, cn, how] of AC_LOAD) { const el = $(id), v = j[key] == null ? AC_LOAD_DEF[key] : j[key]; el.title = $(cn).title;
    if (document.activeElement !== el) { el.value = shown(v, how); fitNumber(el); } }
  acBadge('acLoadN', acLoadKeys(j.mode).filter(([, key, , how]) => shown(j[key] == null ? AC_LOAD_DEF[key] : j[key], how) !== shown(AC_LOAD_DEF[key], how)).map(([id]) => [$(id), acNameOf($(id))]));
}
/* Every loading choice back to its default, saved in one go. */
function acLoadReset() {
  const body = { quick: true }; for (const [, key] of acLoadKeys((cnInfo || {}).mode)) body[key] = AC_LOAD_DEF[key];
  acLoadQueue = acLoadQueue.then(async () => {
    try { cnTyped = false; cnShow(await (await api('/api/captioner/use', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json()); toast(lt('Every loading choice is back to its default.')); }
    catch (e) { toast(e.message, true); acLoadShow(); }
  });
  return acLoadQueue;
}
let acLoadQueue = Promise.resolve();
function acLoadSet(id, key, how) {
  const el = $(id), v = how === 'n' ? parseInt(el.value, 10) || 0 : how === 'b' ? el.value === 'on' : el.value;
  acLoadQueue = acLoadQueue.then(async () => {             // one after another: each is saved on top of the one before
    try { cnTyped = false; cnShow(await (await api('/api/captioner/use', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [key]: v, quick: true }) })).json()); }
    catch (e) { toast(e.message, true); acLoadShow(); }
  });
  return acLoadQueue;
}
/* The model's context beside Max tokens: a box to set it when Datasetup runs a GGUF file, and otherwise what the
   model's server or the model's own files say, to read only. Nothing is shown when nobody says. */
function acContextShow() {
  const c = cnInfo && cnInfo.context && cnInfo.context.value ? cnInfo.context : null, box = $('acCtxBox'), el = $('acCtx'), warn = $('acCtxWarn');
  box.hidden = !c; warn.hidden = true; if (!c) return;
  if (document.activeElement !== el || el.readOnly) el.value = c.value;
  el.readOnly = c.kind !== 'set'; fitNumber(el);
  $('acCtxNote').textContent = c.kind === 'loaded' ? lt('tokens, as the server loaded the model') : c.kind === 'set' ? lt('tokens, for all the model holds') : lt('tokens at most, for this model');
  const holds = lt('The context is everything the model holds for one caption, in tokens: the instructions, the picture, its thinking and the caption.');
  box.title = holds + ' ' + (c.kind === 'set' ? lt('It has to be larger than Max tokens. Changing it loads the model again, and a larger one takes more memory.')
    : c.kind === 'loaded' ? lt('This is what the model’s server loaded the model with. Change it in that program, where the model is loaded.')
    : c.kind === 'model' ? lt('This is the most the model can take, as its files say. It cannot be changed.')
    : lt('This is the most the model can take. Its server may have loaded it with less; change that in that program.'));
  if (c.kind === 'max' ? S.acMax > c.value : S.acMax >= c.value) { warn.hidden = false; warn.textContent = ltf('Max tokens ({max}) leaves no room in the context ({context}) for the instructions and the picture. Lower Max tokens, or raise the context.', { max: S.acMax, context: c.value }); }
}
async function acContextSet() {
  const el = $('acCtx'), v = clamp(parseInt(el.value, 10) || 0, 1024, 262144);
  if (!cnInfo || !cnInfo.context || cnInfo.context.kind !== 'set' || v === cnInfo.context.value) { acContextShow(); return; }
  try { cnTyped = false; cnShow(await (await api('/api/captioner/use', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ctx: v, quick: true }) })).json()); toast(lt('The context is changed. The model loads again with the next caption.')); }
  catch (e) { toast(e.message, true); acContextShow(); }
}
/* ----- setting the captioner up: the address of a server, or a model's files and a Python that can run them */
function openCaptioner() { closePops(); $('popCap').hidden = false; cnTyped = false; cnRefresh(true); }
async function cnRefresh(probe) {
  const state = $('cnState');
  $('cnNoServer').hidden = !!MS; $('cnBody').style.display = MS ? '' : 'none';
  if (!MS) { state.innerHTML = '<span class="dot"></span>'; state.append(lt('This page was opened straight from disk.')); return; }
  try { cnShow(await samApi('/api/captioner' + (probe ? '?probe=1' : ''))); }
  catch (e) { state.innerHTML = '<span class="dot bad"></span>'; state.append(ltf('The server did not answer: {why}', { why: e.message })); }
}
function cnMode() { return $('bCnLlama').classList.contains('on') ? 'llama' : $('bCnHf').classList.contains('on') ? 'hf' : 'server'; }
function cnShowMode(m) { if (m !== 'llama' && m !== 'hf') m = 'server'; for (const [b, box, k] of [['bCnServer', 'cnServer', 'server'], ['bCnLlama', 'cnLlama', 'llama'], ['bCnHf', 'cnHf', 'hf']]) { $(b).classList.toggle('on', m === k); $(box).hidden = m !== k; } }
function cnShow(j) {
  cnInfo = j;
  const state = $('cnState'), fixed = !!j.fixed;
  state.innerHTML = `<span class="dot ${j.ready ? 'ok' : (j.problems || []).length ? 'bad' : ''}"></span>`;
  state.append(fixed ? ltf('Ready: {what} (chosen when the server was started).', { what: j.fixed }) : j.ready ? ltf('Ready: {what}.', { what: j.using }) + (j.how ? ' ' + ltf('Loaded with {how}.', { how: j.how }) : j.mode === 'hf' && j.hf_device ? ' ' + ltf('It will run on {device}.', { device: deviceWords(j.hf_device === 'mps' ? lt('Apple silicon') : j.hf_device) }) : '') : lt('Not ready yet.'));
  $('cnBody').style.display = fixed ? 'none' : '';
  const typing = cnTyped || $('popCap').contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName);
  if (!typing) {
    cnShowMode(j.mode);
    $('cnUrl').value = j.url || ''; $('cnModel').value = j.model || ''; $('cnKey').value = ''; $('cnKey').placeholder = j.has_key ? lt('a key is saved; type a new one to replace it') : lt('only if the server asks for one');
    $('cnFolder').value = j.folder || ''; $('cnGguf').value = j.gguf || ''; $('cnMmproj').value = j.mmproj || ''; $('cnCtx').value = j.ctx; $('cnGpu').value = j.gpu;
    $('cnHfFolder').value = j.hf_folder || ''; $('cnHfModel').value = j.hf_model || ''; $('cnDevice').value = j.device || 'auto'; $('cnDtype').value = j.dtype || 'auto';
    $('cnBatch').value = j.batch || 0; $('cnUbatch').value = j.ubatch || 0; $('cnImgTok').value = j.image_tokens || 0; $('cnCkpt').value = j.checkpoints == null ? -1 : j.checkpoints; $('cnThreads').value = j.threads || 0; $('cnMainGpu').value = j.main_gpu || 0; $('cnFlash').value = j.flash || 'auto'; $('cnMmap').value = j.mmap || 'auto'; $('cnMlock').value = j.mlock ? 'on' : 'off'; $('cnKqv').value = j.kqv === false ? 'off' : 'on'; $('cnSwa').value = j.swa || 'auto'; $('cnVerbose').value = j.verbose ? 'on' : 'off';
  }
  $('bCnKeyClear').hidden = !j.has_key;
  const dl = $('cnModels'); dl.textContent = ''; for (const m of (j.models || [])) dl.append(new Option(m, m));
  const hs = $('cnHandler'), was = typing ? hs.value : j.handler || ''; hs.textContent = ''; hs.append(new Option(j.own_template === false ? lt('Automatic (from the file name)') : lt('Automatic (the model’s own template)'), ''));
  for (const h of new Set((j.handlers || []).concat(was ? [was] : []))) hs.append(new Option(h, h)); hs.value = was;
  $('cnRemote').hidden = !j.remote;
  const prob = $('cnProblems'); prob.textContent = '';
  for (const t of (j.problems || [])) { const d = document.createElement('div'); d.textContent = t; prob.append(d); }
  for (const t of (j.warnings || [])) { const d = document.createElement('div'); d.textContent = t; d.style.color = 'var(--warn)'; prob.append(d); }
  if ((j.devices || []).length && !(j.warnings || []).length) { const d = document.createElement('div'); d.style.color = 'var(--muted)'; d.textContent = ltf('It can run on: {devices}', { devices: j.devices.join('; ') }); prob.append(d); }
  for (const t of (j.notes || [])) { const d = document.createElement('div'); d.textContent = t; d.style.color = 'var(--muted)'; prob.append(d); }
  if (j.mode === 'server' && j.ready && (j.models || []).length) { const d = document.createElement('div'); d.style.color = 'var(--muted)'; d.textContent = ltn(j.models.length, 'The server offers {n} model: {list}', 'The server offers {n} models: {list}', { list: j.models.slice(0, 6).join(', ') + (j.models.length > 6 ? '…' : '') }); prob.append(d); }
  $('cnLogBox').hidden = !(j.log && j.log.length); $('cnLog').textContent = (j.log || []).join('\n');
  const job = j.job || {}, jb = $('cnJob'); jb.hidden = !(job.running || job.error || job.done); jb.textContent = '';
  if (job.running) { jb.append((job.step || lt('Working')) + (job.detail ? ': ' + job.detail : '')); if (job.percent != null) { const pr = document.createElement('progress'); pr.max = 100; pr.value = job.percent; jb.append(pr); } }
  else if (job.error) jb.append(ltf('Stopped: {why}', { why: job.error })); else if (job.done) jb.append(j.ready ? lt('Done. Datasetup’s own llama-cpp-python is in place.') : lt('Done. Datasetup’s own llama-cpp-python is in place; now give the model’s two files above.'));
  jb.style.color = job.error && !job.running ? 'var(--warn)' : '';
  $('bCnCancel').style.display = job.running ? '' : 'none'; $('bCnUse').disabled = !!job.running;
  const vs = $('cnVersion'), had = vs.value, list = [''].concat((cnVersions || []).filter(v => v !== j.llama_version));
  if (vs.options.length !== list.length) { vs.textContent = ''; for (const v of list) vs.append(new Option(v ? (v === (cnVersions || [])[0] ? ltf('{version} (the newest)', { version: v }) : v) : ltf('{version} (tested with Datasetup)', { version: j.llama_version }), v)); vs.value = list.includes(had) ? had : ''; }
  cnOwnShow();
  $('bCnRemove').style.display = j.own_exists && !job.running ? '' : 'none'; $('bCnRemove').textContent = j.own_gb ? ltf('Remove Datasetup’s own set-up (frees {gb} GB)', { gb: j.own_gb }) : lt('Remove Datasetup’s own set-up');
  $('bCnUnload').hidden = !(j.mode !== 'server' && j.loaded);
  clearTimeout(cnPoll);
  if (job.running) cnPoll = setTimeout(() => cnRefresh(false), 700);
  else if (cnWas) { cnWas = false; if (job.done) toast(lt('The captioner’s set-up finished.')); else if (job.error) toast(ltf('The captioner’s set-up stopped: {why}', { why: job.error }), true); cnRefresh(true); return; }
  cnWas = !!job.running;
  if (panelMode === 'caption') showPanels();
}
async function cnUse(extra) {
  if (!MS) return;
  cnTyped = false;
  const body = Object.assign({ mode: cnMode(), url: $('cnUrl').value, model: $('cnModel').value, key: $('cnKey').value, folder: $('cnFolder').value, gguf: $('cnGguf').value, mmproj: $('cnMmproj').value,
    handler: $('cnHandler').value, ctx: $('cnCtx').value, gpu: $('cnGpu').value, batch: $('cnBatch').value, ubatch: $('cnUbatch').value, image_tokens: $('cnImgTok').value, checkpoints: $('cnCkpt').value, threads: $('cnThreads').value, main_gpu: $('cnMainGpu').value,
    hf_folder: $('cnHfFolder').value, hf_model: $('cnHfModel').value, device: $('cnDevice').value, dtype: $('cnDtype').value,
    flash: $('cnFlash').value, mmap: $('cnMmap').value, mlock: $('cnMlock').value === 'on', kqv: $('cnKqv').value !== 'off', swa: $('cnSwa').value, verbose: $('cnVerbose').value === 'on' }, extra || {});
  if (document.activeElement && $('popCap').contains(document.activeElement)) document.activeElement.blur();
  await withBusy(lt('Checking…'), async () => { cnShow(await (await api('/api/captioner/use', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json()); });
  if (cnInfo && cnInfo.ready) toast(lt('The captioner is ready.'));
}
/* What the own set-up's button would do, given the version chosen beside it. */
function cnOwnShow() {
  const j = cnInfo || {}, job = j.job || {}, want = $('cnVersion').value || j.llama_version, other = j.own_ready && j.own_version && j.own_version !== want;
  $('bCnOwn').textContent = !j.own_ready ? lt('Set up inside Datasetup') : j.own_needs_nvidia && !other ? lt('Install NVIDIA’s CUDA libraries (about 700 MB)') : other ? ltf('Change from {from} to {to}', { from: j.own_version, to: want }) : j.uses_own ? ltf('Datasetup’s own set-up is in use ({version})', { version: j.own_version || want }) : lt('Use Datasetup’s own set-up');
  $('bCnOwn').disabled = !!job.running || !!(j.own_ready && j.uses_own && !other && !j.own_needs_nvidia);
}
async function cnLook() {
  await withBusy(lt('Asking GitHub…'), async () => { const r = await samApi('/api/captioner/versions', 'POST'); if (r.error) { toast(r.error, true); return; } cnVersions = r.versions || []; if (cnInfo) cnShow(cnInfo);
    toast(cnVersions.length ? (cnVersions[0] === r.tested ? lt('The tested version is the newest.') : ltf('{n} versions have a build for this computer; the newest is {newest}.', { n: cnVersions.length, newest: cnVersions[0] })) : lt('No version has a ready-made build for this computer and this Python.'), !cnVersions.length); });
}
async function cnOwn() {
  if (!MS) return;
  const j = cnInfo || {}, version = $('cnVersion').value, want = version || j.llama_version, other = j.own_ready && j.own_version && j.own_version !== want;
  if (j.own_ready && !other && j.own_needs_nvidia) {
    if (await ask(lt('Datasetup’s own set-up has no NVIDIA libraries, so the model runs on the processor and not on the graphics card. Fetch NVIDIA’s CUDA runtime libraries into it (about 700 MB, from PyPI, under NVIDIA’s own licence terms)?'), [['yes', lt('Download'), true], ['no', lt('Cancel')]]) !== 'yes') return;
    $('popCap').hidden = false; cnTyped = false;
    try { cnShow(await samApi('/api/captioner/setup?' + new URLSearchParams({ version: '' }), 'POST')); } catch (e) { toast(ltf('Could not start: {why}', { why: e.message }), true); }
    return;
  }
  if (j.own_ready && !other) { $('cnFolder').value = ''; cnTyped = true; await cnUse({ mode: 'llama', folder: '' }); return; }
  if (other) {
    if (await ask(ltf('Replace llama-cpp-python {from} in Datasetup’s own set-up with {to}?', { from: j.own_version, to: want }) + (version ? ' ' + lt('That version has not been tried with Datasetup; you can change back afterwards.') : ''), [['yes', lt('Change'), true], ['no', lt('Cancel')]]) !== 'yes') return;
  } else if (await ask((version ? ltf('Datasetup will make a Python environment in its own folder and install llama-cpp-python {version} (not the version tested with Datasetup) into it: JamePeng’s ready-made build, from his releases on GitHub, under the MIT License (about 220 MB).', { version: want }) : ltf('Datasetup will make a Python environment in its own folder and install llama-cpp-python {version} into it: JamePeng’s ready-made build, from his releases on GitHub, under the MIT License (about 220 MB).', { version: want })) + ' ' + lt('On a computer with an NVIDIA card it also installs NVIDIA’s CUDA runtime libraries from PyPI (about 700 MB), which come under NVIDIA’s own licence terms. No model is downloaded. This needs an internet connection and takes a few minutes.'), [['yes', lt('Set up'), true], ['no', lt('Cancel')]]) !== 'yes') return;
  $('popCap').hidden = false; cnTyped = false;
  try { cnShow(await samApi('/api/captioner/setup?' + new URLSearchParams({ version }), 'POST')); } catch (e) { toast(ltf('Could not start: {why}', { why: e.message }), true); }
}
async function cnRemove() {
  const j = cnInfo || {};
  if (await ask((j.own_gb ? ltf('Delete the Python environment that Datasetup set up for GGUF models, freeing about {gb} GB? Your model files are not touched.', { gb: j.own_gb }) : lt('Delete the Python environment that Datasetup set up for GGUF models? Your model files are not touched.')) + (j.uses_own ? ' ' + lt('Captions from a GGUF file will stop working until you name a program’s folder or set it up again.') : ''), [['yes', lt('Delete'), true], ['no', lt('Cancel')]]) !== 'yes') return;
  $('popCap').hidden = false;
  await withBusy(lt('Deleting…'), async () => { try { cnShow(await samApi('/api/captioner/remove', 'POST')); toast(lt('Datasetup’s own set-up for GGUF models was deleted.')); } catch (e) { await cnRefresh(true); throw e; } });
}
function wireCaption() {
  $('acAdv').addEventListener('toggle', () => { if ($('acAdv').open !== !!S.acAdvOpen) setSetting('acAdvOpen', $('acAdv').open); });
  for (const b of document.querySelectorAll('button.cpy')) b.onclick = async () => { const el = $(b.dataset.of), text = 'value' in el ? el.value : (el.classList.contains('none') ? '' : el.textContent);
    try { await navigator.clipboard.writeText(text); toast(text ? lt('Copied.') : lt('There is nothing to copy.')); } catch (e) { toast(lt('The browser did not allow copying.'), true); } };
  for (const [id, key, , how] of AC_LOAD) $(id).onchange = () => acLoadSet(id, key, how);
  $('acLoad').addEventListener('toggle', () => { if ($('acLoad').open !== !!S.acLoadOpen) setSetting('acLoadOpen', $('acLoad').open); });
  $('bAcLiveClear').onclick = () => { acFeed.done.length = 0; if (acFeed.cur && !acRun) { acFeedSkip = acFeed.cur.n; acFeed.cur = null; } acLiveShow(); };
  $('acLiveBox').addEventListener('toggle', () => { if ($('acLiveBox').open !== !!S.acLiveOpen) setSetting('acLiveOpen', $('acLiveBox').open); acLivePoll(!acRun); });
  $('bAlReset').onclick = acLoadReset;
  $('bAcAdvReset').onclick = () => { resetKeys(AC_ADV.map(a => a[0]).concat(['acMiro', 'acThink', 'acEffort', 'acStop'])); toast(lt('All of them are left to the model again.')); };
  $('cnVersion').onchange = cnOwnShow; $('bCnVersions').onclick = cnLook;
  $('bCnOwn').onclick = cnOwn; $('bCnRemove').onclick = cnRemove; $('bCnCancel').onclick = async () => { try { cnShow(await samApi('/api/captioner/cancel', 'POST')); } catch (e) {} };
  $('bCnUnload').onclick = async () => { try { cnShow(await samApi('/api/captioner/unload', 'POST')); toast(lt('The model was unloaded. It loads again with the next caption.')); } catch (e) { toast(e.message, true); } };
  for (const id of ['cnBatch', 'cnUbatch', 'cnImgTok', 'cnCkpt', 'cnThreads', 'cnMainGpu', 'cnFlash', 'cnMmap', 'cnMlock', 'cnKqv', 'cnSwa', 'cnVerbose']) $(id).oninput = () => { cnTyped = true; };
  $('bPmCap').onclick = () => { setPanelMode('caption'); if (MS) cnRefresh(!cnInfo); };
  $('acCtx').onchange = acContextSet; $('acCtx').oninput = () => fitNumber($('acCtx')); document.querySelector('[data-k=acMax]').addEventListener('input', acContextShow);
  for (const [id, k] of [['bAcImage', 'image'], ['bAcSelected', 'selected'], ['bAcFiltered', 'filtered'], ['bAcAll', 'all']]) $(id).onclick = () => setSetting('acScope', k);
  for (const [id, k] of [['acSystem', 'acSystem'], ['acUser', 'acUser']]) { $(id).onchange = () => setSetting(k, $(id).value); }
  $('bAcSysReset').onclick = () => { resetKeys(['acSystem', 'acUser']); toast(lt('The instructions are back to the default.')); };
  $('bAcRun').onclick = acGo; $('bAcStop').onclick = () => { if (acRun) { acRun.stop = true; $('bAcStop').disabled = true; api('/api/caption/stop?run=' + acRun.id, { method: 'POST' }).catch(() => {}); } };
  $('acNew').oninput = () => { const c = curEntry(); if (c && capNew.has(c.rel)) capNew.set(c.rel, $('acNew').value); };
  $('bAcUse').onclick = () => acApply([curEntry()], 'replace'); $('bAcAdd').onclick = () => acApply([curEntry()], 'append');
  $('bAcDrop').onclick = () => { const c = curEntry(); if (c) capNew.delete(c.rel); showPanels(); };
  $('bAcAllUse').onclick = () => acApply(acTargets(), S.acHave === 'append' ? 'append' : 'replace', true);
  $('bAcSetup').onclick = openCaptioner; $('bCapSetup').onclick = openCaptioner;
  for (const [b, k] of [['bCnServer', 'server'], ['bCnLlama', 'llama'], ['bCnHf', 'hf']]) $(b).onclick = () => { cnShowMode(k); cnTyped = true; };
  for (const [btn, what, field] of [['bCnHfFolder', 'hf', 'cnHfFolder'], ['bCnHfModel', 'hfmodel', 'cnHfModel']]) $(btn).onclick = () => samBrowse(what, field).then(() => { cnTyped = true; });
  for (const id of ['cnHfFolder', 'cnHfModel', 'cnDevice', 'cnDtype']) { $(id).oninput = () => { cnTyped = true; }; if ($(id).tagName === 'INPUT') $(id).onkeydown = (e) => { if (e.key === 'Enter') cnUse(); }; }
  $('bCnUse').onclick = () => cnUse(); $('bCnKeyClear').onclick = () => cnUse({ key: '', clear_key: true });
  for (const [btn, what, field] of [['bCnFolder', 'llama', 'cnFolder'], ['bCnGguf', 'gguf', 'cnGguf'], ['bCnMmproj', 'mmproj', 'cnMmproj']]) $(btn).onclick = () => samBrowse(what, field).then(() => { cnTyped = true; });
  for (const id of ['cnUrl', 'cnModel', 'cnKey', 'cnFolder', 'cnGguf', 'cnMmproj', 'cnCtx', 'cnGpu']) { $(id).oninput = () => { cnTyped = true; }; $(id).onkeydown = (e) => { if (e.key === 'Enter') cnUse(); }; }
  $('cnHandler').onchange = () => { cnTyped = true; };
}
