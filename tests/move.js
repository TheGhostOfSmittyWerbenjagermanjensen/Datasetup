// SPDX-License-Identifier: MIT
// Moving tags: Alt-drag inside the Tags box, and the one-per-line view.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/', read = (n) => fs.existsSync(D + n) ? fs.readFileSync(D + n, 'utf8') : null;
(async () => {
  const START = 'mychar, 1girl, solo, red dress, long hair, brown hair, standing, outdoors, street, looking at viewer, smile, sleeveless, handbag, building, day, full body, high heels, hand on hip, shadow';
  fs.writeFileSync(D + '01_jagged.txt', START);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  await page.click('#bWsTags'); await page.waitForFunction(() => !document.getElementById('tagText').readOnly && document.getElementById('tagText').value.length > 10);
  const val = () => page.evaluate(() => document.getElementById('tagText').value);
  const list = async () => (await val()).split(', ');
  const at = (name, side = 0.5) => page.evaluate(([n, s]) => { const t = Datasetup.tagRects().find(t => t.text === n), q = t.rects[0]; return [q.left + q.width * s, q.top + q.height / 2]; }, [name, side]);
  const undoN = () => page.evaluate(() => Datasetup.texts.get(Datasetup.doc.entry.rel).tags.undo.length);
  const altDrag = async (from, to, side, opts = {}) => { const a = await at(from), b = await at(to, side); await page.keyboard.down('Alt'); await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 3 }); await page.mouse.move(b[0], b[1], { steps: 3 }); if (opts.mid) await opts.mid(); await page.mouse.up(); await page.keyboard.up('Alt'); };
  let r;

  // ---------------- Alt-drag in the box
  r = await page.evaluate(() => Datasetup.tagRects().map(t => t.text + ':' + t.rects.length).length);
  ok(r === 19 && (await list()).length === 19, 'every tag of the box is found with its place on screen', r);
  let u = await undoN();
  await altDrag('shadow', 'solo', 0.1, { mid: async () => { r = await page.evaluate(() => { const b = document.getElementById('tagBar'), q = b.getBoundingClientRect(), s = Datasetup.tagRects().find(t => t.text === 'solo').rects[0]; return [!b.hidden, Math.abs(q.left - s.left) < 6, Math.abs(q.top - s.top) < 3]; }); } });
  ok(r.every(Boolean), 'while dragging, a bar shows where the tag will land', r);
  r = await list(); ok(r[2] === 'shadow' && r[3] === 'solo' && r.length === 19 && r[18] === 'hand on hip', 'Alt-drag moves a tag from the last line to before a tag on the first', r.slice(0, 5));
  ok(await undoN() === u + 1 && await page.evaluate(() => document.getElementById('tagBar').hidden), 'as one step for Undo; the bar is gone');
  await page.keyboard.press('Control+z'); ok(await val() === START, 'and Ctrl+Z puts it back');
  await altDrag('mychar', 'smile', 0.9); r = await list();
  ok(r[0] === '1girl' && r[10] === 'mychar' && r[9] === 'smile', 'dropping on the far half of a tag places it after that tag', r.slice(8, 12));
  await page.keyboard.press('Control+z');
  await altDrag('solo', 'solo', 0.8); ok(await val() === START && await undoN() === u, 'dropping a tag on itself changes nothing');
  await altDrag('solo', 'day', 0.9, { mid: () => page.keyboard.press('Escape') }); ok(await val() === START, 'Esc during the drag cancels it');
  r = await page.evaluate(() => { const ta = document.getElementById('tagText'), v = ta.value, a = v.indexOf('red dress') + 2, b = v.indexOf('brown hair') + 3; ta.focus(); ta.setSelectionRange(a, b); return [a, b]; });
  await altDrag('long hair', 'shadow', 0.9); r = await list();
  ok(r.slice(-3).join() === 'red dress,long hair,brown hair' && r[3] === 'standing', 'with text selected, every tag the selection touches moves together', r.slice(-4));
  await page.keyboard.press('Control+z');
  const a = await at('solo'), b = await at('day'); await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move(b[0], b[1], { steps: 4 }); await page.mouse.up();
  ok(await val() === START, 'without Alt, dragging selects text as in any text box');
  ok(read('01_jagged.txt') === START, 'nothing is written by moving tags');

  // ---------------- selected tags dragged with no key held
  const pick = (from, to) => page.evaluate(([f, t]) => { const ta = document.getElementById('tagText'), tags = Datasetup.tagRects(), a = tags.find(x => x.text === f), b = tags.find(x => x.text === t); ta.focus(); ta.setSelectionRange(a.start, b.end); }, [from, to]);
  const plainDrag = async (from, to, side, mid) => { const p0 = await at(from), p1 = await at(to, side); await page.mouse.move(p0[0], p0[1]); await page.mouse.down(); await page.mouse.move(p0[0] + 6, p0[1] + 2, { steps: 2 }); await page.mouse.move((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, { steps: 4 }); await page.mouse.move(p1[0], p1[1], { steps: 4 }); if (mid) await mid(); await page.mouse.up(); await page.waitForTimeout(200); };
  const before = await list(), names = [before[5], before[6], before[1]];
  u = await undoN(); await pick(names[0], names[1]);
  let barSeen = null;
  await plainDrag(names[0], names[2], 0.1, async () => { barSeen = await page.evaluate(() => !document.getElementById('tagBar').hidden); });
  r = await list();
  ok(barSeen && r.length === before.length && r[1] === names[0] && r[2] === names[1] && r[3] === names[2] && !/,,|, ,|  /.test(await val()), 'selected tags dragged with no key held move as whole tags, with a bar showing where, and the commas come out right', [r.slice(0, 5), barSeen]);
  ok(await undoN() === u + 1, 'as one step for Undo');
  await page.keyboard.press('Control+z'); ok((await list()).join() === before.join(), 'which Undo takes back');
  await page.evaluate(() => { const ta = document.getElementById('tagText'), t = Datasetup.tagRects()[5]; ta.focus(); ta.setSelectionRange(t.start + 1, t.end - 1); });
  ok(await page.evaluate(() => { const ta = document.getElementById('tagText'); const ev = new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() }); ta.dispatchEvent(ev); const mine = document.getElementById('tagBox').classList.contains('moving'); ta.dispatchEvent(new DragEvent('dragend', { bubbles: true })); return !mine; }), 'a selection inside one tag is left to the browser, to move part of a tag’s wording');
  await page.evaluate(() => { const ta = document.getElementById('tagText'); ta.setSelectionRange(0, 0); });

  // ---------------- one per line
  await page.evaluate(() => Datasetup.setSetting('tagBoxH', 420)); await page.click('#bTagLines');
  const rows = () => page.evaluate(() => [...document.querySelectorAll('#tagLines .tl:not(.add) input')].map(i => i.value));
  r = await page.evaluate(() => ({ lines: !document.getElementById('tagLines').hidden, box: document.getElementById('tagText').hidden, on: document.getElementById('bTagLines').classList.contains('on'), add: document.querySelectorAll('#tagLines .tl.add').length }));
  ok(r.lines && r.box && r.on && r.add === 1 && (await rows()).join(', ') === START, 'the lines button shows the same tags one per line, with a place to add one', r);
  await page.locator('#tagLines .tl input').nth(3).fill('crimson dress');
  ok((await list())[3] === 'crimson dress' && (await rows()).length === 19, 'typing in a line changes that tag', (await list())[3]);
  await page.locator('#tagLines .tl.add input').click(); await page.keyboard.type('hat, gloves'); await page.keyboard.press('Enter');
  r = await list(); ok(r.length === 21 && r[19] === 'hat' && r[20] === 'gloves' && (await rows()).length === 21, 'the last line adds tags; a comma splits what is typed into several', r.slice(-3));
  await page.locator('#tagLines .tl').nth(1).hover(); await page.locator('#tagLines .tl').nth(1).locator('button').click();
  ok((await list())[1] === 'solo' && (await rows()).length === 20, 'the cross removes a tag');
  await page.locator('#tagLines .tl input').nth(0).click(); await page.keyboard.press('End'); await page.keyboard.press('Enter'); await page.keyboard.type('new one');
  r = await list(); ok(r[1] === 'new one' && r[0] === 'mychar', 'Enter in a line makes a new one after it', r.slice(0, 3));
  await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace'); await page.keyboard.press('Backspace');
  ok((await list())[1] === 'solo' && await page.evaluate(() => document.activeElement.value) === 'mychar', 'Backspace in an emptied line removes it and steps to the line above');
  u = await undoN();
  const g = await page.locator('#tagLines .tl:not(.add) .grip').last().boundingBox(), t0 = await page.locator('#tagLines .tl').nth(0).boundingBox();
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down(); await page.mouse.move(t0.x + 40, t0.y + 30, { steps: 4 }); await page.mouse.move(t0.x + 40, t0.y + 3, { steps: 3 }); await page.mouse.up();
  r = await list(); ok(r[0] === 'gloves' && r[1] === 'mychar' && (await rows())[0] === 'gloves' && await undoN() === u + 1, 'dragging a line by its grip moves the tag, as one Undo step', r.slice(0, 3));
  await page.locator('#tagLines .tl input').nth(0).click(); await page.keyboard.press('Control+z');
  await page.evaluate(() => Datasetup.setSetting('tagBoxH', 120)); await page.waitForTimeout(100);
  { const box = await page.locator('#tagLines').boundingBox(), g0 = await page.locator('#tagLines .tl:not(.add) .grip').first().boundingBox();
    await page.mouse.move(g0.x + g0.width / 2, g0.y + g0.height / 2); await page.mouse.down(); await page.mouse.move(box.x + 60, box.y + box.height - 6, { steps: 4 }); await page.waitForTimeout(900);
    r = await page.evaluate(() => { const b = document.getElementById('tagLines'); return [b.scrollTop, b.scrollHeight - b.clientHeight]; }); await page.mouse.up(); }
  ok(r[0] > 40 && r[0] === r[1], 'holding a dragged line at the edge of the list scrolls it, so a tag can be taken past what is in view', r);
  await page.evaluate(() => Datasetup.setSetting('tagBoxH', 420)); await page.waitForTimeout(100);
  ok((await list())[0] === 'mychar' && (await rows())[0] === 'mychar', 'Ctrl+Z works in the lines too');
  await page.evaluate(() => Datasetup.setSetting('hlGroups', [{ name: 'Hair', color: '#6cb6ff', words: 'long hair', on: true }])); await page.waitForTimeout(150);
  r = await page.evaluate(() => [...document.querySelectorAll('#tagLines .tl input')].filter(i => i.style.color).map(i => i.value + ':' + i.style.color));
  ok(r.length === 1 && r[0] === 'long hair:rgb(108, 182, 255)', 'highlight colours apply to the lines', r);
  await page.keyboard.press('Control+s'); await page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  r = read('01_jagged.txt'); ok(r === (await rows()).join(', ') && r.startsWith('mychar, solo, crimson dress'), 'saving writes the lines as one comma-separated file', r.slice(0, 40));
  await page.waitForTimeout(700); await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp && !document.getElementById('tagText').readOnly);
  ok(await page.evaluate(() => !document.getElementById('tagLines').hidden && document.querySelectorAll('#tagLines .tl:not(.add)').length === 20), 'the choice of view is remembered');
  await page.click('#bTagLines'); ok(await page.evaluate(() => !document.getElementById('tagText').hidden && document.getElementById('tagLines').hidden && document.getElementById('tagText').value.startsWith('mychar, solo')), 'and the button goes back to the box of text');
  // ---------------- tags that may be redundant
  r = await page.evaluate(() => Datasetup.redundancy(['dress', 'red dress', 'long hair', 'very long hair', 'medium hair', 'brown hair', 'blue eyes', 'green eyes', 'red', 'hair ornament', 'blue dress']).map(m => m ? m.kind + m.other : '-').join(' '));
  ok(r === 'sure1 - maybe3 maybe2 maybe2 - maybe7 maybe6 - - -', 'a tag that ends a longer one is redundant; a stronger form, or two values of one scale, only may be; a colour and a length of hair are not', r);
  const setText = async (t) => { await page.click('#tagText'); await page.keyboard.press('Control+a'); await page.keyboard.type(t); await page.waitForTimeout(80); };
  const marks = () => page.evaluate(() => [...document.querySelectorAll('#tagBox .tback .rd')].map(x => x.textContent + ':' + x.className.replace('rd ', '')).join());
  await setText('mychar, dress, red dress, medium hair, long hair, smile');
  ok(await marks() === 'dress:sure,medium hair:maybe,long hair:maybe', 'they are underlined in the Tags box: red for redundant, orange for possibly', await marks());
  ok(await page.evaluate(() => document.querySelector('#tagBox .tback').textContent === document.getElementById('tagText').value), 'the underlines leave the text itself exactly as typed');
  let p = await at('medium hair'); await page.mouse.click(p[0], p[1], { button: 'right' });
  r = await page.evaluate(() => ({ open: !document.getElementById('ctx').hidden, items: [...document.querySelectorAll('#ctx button')].map(b => b.textContent) }));
  ok(r.open && r.items.length >= 5 && r.items[0] === 'Remove “medium hair”' && r.items[1] === 'Remove “long hair”' && r.items[2] === 'Both are right in this image' && /^Never underline/.test(r.items[3]) && /^Never suggest “medium hair”$/.test(r.items[r.items.length - 4]) && r.items.slice(-3).join('|') === 'Cut|Copy|Paste', 'a right-click on a marked tag offers to remove either of the two, to accept both in this image, or never to mark the pair; what can be done with the tag itself follows', r);
  await page.locator('#ctx button').nth(2).click(); ok(await marks() === 'dress:sure' && await val() === 'mychar, dress, red dress, medium hair, long hair, smile', '“both are right in this image” stops marking that pair and changes no text', await marks());
  await page.keyboard.press('PageDown'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel.startsWith('02') && !document.getElementById('tagText').readOnly); await setText('medium hair, long hair, hat, red hat');
  ok(await marks() === 'medium hair:maybe,long hair:maybe,hat:sure', 'but only there: the same pair is still marked in another image', await marks());
  p = await at('hat'); await page.mouse.click(p[0], p[1], { button: 'right' }); await page.locator('#ctx button').nth(3).click();
  ok(await marks() === 'medium hair:maybe,long hair:maybe' && await page.evaluate(() => Datasetup.S.redunOk.join()) === 'hat|red hat', '“never underline this pair” adds it to the list of exceptions', await marks());
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('redunList')); r = await page.evaluate(() => document.getElementById('redunList').value);
  await page.fill('#redunList', 'medium hair | long hair'); await page.locator('#redunList').blur(); await page.keyboard.press('Escape');
  ok(r === 'hat | red hat' && await marks() === 'hat:sure', 'the exceptions are listed in Settings, where they can be edited', [r, await marks()]);
  r = await page.evaluate(() => Datasetup.tagFns.redundant()('hat, red hat', Datasetup.doc.entry)); ok(r === 'red hat', 'the Bulk action follows the exceptions too', r);
  await page.evaluate(() => Datasetup.setSetting('redunOk', [])); await page.keyboard.press('Control+z'); await page.keyboard.press('PageUp'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel.startsWith('01') && !document.getElementById('tagText').readOnly);
  p = await at('dress'); await page.mouse.click(p[0], p[1], { button: 'right' }); await page.locator('#ctx button').nth(0).click();
  ok(await val() === 'mychar, red dress, medium hair, long hair, smile' && await marks() === '', 'removing from the menu takes that tag out', await val());
  p = await at('smile'); await page.mouse.click(p[0], p[1], { button: 'right' }); ok(await page.evaluate(() => { const m = document.getElementById('ctx'); return !m.hidden && m.querySelector('button').textContent === 'Remove from this image' && !/underline/.test(m.textContent); }), 'a tag that is not marked gets the menu for the tag alone'); await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  r = await page.evaluate(() => [Datasetup.tagFns.redundant()('dress, red dress, long hair, very long hair, hair'), Datasetup.tagFns.redundant()('red dress,  smile')]);
  ok(r[0] === 'red dress, long hair, very long hair' && r[1] === 'red dress,  smile', 'the Bulk action removes only the certain ones, and leaves a file with none exactly as it is', r);
  await page.evaluate(() => Datasetup.setSetting('redunMark', false)); await setText('dress, red dress'); ok(await marks() === '', 'the underlining can be switched off in Settings');
  await page.evaluate(() => { Datasetup.setSetting('redunMark', true); Datasetup.setSetting('redunOk', []); }); await page.keyboard.press('Control+z');
  // the scales and colour words are settings
  const kinds = (tags) => page.evaluate(t => Datasetup.redundancy(t).map(m => m ? m.kind : '-').join(' '), tags);
  ok(await kinds(['calm sea', 'rough sea', 'red dress', 'blue dress', 'teal eyes', 'blue eyes']) === '- - - - - -', 'words that are in no scale, and colours before a word that is not listed, are not marked');
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('redunScales')); r = await page.evaluate(() => document.querySelector('[data-k="redunScales"]').value.split('\n').length);
  await page.fill('[data-k="redunScales"]', 'calm, Rough, stormy\nshort, long'); await page.locator('[data-k="redunScales"]').blur();
  await page.fill('[data-k="redunColours"]', 'teal, blue, red'); await page.locator('[data-k="redunColours"]').blur();
  await page.fill('[data-k="redunColourOf"]', 'eyes, dress'); await page.locator('[data-k="redunColourOf"]').blur();
  ok(r === 4 && await kinds(['calm sea', 'rough sea', 'red dress', 'blue dress', 'teal eyes', 'blue eyes', 'medium hair', 'long hair']) === 'maybe maybe maybe maybe maybe maybe - -', 'the scales, the colour words and the words colours count before can be changed in Settings', r);
  await page.click('#bRedunScalesReset'); await page.keyboard.press('Escape');
  ok(await kinds(['calm sea', 'rough sea', 'medium hair', 'long hair']) === '- - maybe maybe' && await page.evaluate(() => Datasetup.S.redunScales === Datasetup.FACTORY.redunScales), 'and one button brings the built-in ones back');
  // the one-per-line view shows the same underlines and the same menu
  await setText('mychar, dress, red dress, short hair, long hair, smile'); await page.click('#bTagLines');
  const lmarks = () => page.evaluate(() => [...document.querySelectorAll('#tagLines .tl input.rd')].map(i => i.value + ':' + (i.classList.contains('sure') ? 'sure' : 'maybe')).join());
  ok(await lmarks() === 'dress:sure,short hair:maybe,long hair:maybe' && await page.evaluate(() => getComputedStyle(document.querySelector('#tagLines .tl input.sure')).textDecorationStyle) === 'wavy', 'with one tag per line the same tags are underlined', await lmarks());
  await page.locator('#tagLines .tl input').nth(1).fill('shoes'); ok(await lmarks() === 'short hair:maybe,long hair:maybe', 'and the underlines follow what is typed in a line', await lmarks());
  await page.locator('#tagLines .tl input').nth(3).click({ button: 'right' });
  r = await page.evaluate(() => ({ open: !document.getElementById('ctx').hidden, items: [...document.querySelectorAll('#ctx button')].map(b => b.textContent) }));
  ok(r.open && r.items.length >= 5 && r.items[0] === 'Remove “short hair”' && /^Never underline/.test(r.items[3]), 'a right-click on a marked line gives the same menu', r);
  await page.locator('#ctx button').nth(0).click();
  ok((await rows()).join(', ') === 'mychar, shoes, red dress, long hair, smile' && await lmarks() === '', 'and removing from it takes that line out', await rows());
  await page.click('#bTagLines'); await page.click('#tagText'); await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z');

  r = await page.evaluate(() => { const missing = []; document.querySelectorAll('button, [data-k], #fText, #fKind').forEach(el => { if (el.closest('#keyList, #dlg') || !el.offsetParent) return; const t = el.title || (el.closest('.c') || {}).title; if (!t) missing.push(el.id || el.dataset.k || el.textContent); }); return missing; });
  ok(r.length === 0, 'every control shown has a description', r);

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
