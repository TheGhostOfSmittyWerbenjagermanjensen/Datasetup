// SPDX-License-Identifier: MIT
/* ============================================================ wiring */
/* What the empty page says about how to begin; kept so that it can be said again in another language. */
function emptyHowSet(en) { const el = $('emptyHow'); if (en) el._en = en; if (el._en) el.innerHTML = lt(el._en); }
function closePops() { $('popOpt').hidden = true; $('popSettings').hidden = true; $('popKeys').hidden = true; $('popSam').hidden = true; $('popTag').hidden = true; $('popCap').hidden = true; $('popGen').hidden = true; $('popExport').hidden = true; $('popConvert').hidden = true; $('popTr').hidden = true; $('popRename').hidden = true; $('popOverview').hidden = true; $('popMem').hidden = true; $('popWheel').hidden = true; rebinding = null; wheelRebind = null; }
function togglePop(id) { const p = $(id), open = p.hidden; closePops(); p.hidden = !open; if (open && id === 'popKeys') renderKeys(); }
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.pop, #bSettings, #bKeys, #sMem, #dlg, #cp, #bigText, #tc, #ctx')) closePops(); });      // answering a question leaves the panel that asked it open

bindControls(); maskWas = maskPlace(); maskShow(); subWas = !!S.subfolders; readScales(); wireTexts(); wireTokens(); wireDupes(); wireExport(); wireRename(); wireSections(); wireSort(); wireImplies(); wireConvert(); wireTranslate(); wireOverview(); wireMemory(); wireReveal(); wireRecover(); wireList(); $('bBakGather').onclick = bakGather; bakShow();
wireInpaint(); wirePanels(); wireComplete(); wireAuto(); wireCaption(); wireMoves(); wireCrop(); capSpellShow(); wireBigText(); wireFind(); wireUnload(); wireNoKeys(); wireOptional(); $('bPickAll').onclick = pickAll; $('bPickNone').onclick = pickOnly; refreshKeyHints();
/* Scrolling over a number field that has focus changes it: up raises it, down lowers it, Shift in steps of ten. */
document.querySelectorAll('input[type=number]').forEach(el => el.addEventListener('wheel', (e) => {
  if (document.activeElement !== el || !e.deltaY) return;
  e.preventDefault();
  const step = (parseFloat(el.step) || 1) * (e.shiftKey ? 10 : 1);
  let v = (parseFloat(el.value) || 0) + (e.deltaY < 0 ? step : -step);
  if (el.min !== '') v = Math.max(parseFloat(el.min), v);
  if (el.max !== '') v = Math.min(parseFloat(el.max), v);
  el.value = v; el.dispatchEvent(new Event('input', { bubbles: true }));
}, { passive: false }));
$('bOpen').onclick = openFolder;
$('bSave').onclick = saveCurrent; $('bSaveAll').onclick = saveAll;
$('bUndo').onclick = undo; $('bRedo').onclick = redo;
for (const id of ['bUndo', 'bRedo']) $(id).addEventListener('pointerenter', undoTips);      // what they would do can change without the rest of the page being redrawn
$('bPrev').onclick = () => stepImage(-1); $('bNext').onclick = () => stepImage(1); $('bFit').onclick = fitView;
document.querySelectorAll('button.tool').forEach(b => b.onclick = () => setTool(b.dataset.tool));
$('fText').oninput = applyFilter; wireFilters();
$('bGrow').onclick = () => maskOp(lt('Growing…'), (m, W, H) => growArr(m, W, H, S.growPx, S.growSoft, false), true, lt('Nothing to grow there.'));
$('bShrink').onclick = () => maskOp(lt('Shrinking…'), (m, W, H) => growArr(m, W, H, S.growPx, S.growSoft, true), true, lt('Nothing to shrink there.'));
$('bSmooth').onclick = () => maskOp(lt('Smoothing…'), (m, W, H) => smoothArr(m, W, H, S.smoothPx, S.smoothEdge), true, lt('Nothing changed: nothing there to smooth at this setting.'));
$('bHoles').onclick = () => maskOp(lt('Filling holes…'), (m, W, H) => holesArr(m, W, H, S.cleanPx), true, lt('No holes or gaps up to that size were found there.'));
$('bSpecks').onclick = () => maskOp(lt('Removing specks…'), (m, W, H) => specksArr(m, W, H, S.cleanPx), false, lt('No dots or thin lines up to that size were found there.'));
$('bSelInvert').onclick = invertSelection; $('bSelNone').onclick = selectNone; $('bScopeClear').onclick = selectNone;
$('bSelErase').onclick = () => maskOp(lt('Erasing…'), (m) => new Uint8Array(m.length), false, lt('Nothing to erase there.'));
$('bSelFill').onclick = () => maskOp(lt('Filling…'), (m) => new Uint8Array(m.length).fill(S.grey), false);
$('bCopy').onclick = copyMask; $('bPaste').onclick = pasteMask; $('bPastePrev').onclick = pastePrevious;
$('bBlur').onclick = () => maskOp(lt('Blurring…'), (m, W, H) => gaussBlur(m, W, H, S.blurPx), true);
$('bThr').onclick = () => maskOp(lt('Applying…'), (m) => { const t = S.thrLevel; return m.map(v => v >= t ? 255 : 0); }, false);
$('bInvert').onclick = () => maskOp(lt('Inverting…'), (m) => m.map(v => 255 - v), false);
$('bDelete').onclick = deleteMask;
$('bClear').onclick = () => maskOp(lt('Clearing…'), (m) => new Uint8Array(m.length), false);
$('bFillAll').onclick = () => maskOp(lt('Filling…'), (m) => new Uint8Array(m.length).fill(S.grey), false);
$('bSamCheck').onclick = samCheck; $('bSamText').onclick = samText;
$('bSamSetup').onclick = openSam; $('bSamUse').onclick = samUse; $('bSamOwn').onclick = samOwn; $('bSamCancel').onclick = samCancel; $('bSamRemove').onclick = samRemove;
$('bSamBrowse').onclick = () => samBrowse('sam', 'samFolder'); $('bSamModelBrowse').onclick = () => samBrowse('model', 'samModel');
$('samFolder').onkeydown = $('samModel').onkeydown = (e) => { if (e.key === 'Enter') samUse(); };
$('samFolder').oninput = $('samModel').oninput = () => { samTyped = true; };
$('bEye').onclick = () => RUN['view.peek'](); $('bExit').onclick = exitApp;
$('bSettings').onclick = () => togglePop('popSettings'); $('bKeys').onclick = () => togglePop('popKeys');
$('bResetTool').onclick = () => { resetKeys(TOOL_KEYS[tool]); toast(lt('This tool’s settings are back to your defaults.')); };
document.querySelectorAll('.card .rst').forEach(b => b.onclick = () => resetKeys(b.closest('.card').dataset.keys.split(' ')));
$('bSaveDefaults').onclick = () => { USER = JSON.parse(JSON.stringify(S)); saveSettings(); toast(lt('Saved. Reset now returns to these values.')); };
$('bResetUser').onclick = () => { resetAll(false); toast(lt('All settings are back to your defaults.')); };
$('bResetFactory').onclick = () => { if (confirm(lt('Forget your saved defaults and put every setting, keys included, back to the original?'))) { resetAll(true); toast(lt('All settings are back to the original.')); } };
$('bResetKeys').onclick = () => { resetKeys(['keys']); renderKeys(); refreshKeyHints(); };
$('bWheelEdit').onclick = () => { closePops(); $('popWheel').hidden = false; renderWheelEditor(); };
$('bWheelAdd').onclick = () => { if (S.wheel.length < 4) { setSetting('wheel', S.wheel.concat([['', '', '', '', '', '', '', '']])); renderWheelEditor(); } };
$('bWheelReset').onclick = () => { resetKeys(['wheel', 'wheelPrev', 'wheelNext']); renderWheelEditor(); };
for (const b of document.querySelectorAll('[data-wk]')) b.onclick = () => { wheelRebind = wheelRebind === b.dataset.wk ? null : b.dataset.wk; showWheelKeys(); };
new ResizeObserver(resize).observe($('stage'));
new ResizeObserver(fitHeader).observe(document.querySelector('header')); document.fonts && document.fonts.ready.then(fitHeader);
{ const want = new URLSearchParams(location.search).get('ws'); if (want === 'masks' || want === 'tags') S.workspace = want; }      // a link may name the workspace to open in
resize(); fitHeader(); setTool('brush'); setWorkspace(S.workspace === 'masks' ? 'masks' : 'tags'); updateUi(); showEye(); lassoHint(); serverPresence();
if (MS) {
  emptyHowSet(ltx('Press <b>Open</b> and choose your dataset folder, or paste its full path. The Datasetup server on this computer reads and saves the files.'));
  if (MS.folder) withBusy(lt('Reading folder…'), () => openServerFolder(''));
} else if (!window.showDirectoryPicker) {
  emptyHowSet(ltx('<b>This browser cannot open a folder by itself.</b><br><br><b>Firefox:</b> start <code>Start Datasetup.bat</code> (or <code>python datasetup_server.py --folder "your folder" --open</code>) and use the page it opens.<br><br><b>Brave:</b> open <code>brave://flags/#file-system-access-api</code>, set it to Enabled, relaunch, and reload this page.<br><br>Chrome and Edge work as they are.'));
}

