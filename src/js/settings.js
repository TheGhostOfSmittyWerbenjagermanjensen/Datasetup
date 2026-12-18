// SPDX-License-Identifier: MIT
/* ============================================================ settings */
const MS = window.MS_SERVER || null;       // set when datasetup_server.py served this page
/* The original values. The user's own defaults (USER) sit on top of these, and the current values (S) on top of both. */
const FACTORY = {
  size: 60, soft: 30, strength: 100, grey: 255, blend: 'normal',
  fillThr: 32, fillSrc: 'mask', fillFeather: 0, fillContig: true, fillTransp: true, fillStop: false, fillSolid: true,
  growPx: 4, growSoft: 2, smoothPx: 4, smoothEdge: 1, pasteMode: 'replace', blurPx: 4, thrLevel: 128,
  samUrl: 'http://127.0.0.1:8765', samInc: '', samExc: '', samThr: 50, samMode: 'add',
  viewMode: 'overlay', viewOpacity: 55, viewColor: '#ff3b6b', selColor: '#28d2ff', selAnts: true, handleSize: 7,
  lassoMode: 'free', lassoAA: true, lassoFeather: 0, samConnected: false, samGap: 0, samHoles: false, samStop: 'off',
  selMode: 'rect', cleanPx: 10,
  wheelPrev: 'd', wheelNext: 'f',
  wheel: [['grow', 'smooth', 'holes', 'specks', 'shrink', 'sel.erase', 'undo', 'sel.invert'], ['copy', 'paste', 'pasteprev', 'redo', 'box.clear', 'mask.invert', 'save', 'view.peek']],
  maxSide: 0, maxSteps: 300, memMB: 1024, bigW: 620, bigH: 460, inpSize: 40, inpGrow: 6, inpShape: 'brush', gnPrompt: '', gnNeg: '', gnSeed: 0, gnSeedMode: 'random', gnCrop: true, gnPad: 160, gnLeast: 1024, gnBlend: true, gnRemoteOk: '',
  tcOn: true, tcList: 'danbooru', tcFile: '', tcKey: 'Tab|Enter', tcSpaces: true, maskSuffix: '-masklabel', maskWhere: 'beside', maskDir: 'masks', maskOut: '_masks', ovUnit: 'px', ovSide: 1024, ovMP: 1, ovThinTags: 3, ovThinWords: 5, exDest: '', exRep: 0, exRepName: '', renName: '', renDigits: 3, renOne: false, exSize: 'keep', exSide: 1024, exFmt: 'keep', exQ: 95, exFor: 'onetrainer', dupLevel: 'picture', dupFlip: false, dupOk: [], dupSub: 'duplicates', tokKind: 'clip', tokMaxClip: 225, tokMaxT5: 512,
  backup: true, bakWhere: 'folder', bakDir: 'backups', subfolders: false, warnUnsaved: true, recover: true, lang: 'auto', stopServer: true,
  workspace: 'tags', tagExt: '.txt', capExt: '.caption', txtTidy: true, txtSep: ', ', txtDedupe: true, txtExact: false,
  tagBoxH: 170, capBoxH: 150, tpanelW: 480, hlGroups: [],
  pngLevel: 6, lowTab: 'hl', allBoxH: 96, someH: 190, tagLines: false, capSpell: true, optHide: false, hintOff: {}, redunMark: true, convMine: '1girl > female\n1boy > male', trFrom: 'off', trLang: 'Simplified Chinese', impList: 'danbooru', impFile: '', impMiss: false, redunOk: [], redunHere: {},
  redunScales: 'very short, short, medium, long, very long, absurdly long\ntiny, small, medium, large, big, huge, gigantic, flat\nthin, thick, narrow, wide\nlight, dark, pale',
  redunColours: 'black, white, grey, gray, silver, blonde, brown, red, orange, yellow, green, blue, aqua, purple, pink', redunColourOf: 'hair, eyes, skin, sclera, lips, pupils', cropSub: 'originals',
  atScope: 'image', atGen: 0.35, atChar: 0.85, atChars: true, atRating: false, atSpaces: true, atEscape: false, atSkip: '', atSkipHere: {}, atOther: [], autoH: 150, bulkH: 0, capH: 0, tszImage: 15, tszSel: 15, tszBulk: 13, tszAuto: 13, tszCap: 13, tszLow: 13, tszFiles: 13, tszMasks: 13,
  acScope: 'image', acHave: 'skip', acReview: false, acSave: false, acTopP: '', acTopK: '', acMinP: '', acTypP: '', acRepeat: '', acPresence: '', acFrequency: '', acSeed: '', acStop: '', acMiro: '0', acMiroTau: '', acMiroEta: '', acThink: 'auto', acEffort: 'auto', acAdvOpen: false, acLoadOpen: false, acOneLine: true, acLiveOpen: false, acMax: 8192, acTemp: 0.6, acSide: 1024, acRemoteOk: '',
  acSystem: 'You are writing the caption for an image that will be used to train an image model. Describe what can be seen, in clear and natural sentences: the subject, what they wear and do, the setting, the composition and the style. Do not open with phrases such as “This image shows”. Do not mention anything that cannot be seen. Write one paragraph and nothing else.\n\nThese tags were given for the image. Treat them as reliable facts about it, and make sure the caption agrees with them:\n{tags}',
  acUser: 'Write the caption for this image.',
  sysPicker: false, listMode: 'list', gridSize: 96, thumbAhead: true, filesW: 230, filtMode: 'all', sortBy: 'name', sortRev: false, filtMatch: 'tag',
  keys: {},                                 // key changes: action id -> key
};
const DEFAULTS = FACTORY;
const S = JSON.parse(JSON.stringify(FACTORY));
let USER = {};
(function loadStored() {
  let cur = null, def = null;
  try {
    if (MS && MS.settings && MS.settings.current) { cur = MS.settings.current; def = MS.settings.defaults; }
    else { cur = JSON.parse(localStorage.getItem('datasetup.settings') || 'null'); def = JSON.parse(localStorage.getItem('datasetup.userDefaults') || 'null'); }
  } catch (e) {}
  if (def && typeof def === 'object') USER = def;
  for (const src of [USER, cur || {}]) for (const k of Object.keys(FACTORY)) if (k in src && typeof src[k] === typeof FACTORY[k]) S[k] = JSON.parse(JSON.stringify(src[k]));
})();
let saveTimer = 0;
function saveSettings() {
  try { localStorage.setItem('datasetup.settings', JSON.stringify(S)); localStorage.setItem('datasetup.userDefaults', JSON.stringify(USER)); } catch (e) {}
  if (MS) {                                 // the server keeps them too, so they survive a browser that clears its storage
    clearTimeout(saveTimer);
    saveTimer = setTimeout(sendSettings, 400);
  }
}
function sendSettings(leaving) { clearTimeout(saveTimer); saveTimer = 0; api('/api/settings', { method: 'POST', keepalive: !!leaving, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current: S, defaults: USER }) }).catch(() => {}); }
/* A setting changed in the moment before the page closes or reloads would otherwise not reach the server. */
window.addEventListener('pagehide', () => { if (saveTimer) sendSettings(true); });
function defaultOf(k) { return JSON.parse(JSON.stringify(k in USER ? USER[k] : FACTORY[k])); }

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

