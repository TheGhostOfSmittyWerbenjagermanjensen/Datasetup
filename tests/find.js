// SPDX-License-Identifier: MIT
// Finding text in one box: Ctrl+F in a larger text box opens a bar joined to it that searches that box alone.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  fs.writeFileSync('data2/01_jagged.txt', 'mychar, smile, dress, red dress, Dress shoes');
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1700, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/?ws=tags'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await page.waitForTimeout(500);
  const st = () => page.evaluate(() => { const b = document.getElementById('findBar'), m = [...document.querySelectorAll('.fmarks mark')]; return { open: !b.hidden && !!b.offsetParent, n: document.getElementById('findN').textContent, marks: m.map(x => x.textContent), now: m.findIndex(x => x.classList.contains('now')), focus: document.activeElement.id, inBig: !!b.closest('#bigText') }; });
  let r;

  // ---------------- outside a text box, Ctrl+F is left to the browser
  await page.evaluate(() => { window.__left = null; document.activeElement.blur(); window.addEventListener('keydown', (e) => { if (e.key === 'f' && e.ctrlKey) window.__left = !e.defaultPrevented; }); });
  await page.keyboard.press('Control+f'); r = await st();
  ok(!r.open && await page.evaluate(() => window.__left) === true, 'with the cursor in no text box, Ctrl+F is left to the browser', r);

  // ---------------- in the Tags box
  await page.click('#tagText'); await page.keyboard.press('Control+Home'); await page.keyboard.press('Control+f'); r = await st();
  ok(r.open && r.focus === 'findQ' && r.n === '', 'in a text box, Ctrl+F opens the find bar with the cursor in it', r);
  r = await page.evaluate(() => { const b = document.getElementById('findBar').getBoundingClientRect(), t = document.getElementById('tagBox').getBoundingClientRect(); return [Math.round(b.top - t.bottom), Math.round(b.left - t.left), Math.round(b.right - t.right), [...document.querySelectorAll('#findBar button, #findQ')].every(x => x.title)]; });
  ok(Math.abs(r[0]) <= 1 && r[1] === 0 && r[2] === 0 && r[3], 'the bar is joined to the lower edge of that box, as wide as it, and every part has a description', r);
  await page.keyboard.type('dress'); await page.waitForTimeout(150); r = await st();
  ok(r.n === '1 of 3' && r.marks.length === 3 && r.now === 0 && r.marks[2] === 'Dress', 'every match is marked, capitals or not, and the bar counts them', r);
  r = await page.evaluate(() => { const ta = document.getElementById('tagText'), m = document.querySelector('.fmarks mark.now').getBoundingClientRect(), t = ta.getBoundingClientRect(); const s = getComputedStyle(ta), g = document.createElement('canvas').getContext('2d'); g.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; const x = t.left + parseFloat(s.paddingLeft) + g.measureText('mychar, smile, ').width; return [Math.round(m.left - x), m.top > t.top && m.bottom < t.bottom]; });
  ok(Math.abs(r[0]) <= 2 && r[1], 'a mark lies exactly over the word it marks', r);
  await page.keyboard.press('Enter'); r = await st(); const second = r.n;
  await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); r = await st();
  ok(second === '2 of 3' && r.n === '1 of 3', 'Enter goes to the next match, and round to the first after the last', [second, r.n]);
  await page.keyboard.press('Shift+Enter'); r = await st(); const back = r.n; await page.keyboard.press('F3'); r = await st();
  ok(back === '3 of 3' && r.n === '1 of 3', 'Shift+Enter goes back, and F3 on', [back, r.n]);
  await page.click('#findCase'); await page.waitForTimeout(100); r = await st();
  ok(r.n === '1 of 2' && r.marks.every(m => m === 'dress') && r.focus === 'findQ', 'with Aa on, capitals must match', r);
  await page.click('#findCase'); await page.fill('#findQ', 'zebra'); await page.waitForTimeout(150); r = await st();
  ok(r.n === 'No matches' && r.marks.length === 0, 'a text that is not there says so', r);
  await page.fill('#findQ', 'red'); await page.waitForTimeout(150); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  r = await page.evaluate(() => { const ta = document.getElementById('tagText'); return { open: !document.getElementById('findBar').hidden, focus: document.activeElement.id, sel: ta.value.slice(ta.selectionStart, ta.selectionEnd), marks: document.querySelectorAll('.fmarks').length, pops: !document.getElementById('bigText').hidden }; });
  ok(!r.open && r.focus === 'tagText' && r.sel === 'red' && r.marks === 0, 'Esc closes the bar, takes the marks away and leaves the match selected in the box', r);
  await page.keyboard.press('Control+f'); r = await page.evaluate(() => document.getElementById('findQ').value);
  ok(r === 'red', 'text that is selected in the box is what the bar looks for when it opens', r);
  await page.click('#findClose'); r = await st(); ok(!r.open, 'the bar’s own button closes it too');

  // ---------------- without the keyboard: a button above each box
  r = await page.evaluate(() => { const need = [...document.querySelectorAll('.haxbtn')].length, have = document.querySelectorAll('button.findbtn').length, t = document.querySelector('#bTagCopy').previousElementSibling; return [need, have, t.classList.contains('findbtn') && !!t.title, [...document.querySelectorAll('button.findbtn')].every(b => !b.closest('.haxbtn'))]; });
  ok(r[0] === r[1] && r[0] >= 12 && r[2] && r[3], 'every larger text box has a find button above it, beside its Copy button where it has one, and none inside the box', r);
  await page.locator('#bTagCopy').locator('xpath=preceding-sibling::button[1]').click(); await page.waitForTimeout(150); r = await st();
  ok(r.open && r.focus === 'findQ', 'pressing it opens the find bar for that box', r);
  await page.locator('#bTagCopy').locator('xpath=preceding-sibling::button[1]').click(); await page.waitForTimeout(150); r = await st();
  ok(!r.open, 'and pressing it again closes it', r);

  // ---------------- in the pop-up text box
  await page.locator('#tagBox .xbtn').click(); await page.waitForTimeout(300); await page.keyboard.press('Control+f'); await page.keyboard.type('dress'); await page.waitForTimeout(150); r = await st();
  const where = await page.evaluate(() => { const b = document.getElementById('findBar').getBoundingClientRect(), w = document.getElementById('bigText').getBoundingClientRect(), t = document.getElementById('tagBox').getBoundingClientRect(); return [b.top >= t.bottom - 1, b.bottom <= w.bottom, b.left >= w.left]; });
  ok(r.open && r.inBig && / of 3$/.test(r.n) && where.every(Boolean), 'with the box open in the pop-up text box, the bar sits under it there', [r, where]);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150); r = await st();
  ok(!r.open && await page.evaluate(() => !document.getElementById('bigText').hidden), 'Esc then closes the bar and not the window', r);
  await page.keyboard.press('Control+f'); await page.waitForTimeout(100); await page.click('#bBigClose'); await page.waitForTimeout(200); r = await st();
  ok(!r.open && await page.evaluate(() => document.querySelectorAll('.fmarks').length) === 0, 'closing the window closes the bar with it', r);

  // ---------------- in a pop-up panel: Esc closes the bar, not the panel
  await page.evaluate(() => document.getElementById('bSettings').click()); await page.waitForTimeout(300);
  await page.evaluate(() => { const b = [...document.querySelectorAll('#setNav button')].find(x => document.getElementById('atSkipList').closest('section') && x); for (const n of document.querySelectorAll('#setNav button')) { n.click(); if (document.getElementById('atSkipList').offsetParent) break; } const t = document.getElementById('atSkipList'); t.value = 'lowres, bad anatomy, lowres'; t.focus(); });
  await page.keyboard.press('Control+f'); await page.keyboard.type('lowres'); await page.waitForTimeout(150); r = await st(); const inSet = r.n;
  await page.keyboard.press('Escape'); await page.waitForTimeout(150); r = await st();
  ok(/ of 2$/.test(inSet) && !r.open && await page.evaluate(() => !document.getElementById('popSettings').hidden), 'in a list in Settings, Esc closes the bar and leaves Settings open', [inSet, r.open]);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);

  // ---------------- a box that can only be read, and text that changes under the bar
  await page.click('#bPmCap'); await page.waitForTimeout(300); await page.evaluate(() => { document.getElementById('acLiveBox').open = true; const l = document.getElementById('acLive'); l.value = 'one line\nanother line\n'; l.focus(); });
  await page.keyboard.press('Control+f'); await page.keyboard.type('line'); await page.waitForTimeout(150); r = await st(); const was = r.n;
  await page.evaluate(() => { document.getElementById('acLive').value += 'a third line\n'; }); await page.waitForTimeout(700); r = await st();
  ok(was === '1 of 2' && r.n === '1 of 3', 'the bar works in a box that can only be read, and keeps up when its text grows', [was, r.n]);
  await page.click('#bPmImage'); await page.waitForTimeout(700); r = await st();
  ok(!r.open, 'when its box goes out of sight, the bar closes', r);

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