/* For scripted checks: the same entry points the buttons use. */
window.Datasetup = { thumbCfg, revealItems, tcFind, memParts, memNote, busyBytes, langKeys, langSet, t: lt, I18N, secShow, secReveal, setTagText, tagRects2: tagRects, S, FACTORY, state, docs, setDirectory, gotoIndex, setSetting, setTool, undo, redo, saveCurrent, saveAll,
  growShrink, smoothEdges, copyMask, pasteMask, pastePrevious, gaussBlur, floodSelect, encodeGrayPng, decodePngMask, readMaskFile, canvasExact, openServerFolder, distSq, growCore,
  setWorkspace, texts, tidyTags, picked, tagRects, redundancy, hereKey, tokCount, tokRuns, setFilters, filt, ov, ovBucket, ovHeaderSize, rec, recSweep, recStore, dup, dupDescribe, dupRelation, cropPng, pretendNoise(v) { canvasExactMemo = !v; }, cropOpen, cropClose, get crop() { return crop; }, set crop(v) { crop = v; cropFit(null); cropShow(); requestDraw(); }, bakSub, inpErase, inpKeep, inpDiscard, get inpPending() { return inpPending; }, parseTagList, tcFind, tcLists, applyPure, tagFns, capFns, sugg, suggFor, fmtTag, capNew, stripThink, acPrompts, cnForce(o) { Object.assign(cnInfo, o); }, applyBulk, bulkStep, setPanelMode, get panelMode() { return panelMode; }, parseQuery, textMatch, loadAllTexts, extOf, textUndo, get ws() { return ws; },
  samArea, keyOf, resetAll, refill, holesArr, specksArr, solidSelect, addShape, selectNone, invertSelection, pickObject, selectionCov, rasterPolygon, splinePoints, tidyFound, exitApp, areaOutline, handleAt, shapeBox, wheelOpen, wheelClose, get wheel() { return wheel; }, get lasso() { return lasso; }, get user() { return USER; }, get tool() { return tool; }, get doc() { return doc; }, get view() { return view; } };
langSet();