/* A number box is as wide as its longest number needs, with room for the browser's up and down arrows, so that no
   digit is ever hidden behind them. The longest is worked out from the box's own limits and step. Boxes that stand in
   the third column of a row of the panel share one width, the widest among them, so that the sliders stay in line. */
const fitCtx = document.createElement('canvas').getContext('2d'), NUM_ARROWS = 24;
function numChars(o) {
  const whole = Math.max(...[o.max, o.min].map(v => String(v || '').split('.')[0].length)), dec = (String(o.step || '').split('.')[1] || '').length;
  return Math.max(3, whole + (dec ? dec + 1 : 0), String(o.value || '').length);
}
function fitNumber(o) {
  if (o.type !== 'number') return;
  const s = getComputedStyle(o); fitCtx.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
  const w = Math.ceil(fitCtx.measureText('0'.repeat(numChars(o))).width + (parseFloat(s.paddingLeft) || 0) + (parseFloat(s.paddingRight) || 0) + 2 + NUM_ARROWS);
  const row = o.parentElement && o.parentElement.classList.contains('c') && !o.parentElement.classList.contains('two') ? o.parentElement : null;
  if (!row) { o.style.width = w + 'px'; return; }
  const box = o.closest('#panel, .pop') || row.parentElement; if (w > (parseFloat(box.style.getPropertyValue('--numw')) || 0)) box.style.setProperty('--numw', w + 'px');
  o.style.width = '100%';
}
function showValue(k) {
  document.querySelectorAll(`[data-k="${k}"]`).forEach(o => { if (o.type === 'checkbox') o.checked = !!S[k]; else o.value = S[k]; fitNumber(o); });
  document.querySelectorAll(`[data-color="${k}"]`).forEach(o => { o.style.background = S[k]; });
}
function bindControls() {
  document.querySelectorAll('[data-k]').forEach(el => {
    const k = el.dataset.k;
    if (el.type === 'checkbox') el.checked = !!S[k]; else el.value = S[k];
    fitNumber(el); el.addEventListener('input', () => fitNumber(el));
    el.addEventListener(el.type === 'text' || el.tagName === 'TEXTAREA' ? 'change' : 'input', () => {
      let v;
      if (el.type === 'checkbox') v = el.checked;
      else if (el.type === 'range' || el.type === 'number') {
        v = parseFloat(el.value);
        if (!isFinite(v)) return;
        if (el.min !== '') v = Math.max(parseFloat(el.min), v);
        if (el.type === 'number' && el.max !== '') v = Math.min(parseFloat(el.max), v);
      } else if (el.tagName === 'SELECT' && typeof FACTORY[k] === 'number') v = parseFloat(el.value);
      else v = el.value;
      S[k] = v; saveSettings();
      document.querySelectorAll(`[data-k="${k}"]`).forEach(o => { if (o !== el) { if (o.type === 'checkbox') o.checked = !!v; else o.value = v; } });
      onSetting(k);
    });
    const name = el.closest('.c') && el.closest('.c').querySelector('span');
    if (name && !name._reset) { name._reset = true; name.addEventListener('dblclick', (e) => { e.preventDefault(); resetKeys([k]); toast(ltf('Reset to {value}.', { value: JSON.stringify(S[k]) })); }); }
  });
  document.querySelectorAll('input[type=number]').forEach(el => { fitNumber(el); if (!el.dataset.k) el.addEventListener('input', () => fitNumber(el)); });
}
function setSetting(k, v) { S[k] = v; saveSettings(); showValue(k); onSetting(k); }
function resetKeys(keys) { for (const k of keys) setSetting(k, defaultOf(k)); }
function resetAll(factory) {
  if (factory) USER = {};
  for (const k of Object.keys(FACTORY)) { S[k] = defaultOf(k); showValue(k); onSetting(k); }
  saveSettings(); renderKeys(); refreshKeyHints();
}
function onSetting(k) {
  if (k === 'size' || k === 'soft') brushLut = null;
  if (k === 'inpShape' && typeof inpShapeShow === 'function' && $('bInpStraight')) inpShapeShow();
  if (k.startsWith('view')) { rebuildOverlay(); }
  if (k === 'maxSteps' || k === 'memMB') enforceBudget();
  if (k === 'viewMode') showEye();
  if (k === 'selColor' || k === 'selAnts') { rebuildOverlay(); requestDraw(); }
  if (k === 'handleSize') requestDraw();
  if (k === 'lassoMode' || k === 'selMode') { cancelLasso(); lassoHint(); }
  if (k === 'stopServer') serverPresence();
  if (k === 'lang') langSet();
  if (k === 'trFrom' || k === 'trLang') trLoad();
  if (k === 'impList' || k === 'impFile') impLoad(); else if (k === 'impMiss') impShowMiss();
  if (k === 'sortBy' || k === 'sortRev') sortApply();
  if (k === 'renDigits' || k === 'renOne') renShow();
  if (k === 'exRep' || k === 'exRepName') { if (!$('popExport').hidden) exApply(); }
  if (k === 'exSize' || k === 'exSide' || k === 'exFmt' || k === 'exQ' || k.startsWith('ov')) exShapeShow();
  if (FILL_LIVE.includes(k)) refill();
  if (k === 'tagExt' || k === 'capExt') textExtChanged();
  if (k === 'tcList' || k === 'tcFile') tcLoad(); else if (k.startsWith('tc')) { tcClose(); tcShowSettings(); }
  if (k === 'bakWhere' || k === 'bakDir' || k === 'cropSub') bakShow();
  if (k === 'hlGroups') { hlCache = null; renderHl(); renderBacks(); }
  if (k === 'tagBoxH' || k === 'capBoxH' || k === 'tpanelW' || k === 'filesW') applyTextLayout();
  if (k === 'lowTab' || k === 'txtSep') showPanels();
  if (k === 'tagLines') showLines();
  if (k === 'capSpell') capSpellShow();
  if (k === 'ovUnit' || k === 'ovSide' || k === 'ovMP' || k === 'ovThinTags' || k === 'ovThinWords') { ovShowSize(); ovMemo = null; ovRender(); if (ovFilterOn()) applyFilter(); kindOptions(); }
  if (k === 'subfolders') subfoldersChanged();
  if (k === 'maskSuffix' || k === 'maskWhere' || k === 'maskDir' || k === 'maskOut') maskPlaceChanged();
  if (k.startsWith('dup')) { dup.key = ''; applyFilter(); if (manyPicked()) paintPicked(); }
  if (k.startsWith('tok')) { tokShow(); kindOptions(); applyFilter(); renderBacks(); if (tokKind()) tokFetch(tokKind()); textInfo('tags'); textInfo('caption'); }
  if (k === 'redunScales' || k === 'redunColours' || k === 'redunColourOf') { readScales(); renderBack('tags'); }
  if (k === 'redunMark' || k === 'redunOk' || k === 'redunHere') { renderBack('tags'); showRedunList(); }
  if (k === 'allBoxH' || k === 'someH' || k === 'autoH' || k === 'bulkH' || k === 'capH') applyTextLayout();
  if (k.startsWith('tsz')) applySizes();
  if (k.startsWith('at')) { showPanels(); showSkipList(); }
  if (k.startsWith('ac')) showPanels();
  if (k === 'listMode') applyListMode(true);
  if (k === 'thumbAhead') pumpThumbs();
  if (k === 'gridSize') { applyListMode(false); clearTimeout(gridTimer); gridTimer = setTimeout(() => { if (S.listMode === 'grid') applyListMode(true); }, 250); }
  if (k === 'filtMode' || k === 'filtMatch') { showFiltMode(); applyFilter(); }
  if (k === 'workspace') setWorkspace(S.workspace);
  if (k.startsWith('txt')) { const e = curEntry(); if (e) updateRow(e); }
  requestDraw();
}

