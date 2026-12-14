// SPDX-License-Identifier: MIT
// The pop-up text box: a long text field opens in a window that floats over the page, and is the same field there.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  fs.writeFileSync('data2/01_jagged.txt', 'mychar, smile, dress, red dress'); fs.writeFileSync('data2/02_same_shape.txt', 'tree, sky');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1700, height: 950 }, permissions: ['clipboard-read', 'clipboard-write'] })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/?ws=tags'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await page.waitForTimeout(400);
  const st = () => page.evaluate(() => { const w = document.getElementById('bigText'), b = document.getElementById('bigBody').firstElementChild, r = w.getBoundingClientRect(); return { open: !w.hidden, name: document.getElementById('bigName').textContent, holds: b ? b.id || b.firstElementChild.id || b.firstElementChild.dataset.k : '', hole: document.querySelectorAll('.bighole').length, w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), y: Math.round(r.top) }; });
  let r;

  // ---------------- every long text field has the button, in its top right corner, clear of the text
  r = await page.evaluate(() => ['tagBox', 'capBox', 'allBox', 'acSystem', 'acUser', 'acNew', 'atSkipList', 'redunList', 'gnPrompt', 'gnNeg'].filter(id => { const el = document.getElementById(id), w = el.classList.contains('tbox') ? el : el.parentElement; return !(w.querySelector(':scope > .xbtn') && w.querySelector('.xbtn').title); }).concat(['convMine', 'redunScales'].filter(k => !document.querySelector(`[data-k=${k}]`).parentElement.querySelector('.xbtn'))));
  ok(r.length === 0, 'every field that can hold a lot of text has the button, with a description', r);
  r = await page.evaluate(() => { const box = document.getElementById('tagBox'), b = box.querySelector('.xbtn').getBoundingClientRect(), q = box.getBoundingClientRect(), ta = document.getElementById('tagText'), s = getComputedStyle(ta); return [Math.round(b.top - q.top), Math.round(q.right - b.right), parseFloat(s.paddingRight) >= b.width + 4, getComputedStyle(box.querySelector('.tback')).paddingRight === s.paddingRight]; });
  ok(r[0] <= 6 && r[1] <= 24 && r[2] && r[3], 'it sits in the top right corner, and the text and its colours stop short of it', r);

  r = await page.evaluate(() => { const out = []; const show = []; for (let e = null, i = 0; i < 1; i++) for (const h of document.querySelectorAll('.haxbtn')) for (let a = h; a; a = a.parentElement) { if (a.hidden) { a.hidden = false; show.push([a, 'hidden']); } if (a.tagName === 'DETAILS' && !a.open) { a.open = true; show.push([a, 'open']); } if (a.style && a.style.display === 'none') { a.style.display = ''; show.push([a, 'display']); } }
    for (const w of document.querySelectorAll('.haxbtn')) { if (!w.offsetParent) { out.push(['not shown', w.id || w.className]); continue; } const ta = w.classList.contains('tbox') ? w.querySelector('textarea') : w.querySelector('textarea'), b = w.querySelector(':scope > .xbtn'), s = getComputedStyle(ta), pr = parseFloat(s.paddingRight), right = parseFloat(getComputedStyle(b).right) || 0;
      const bar = ta.offsetWidth - ta.clientWidth - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth), needs = right - Math.max(0, bar) + 24;      // from the edge of the text's room to the button's left side
      const back = w.querySelector('.tback'); if (pr < needs || (back && parseFloat(getComputedStyle(back).paddingRight) !== pr)) out.push([ta.id || ta.dataset.k, pr, needs]); }
    for (const [a, how] of show.reverse()) { if (how === 'hidden') a.hidden = true; else if (how === 'open') a.open = false; else a.style.display = 'none'; }
    return [out, document.querySelectorAll('.haxbtn').length]; });
  ok(r[0].length === 0 && r[1] >= 12, 'in every one of those boxes, whatever else sets its padding, the text stops short of the button', r);

  // ---------------- the Tags field in the window is the field itself
  await page.click('#tagBox > .xbtn'); await page.waitForTimeout(300); r = await st();
  ok(r.open && r.name === 'Tags' && r.holds === 'tagBox' && r.hole === 1 && r.w >= 500 && r.h >= 300, 'the button opens the field in a window, and a note keeps its place', r);
  ok(await page.evaluate(() => document.activeElement.id === 'tagText'), 'the text is ready to type in');
  await page.keyboard.press('Control+End'); await page.keyboard.type(', hat'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => Datasetup.texts.get(Datasetup.state.entries[0].rel).tags.text) === 'mychar, smile, dress, red dress, hat', 'typing there changes the image’s tags');
  r = await page.evaluate(() => { const t = Datasetup.tagRects2().find(x => x.text === 'smile'), w = document.getElementById('bigText').getBoundingClientRect(); return t && t.rects[0].left > w.left && t.rects[0].right < w.right; });
  ok(r, 'the tags are found where they now are, so their colours, underlines and menu follow');
  r = await page.evaluate(() => { const t = Datasetup.tagRects2().find(x => x.text === 'smile').rects[0]; return [(t.left + t.right) / 2, (t.top + t.bottom) / 2]; }); await page.mouse.click(r[0], r[1], { button: 'right' }); await page.waitForTimeout(200);
  ok(await page.evaluate(() => { const m = document.getElementById('ctx'), w = document.getElementById('bigText'); return !m.hidden && +getComputedStyle(m).zIndex > +getComputedStyle(w).zIndex; }), 'the tag’s menu opens over the window'); await page.keyboard.press('Escape'); await page.mouse.click(600, 500); await page.waitForTimeout(150);
  await page.click('#tagText'); await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => document.getElementById('tagText').value) === 'mychar, smile, dress, red dress', 'and Undo is the field’s own');
  await page.evaluate(() => Datasetup.gotoIndex(1)); await page.waitForTimeout(500);
  ok(await page.evaluate(() => document.getElementById('tagText').value) === 'tree, sky' && (await st()).open, 'going to another image shows that image’s tags in the window, which stays open');
  await page.evaluate(() => Datasetup.gotoIndex(0)); await page.waitForTimeout(400);

  // ---------------- moved, sized, and put back
  const bar = await page.evaluate(() => { const q = document.getElementById('bigBar').getBoundingClientRect(); return [q.left + 60, q.top + 10]; }); const was = await st();
  await page.mouse.move(bar[0], bar[1]); await page.mouse.down(); await page.mouse.move(bar[0] - 120, bar[1] + 80, { steps: 4 }); await page.mouse.up(); r = await st();
  ok(r.x === was.x - 120 && r.y === was.y + 80, 'dragging the bar moves the window', [was.x, was.y, r.x, r.y]);
  await page.evaluate(() => { const w = document.getElementById('bigText'); w.style.width = '700px'; w.style.height = '500px'; });
  await page.click('#tagText'); await page.keyboard.press('Escape'); await page.waitForTimeout(250); r = await st();
  ok(!r.open && r.hole === 0 && await page.evaluate(() => document.getElementById('tagBox').parentElement.classList.contains('tsec') && document.activeElement.id === 'tagText'), 'Esc puts the field back in its place, still in use', r);
  ok(await page.evaluate(() => Datasetup.S.bigW === 700 && Datasetup.S.bigH === 500), 'and the window’s size is remembered');
  await page.click('#capBox > .xbtn'); await page.waitForTimeout(250); r = await st();
  ok(r.open && r.name === 'Caption' && r.w === 700 && r.h === 500 && r.x === was.x - 120, 'another field opens at that size, where the window was left', r);
  await page.click('#tagBox > .xbtn'); await page.waitForTimeout(250); r = await st(); ok(r.open && r.holds === 'tagBox' && r.hole === 1, 'opening one field puts the other back: one at a time', r);
  await page.click('#bPmBulk'); await page.waitForTimeout(600); r = await st(); ok(!r.open && r.hole === 0, 'when the field’s own place goes out of sight, the window closes and the field goes home', r);

  // ---------------- a field of a pop-up
  await page.click('#bSettings'); await page.waitForTimeout(200); await page.evaluate(() => { const b = [...document.querySelectorAll('#setNav button')].find(x => /Tag help/.test(x.textContent)); b.click(); }); await page.waitForTimeout(200);
  await page.evaluate(() => document.getElementById('atSkipList').parentElement.querySelector('.xbtn').click()); await page.waitForTimeout(250); r = await st();
  ok(r.open && r.name === 'Tags never suggested' && !await page.evaluate(() => document.getElementById('popSettings').hidden), 'a field of Settings opens the same way, and Settings stays open', r);
  await page.click('#atSkipList'); await page.keyboard.type('ugly'); await page.click('#bigName'); await page.waitForTimeout(250);
  ok(await page.evaluate(() => Datasetup.S.atSkip.includes('ugly') && !document.getElementById('popSettings').hidden), 'what is typed there is kept as the setting, and clicking in the window does not close Settings');
  await page.click('#bBigClose'); await page.waitForTimeout(200); r = await st(); ok(!r.open && !await page.evaluate(() => document.getElementById('popSettings').hidden), 'its ✕ closes the window alone', r);

  // ---------------- every kind of field looks in the window as it does in its place, and fills the window
  const look = () => page.evaluate(() => { const b = document.getElementById('bigBody'), ta = b.querySelector('textarea'), s = getComputedStyle(ta), q = ta.getBoundingClientRect(), w = b.getBoundingClientRect(); return { bg: s.backgroundColor, ink: s.color, fillsW: q.width >= w.width - 20, fillsH: q.height >= w.height - 30 }; });
  const dark = (c) => { const m = c.match(/\d+/g).map(Number); return m[0] + m[1] + m[2] < 150; }, light = (c) => { const m = c.match(/\d+/g).map(Number); return m[0] + m[1] + m[2] > 500; };
  const bad = [];
  for (const [id, show] of [['convMine', null], ['redunScales', null], ['redunList', null], ['atSkipList', null], ['gnPrompt', 'popGen'], ['gnNeg', 'popGen'], ['acSystem', 'tab'], ['acUser', 'tab'], ['acLive', 'tab']]) {
    if (show === 'popGen') await page.evaluate(() => { document.querySelectorAll('.pop').forEach(x => { x.hidden = x.id !== 'popGen'; }); });
    if (show === 'tab') { await page.evaluate(() => { document.querySelectorAll('.pop').forEach(x => { x.hidden = true; }); document.getElementById('acLiveBox').open = true; }); await page.click('#bPmCap'); await page.waitForTimeout(200); }
    await page.evaluate((id) => { const el = document.getElementById(id) || document.querySelector(`[data-k=${id}]`); el.parentElement.querySelector('.xbtn').click(); }, id); await page.waitForTimeout(120);
    const v = await look(), o = await st(); if (!(o.open && dark(v.bg) && light(v.ink) && v.fillsW && v.fillsH)) bad.push([id, o.open, v]);
    await page.evaluate(() => document.getElementById('bBigClose').click()); await page.waitForTimeout(80);
  }
  ok(bad.length === 0, 'the fields of Settings, of Generate and of Auto-caption keep their dark look in the window and fill it', bad);

  // ---------------- the button keeps clear of a scroll bar, and is easier to hit than it looks
  await page.evaluate(() => { document.querySelectorAll('.pop').forEach(x => { x.hidden = true; }); }); await page.click('#bPmImage'); await page.waitForTimeout(200);
  await page.evaluate(() => Datasetup.setTagText(Array.from({ length: 400 }, (_, i) => 'tag' + i).join(', '))); await page.waitForTimeout(800);
  r = await page.evaluate(() => { const w = document.getElementById('tagBox'), ta = document.getElementById('tagText'), b = w.querySelector('.xbtn'), x = b.getBoundingClientRect(), q = ta.getBoundingClientRect(), bar = ta.offsetWidth - ta.clientWidth, icon = b.querySelector('svg').getBoundingClientRect(); return { scrolls: ta.scrollHeight > ta.clientHeight, bar, gap: Math.round(q.right - x.right), size: Math.round(x.width), icon: Math.round(icon.width) }; });
  ok(r.scrolls && r.gap >= Math.max(r.bar, 14) + 2 && r.size >= 24 && r.icon <= 13, 'with a scroll bar in the box the button stands clear of it, and its area to click is twice the size of its drawing', r);
  await page.evaluate(() => Datasetup.setTagText('mychar, smile')); await page.waitForTimeout(200);

  // ---------------- Copy on the text fields of the other tabs, and Ctrl+A in a text that is only read
  await page.click('#bPmCap'); await page.waitForTimeout(300);
  r = await page.evaluate(() => [...document.querySelectorAll('button.cpy')].filter(b => !b.title || !document.getElementById(b.dataset.of)).map(b => b.id));
  ok(r.length === 0 && await page.evaluate(() => document.querySelectorAll('button.cpy').length) === 6, 'the text fields of Selected and Auto-caption each have a Copy button with a description', r);
  await page.evaluate(() => Datasetup.setSetting('acUser', 'Describe it briefly.')); await page.waitForTimeout(200); await page.click('#bAcUserCopy'); await page.waitForTimeout(150);
  ok(await page.evaluate(() => navigator.clipboard.readText()) === 'Describe it briefly.' && /Copied/.test(await page.evaluate(() => document.getElementById('toast').textContent)), 'Copy puts that field’s text on the clipboard');
  await page.evaluate(() => { Datasetup.resetKeys ? 0 : 0; Datasetup.setSetting('acUser', Datasetup.FACTORY.acUser); const c = Datasetup.texts.get(Datasetup.state.entries[0].rel); });
  await page.waitForTimeout(400); await page.evaluate(() => { const n = document.getElementById('acNow'); n.textContent = 'A woman under a tree.'; n.classList.remove('none'); n.focus(); }); await page.keyboard.press('Control+a');
  r = await page.evaluate(() => [getSelection().toString(), Datasetup.picked.size]);
  ok(r[0] === 'A woman under a tree.' && r[1] <= 1, 'Ctrl+A in “Caption now” selects its text, not all the images', r);

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
