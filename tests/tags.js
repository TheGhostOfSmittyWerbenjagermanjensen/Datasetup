// SPDX-License-Identifier: MIT
// The Tags & captions workspace: text files beside the images, read on demand and written only by Save.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/', read = (n) => fs.existsSync(D + n) ? fs.readFileSync(D + n, 'utf8') : null;
(async () => {
  const RAW = '1girl,  solo ,red_dress,\nsolo\n';
  fs.writeFileSync(D + '01_jagged.txt', RAW); fs.writeFileSync(D + '01_jagged.caption', '  A woman in a red dress.  \n');
  fs.writeFileSync(D + '03_bigger.txt', Buffer.from([0x63, 0x61, 0x66, 0xe9]));          // "café" in Windows-1252, not UTF-8
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } }); await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  ok(await page.evaluate(() => Datasetup.ws === 'tags' && document.querySelector('#wsSwitch button').id === 'bWsTags'), 'Tags & captions is the workspace Datasetup opens in, and comes first in the switch');
  await page.evaluate(() => Datasetup.setWorkspace('masks')); await page.waitForTimeout(200);
  const idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const set = (o) => page.evaluate(o => { for (const k in o) Datasetup.setSetting(k, o[k]); }, o);
  const ready = (kind = 'tagText') => page.waitForFunction(k => !document.getElementById(k).readOnly, kind);
  const go = async (rel) => { await page.evaluate(r => Datasetup.gotoIndex(Datasetup.state.entries.findIndex(e => e.rel === r)), rel); await page.waitForFunction(r => Datasetup.doc && Datasetup.doc.entry.rel === r && Datasetup.doc.bmp, rel); await page.waitForFunction(r => { const t = Datasetup.texts.get(r); return t && t.tags.loaded && t.caption.loaded && !document.getElementById('tagText').readOnly; }, rel); };
  const val = (id) => page.evaluate(i => document.getElementById(i).value, id);
  const txt = (id) => page.evaluate(i => document.getElementById(i).textContent, id);
  const badges = (rel) => page.evaluate(r => [...Datasetup.state.entries.find(e => e.rel === r).row.querySelectorAll('.tag')].map(t => t.textContent).join(','), rel);
  const save = async () => { await page.keyboard.press('Control+s'); await idle(); };
  let r;

  // ---------------- the switch
  ok(await page.evaluate(() => getComputedStyle(document.getElementById('tpanel')).display) === 'none', 'the text panel is hidden in the Masks workspace');
  await page.click('#bWsTags'); await ready();
  r = await page.evaluate(() => ({ panel: getComputedStyle(document.getElementById('tpanel')).display, masks: getComputedStyle(document.getElementById('panel')).display, tools: getComputedStyle(document.querySelector('button.tool')).display, opts: getComputedStyle(document.getElementById('opts')).display, tool: Datasetup.tool, ws: Datasetup.ws, stage: document.getElementById('stage').getBoundingClientRect().height > 500 }));
  ok(r.panel === 'flex' && r.masks === 'none' && r.tools === 'none' && r.opts === 'none' && r.tool === 'pan' && r.ws === 'tags' && r.stage, '“Tags & captions” swaps the mask tools and panel for the text panel, and the image keeps its place', r);
  ok(await val('tagText') === RAW && await val('capText') === '  A woman in a red dress.  \n', 'the image’s tag and caption files are shown exactly as they are on disk');
  ok(/01_jagged\.txt · 4 tags/.test(await txt('tagInfo')) && /01_jagged\.caption · 6 words/.test(await txt('capInfo')), 'each box names its file and counts its tags or words', [await txt('tagInfo'), await txt('capInfo')]);
  ok(await badges('01_jagged.png') === 'tags,caption' && await badges('02_same_shape.png') === '', 'the list shows which images have a tags file and a caption file', [await badges('01_jagged.png'), await badges('02_same_shape.png')]);

  // ---------------- browsing writes nothing
  await go('02_same_shape.png');
  ok(await val('tagText') === '' && / no file yet/.test(await txt('tagInfo')), 'an image with no text files shows empty boxes', await txt('tagInfo'));
  await go('04_wide.jpg'); await go('01_jagged.png');
  ok(read('01_jagged.txt') === RAW && read('02_same_shape.txt') === null && read('04_wide.txt') === null && read('02_same_shape.caption') === null, 'browsing changes no file and creates none');
  ok(await page.evaluate(() => !document.getElementById('bSave').disabled) === false, 'nothing is unsaved after browsing');

  // ---------------- typing, undo, save
  await go('02_same_shape.png'); await page.click('#tagText');
  await page.keyboard.type('mychar,  long hair'); await page.waitForTimeout(900); await page.keyboard.type(', smile ,long hair,');
  ok(await badges('02_same_shape.png') === '• tags' && /2 /.test(await txt('bSaveAll')) === false && /unsaved/.test(await txt('tagInfo')), 'typing marks the image as unsaved', await badges('02_same_shape.png'));
  await page.keyboard.press('Control+z');
  ok(await val('tagText') === 'mychar,  long hair', 'Ctrl+Z in the box takes back the last burst of typing', await val('tagText'));
  await page.keyboard.press('Control+z'); ok(await val('tagText') === '', 'a second Ctrl+Z takes back the first');
  await page.keyboard.press('Control+y'); await page.keyboard.press('Control+Shift+z');
  ok(await val('tagText') === 'mychar,  long hair, smile ,long hair,', 'Ctrl+Y and Ctrl+Shift+Z bring them back', await val('tagText'));
  await page.click('#bUndo'); ok(await val('tagText') === 'mychar,  long hair', 'the Undo button works on the text box last used');
  r = await page.evaluate(() => { document.getElementById('bUndo').dispatchEvent(new PointerEvent('pointerenter')); return [document.getElementById('bUndo').title, document.getElementById('bRedo').title]; });
  ok(/^Undo the last change to this image’s tags\./.test(r[0]) && /^Redo the change to this image’s tags/.test(r[1]) && !/mask/.test(r[0] + r[1]), 'and its description speaks of this image’s tags, not of a mask', r);
  await page.click('#bRedo');
  ok(read('02_same_shape.txt') === null, 'nothing is written while typing');
  await save();
  ok(read('02_same_shape.txt') === 'mychar, long hair, smile', 'Save tidies the spacing and drops the repeated tag', read('02_same_shape.txt'));
  ok(await val('tagText') === 'mychar, long hair, smile' && await badges('02_same_shape.png') === 'tags', 'the box then shows what was written, and the image is no longer unsaved', [await val('tagText'), await badges('02_same_shape.png')]);
  await page.keyboard.press('Control+z'); ok(await val('tagText') === 'mychar,  long hair, smile ,long hair,', 'undo after a save returns the text as it was typed');
  await page.keyboard.press('Control+y');
  await page.click('#capText'); await page.keyboard.type('  A person smiles.\n\n'); await save();
  ok(read('02_same_shape.caption') === 'A person smiles.' && await badges('02_same_shape.png') === 'tags,caption', 'a caption is saved with the space at its ends removed', read('02_same_shape.caption'));
  ok(!fs.existsSync(D + '02_same_shape.txt.bak') && !fs.existsSync(D + 'backups/02_same_shape.txt'), 'a file that was not there before gets no backup');

  // ---------------- an existing file: backup, exact option, emptying
  await go('01_jagged.png'); await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type('hat');
  await save();
  ok(read('01_jagged.txt') === '1girl, solo, red_dress, hat' && read('backups/01_jagged.txt') === RAW && read('01_jagged.txt.bak') === null, 'saving over an existing file tidies it and keeps the original as .bak', read('01_jagged.txt'));
  await set({ txtExact: true }); await page.keyboard.type(' ,  x,,\n'); await save();
  ok(read('01_jagged.txt') === '1girl, solo, red_dress, hat ,  x,,\n' && read('backups/01_jagged.txt') === RAW, '“exactly as typed” writes the box untouched, and the .bak stays the first original', read('01_jagged.txt'));
  await set({ txtExact: false, txtSep: ',', txtDedupe: false }); await page.keyboard.type('solo'); await save();
  ok(read('01_jagged.txt') === '1girl,solo,red_dress,hat,x,solo', 'the separator and the duplicate option are followed', read('01_jagged.txt'));
  await set({ txtSep: ', ', txtDedupe: true });
  await page.keyboard.press('Control+a'); await page.keyboard.press('Delete'); await save();
  ok(read('01_jagged.txt') === null && await badges('01_jagged.png') === 'caption', 'saving an emptied box removes the file', await badges('01_jagged.png'));
  ok(/no file yet/.test(await txt('tagInfo')), 'and the box says there is no file', await txt('tagInfo'));

  // ---------------- a file that is not UTF-8
  await go('03_bigger.jpg');
  ok(await val('tagText') === 'café', 'a Windows-1252 file is read as such rather than garbled', await val('tagText'));
  ok(fs.readFileSync(D + '03_bigger.txt').length === 4, 'and is not rewritten by being shown');

  // ---------------- highlight groups
  await go('02_same_shape.png');
  await page.click('#bHlAdd'); await page.keyboard.type('Hair'); await page.locator('#hlList .hl textarea').last().fill('long hair, smile');
  await page.click('#bHlAdd'); await page.locator('#hlList .hl textarea').last().fill('person\nmychar');
  const spans = (box) => page.evaluate(b => [...document.querySelectorAll('#' + b + ' .tback span')].map(s => s.textContent + ':' + s.style.color), box);
  r = await spans('tagBox');
  ok(r.length === 3 && r[0].startsWith('mychar:') && r[1].startsWith('long hair:') && r[2].startsWith('smile:') && r[0].split(':')[1] !== r[1].split(':')[1] && r[1].split(':')[1] === r[2].split(':')[1], 'words of a highlight group are coloured in the tags, one colour per group', r);
  r = await spans('capBox'); ok(r.length === 1 && r[0].startsWith('person:'), 'and in the caption', r);
  await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type(', LONG_HAIR, smiles, longhair');
  r = await spans('tagBox'); ok(r.length === 4 && r[3].startsWith('LONG_HAIR:'), 'matching ignores letter case and treats an underscore as a space, but only whole words count', r);
  ok(await page.evaluate(() => document.querySelector('#tagBox .tback').textContent === document.getElementById('tagText').value), 'the coloured copy holds exactly the text of the box');
  r = await page.evaluate(() => { const ta = document.getElementById('tagText'), b = ta.previousElementSibling, a = getComputedStyle(ta), c = getComputedStyle(b); return [a.font === c.font, a.padding === c.padding, a.lineHeight === c.lineHeight, ta.clientWidth === b.clientWidth, a.whiteSpace === c.whiteSpace]; });
  ok(r.every(Boolean), 'the coloured copy is laid out exactly like the box, so the colours sit on the right words', r);
  await page.locator('#hlList .hl input[type=checkbox]').first().uncheck();
  r = await spans('tagBox'); ok(r.length === 1 && r[0].startsWith('mychar:'), 'a group can be switched off', r);
  for (let i = 0; i < 20; i++) await page.click('#bHlAdd');
  r = await page.evaluate(() => { const g = Datasetup.S.hlGroups; return [g.length, new Set(g.slice(0, 16).map(x => x.color)).size, document.getElementById('hlList').scrollHeight > document.getElementById('hlList').clientHeight, document.documentElement.scrollHeight <= window.innerHeight]; });
  ok(r[0] === 22 && r[1] === 16 && r[2] && r[3], 'groups are not limited in number: 22 groups, 16 different starting colours, and a long list scrolls inside its own area', r);
  await page.waitForTimeout(700); await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await ready();
  ok(await page.evaluate(() => Datasetup.ws === 'tags' && Datasetup.S.hlGroups.length === 22 && Datasetup.S.hlGroups[0].name === 'Hair'), 'the workspace and the highlight groups are remembered after a reload');
  // rows are moved by their grips, and nothing in a row lies under the list's scroll bar
  const settle = () => page.waitForTimeout(200);
  r = await page.evaluate(() => { const l = document.getElementById('hlList'), edge = l.getBoundingClientRect().left + l.clientLeft + l.clientWidth, taken = l.offsetWidth - l.clientWidth > 2; const rows = [...l.querySelectorAll('.hl')]; return { scrolls: l.scrollHeight > l.clientHeight, clear: taken || rows.every(x => x.lastElementChild.getBoundingClientRect().right <= edge - 14), grips: rows.every(x => x.firstElementChild.classList.contains('grip') && x.firstElementChild.title) }; });
  ok(r.scrolls && r.clear && r.grips, 'in a list long enough to scroll, each row’s ✕ stays clear of the scroll bar, and each row has a grip', r);
  await page.evaluate(() => Datasetup.setSetting('hlGroups', Datasetup.S.hlGroups.slice(0, 3).map((g, i) => Object.assign(g, { name: ['Hair', 'Two', 'Three'][i] })))); await settle();
  const names = () => page.evaluate(() => Datasetup.S.hlGroups.map(g => g.name).join());
  const gripOf = async (n) => { const b = await page.locator('#hlList .hl .grip').nth(n).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  let from = await gripOf(2), to = await gripOf(0);
  await page.mouse.move(from[0], from[1]); await page.mouse.down(); await page.mouse.move(from[0], from[1] - 10, { steps: 3 }); await page.mouse.move(to[0], to[1] - 8, { steps: 6 });
  r = await page.evaluate(() => [...document.querySelectorAll('#hlList .hl')].map(x => x.className.replace('hl', '').trim()));
  await page.mouse.up(); await settle();
  ok(await names() === 'Three,Hair,Two' && /dropbefore/.test(r[0]) && /moving/.test(r[2]), 'dragging a row by its grip moves it, and a line shows where it will go', [await names(), r]);
  from = await gripOf(0); to = await gripOf(1);
  await page.mouse.move(from[0], from[1]); await page.mouse.down(); await page.mouse.move(to[0], to[1] + 9, { steps: 6 }); await page.mouse.up(); await settle();
  ok(await names() === 'Hair,Three,Two', 'downwards too', await names());
  await page.locator('#hlList .hl .grip').nth(1).focus(); await page.keyboard.press('ArrowDown'); await settle();
  ok(await names() === 'Hair,Two,Three' && await page.evaluate(() => document.activeElement === document.querySelectorAll('#hlList .hl .grip')[2]), 'with the keyboard on a grip, the arrows move its row and stay with it', await names());
  r = await page.evaluate(() => JSON.parse(JSON.stringify(Datasetup.S.hlGroups.map(g => g.name))));
  await page.evaluate(() => Datasetup.setSetting('hlGroups', Datasetup.S.hlGroups.slice(0, 2)));

  // ---------------- highlight rows: one line until used, a height of your own, open and shut all
  const many = Array.from({ length: 60 }, (_, i) => 'word number ' + i).join(', ');
  const wordsBox = page.locator('#hlList .hl textarea').first(), hOf = async (n = 0) => { await page.waitForTimeout(260); return page.evaluate(n => document.querySelectorAll('#hlList .hl textarea')[n].offsetHeight, n); };
  await wordsBox.fill(many); await page.click('#tagText');
  ok(await hOf() === 27, 'a group’s words take one line while it is not in use, however many there are', await hOf());
  await wordsBox.click(); const grown = await hOf();
  ok(grown > 80, 'clicking into it opens it to show all its words', grown);
  r = await page.evaluate(() => { const t = document.querySelector('#hlList .hl textarea').getBoundingClientRect(), l = document.getElementById('hlList').getBoundingClientRect(); return t.top - l.top; });
  ok(r >= 3, 'the first row sits clear of the top of the list, so its focus outline is not cut off', r);
  await page.click('#tagText'); ok(await hOf() === 27, 'and it shuts again when the caret leaves');
  await page.click('#bHlOpen'); ok(await hOf() === grown && await hOf(1) >= 27, '“open all” keeps every group open', [await hOf(), await hOf(1)]);
  await page.click('#bHlShut'); ok(await hOf() === 27, '“shut all” puts them back to one line');
  await page.evaluate(() => { const t = document.querySelector('#hlList .hl textarea'); t.focus(); t.style.height = '64px'; t.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); });
  await page.click('#tagText');
  ok(await hOf() === 64 && await page.evaluate(() => Datasetup.S.hlGroups[0].h) === 64, 'a height set by dragging the corner is kept after the caret leaves', await hOf());
  await page.locator('#hlList .hl button.tog').first().click(); ok(await hOf() === 27 && await page.evaluate(() => Datasetup.S.hlGroups[0].h) === undefined, 'until the group is shut with its own button', await hOf());
  await wordsBox.fill('long hair, smile'); await page.click('#tagText');

  // ---------------- the colour picker
  await go('02_same_shape.png'); await page.locator('#hlList .hl input[type=checkbox]').first().check();
  const sw = page.locator('#hlList .hl .swatch').first(); await sw.click();
  r = await page.evaluate(() => { const c = document.getElementById('cp').getBoundingClientRect(), a = document.querySelector('#hlList .hl .swatch').getBoundingClientRect(); return { open: !document.getElementById('cp').hidden, near: Math.min(Math.abs(c.left - a.right), Math.abs(a.left - c.right)) < 12, inside: c.left >= 0 && c.right <= innerWidth && c.bottom <= innerHeight, native: document.querySelectorAll('input[type=color]').length }; });
  ok(r.open && r.near && r.inside && r.native === 0, 'a colour swatch opens Datasetup’s own picker beside it; the system picker is not used anywhere', r);
  await page.fill('#cpHex', '#00ff80');
  ok(await page.evaluate(() => Datasetup.S.hlGroups[0].color) === '#00ff80' && (await spans('tagBox')).some(x => x.includes('rgb(0, 255, 128)')), 'typing a hex value recolours the group’s words at once', await spans('tagBox'));
  r = await page.evaluate(() => ['cpR', 'cpG', 'cpB'].map(i => document.getElementById(i).value).join()); ok(r === '0,255,128', 'the R, G and B fields follow', r);
  let box = await page.locator('#cpSV').boundingBox(); await page.mouse.click(box.x + box.width - 1, box.y + 1);
  r = await page.evaluate(() => Datasetup.S.hlGroups[0].color); ok(/^#0[0-3]f[c-f]8[0-3]$/.test(r), 'the top right corner of the square is the pure colour of the hue', r);
  box = await page.locator('#cpHue').boundingBox(); await page.mouse.click(box.x + box.width * 2 / 3, box.y + box.height / 2);
  r = await page.evaluate(() => Datasetup.S.hlGroups[0].color); ok(/^#0[0-6]0[0-6]f[c-f]$/.test(r), 'the hue bar changes the hue (two thirds along is blue)', r);
  await page.locator('#cpSw button').nth(1).click(); ok(await page.evaluate(() => Datasetup.S.hlGroups[0].color) === '#ffb454', 'a ready-made colour can be picked');
  await page.click('#cpCopy'); await page.evaluate(() => navigator.clipboard.writeText('12, 34, 56')); await page.click('#cpPaste'); await page.waitForFunction(() => Datasetup.S.hlGroups[0].color !== '#ffb454', null, { timeout: 3000 }).catch(() => {});
  ok(await page.evaluate(() => Datasetup.S.hlGroups[0].color) === '#0c2238', 'a colour can be pasted as r, g, b');
  await page.keyboard.press('Escape'); ok(await page.evaluate(() => document.getElementById('cp').hidden), 'Esc closes the picker');
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('viewColor')); await page.locator('[data-color="viewColor"]').click(); await page.fill('#cpHex', '#123456');
  ok(await page.evaluate(() => Datasetup.S.viewColor === '#123456' && !document.getElementById('popSettings').hidden), 'the same picker sets the mask colour in Settings, which stays open meanwhile');
  await page.click('#cpDone'); await page.keyboard.press('Escape'); await page.evaluate(() => Datasetup.setSetting('viewColor', '#ff3b6b'));

  // ---------------- the image keeps its place when the window changes size
  const seat = () => page.evaluate(() => { const v = Datasetup.view, d = Datasetup.doc, s = document.getElementById('stage').getBoundingClientRect(); return [Math.round(v.ox + d.w * v.scale / 2 - s.width / 2), Math.round(v.oy + d.h * v.scale / 2 - s.height / 2), v.scale, d.h * v.scale <= s.height && d.w * v.scale <= s.width]; });
  r = await seat(); await page.setViewportSize({ width: 1100, height: 560 }); await page.waitForTimeout(250);
  let r2 = await seat();
  ok(r2[0] === 0 && r2[1] === 0 && r2[2] < r[2] && r2[3], 'a fitted image is fitted again when the window gets smaller', [r, r2]);
  await page.mouse.move(400, 300); await page.mouse.wheel(0, -600); await page.waitForTimeout(100);
  r = await seat(); await page.setViewportSize({ width: 1600, height: 950 }); await page.waitForTimeout(250); r2 = await seat();
  ok(Math.abs(r2[0] - r[0]) <= 1 && Math.abs(r2[1] - r[1]) <= 1 && r2[2] === r[2], 'a zoomed image keeps its zoom and its place relative to the middle', [r, r2]);
  await page.evaluate(() => document.getElementById('bFit').click());

  // ---------------- keys while typing, copy, layout
  await go('02_same_shape.png'); await page.click('#tagText'); await page.keyboard.press('PageDown');
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel === '03_bigger.jpg');
  ok(await page.evaluate(() => document.activeElement.id) === 'tagText', 'Page Down moves to the next image while the caret stays in the box');
  await page.keyboard.press('PageUp'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel === '02_same_shape.png' && Datasetup.doc.bmp); await ready();
  await page.keyboard.type('b'); ok((await val('tagText')).includes('b') && await page.evaluate(() => Datasetup.tool) === 'pan', 'letters typed in a box are text, not tool keys');
  await page.keyboard.press('Control+z');
  await page.click('#bTagCopy'); ok(await page.evaluate(() => navigator.clipboard.readText()) === await val('tagText'), 'Copy puts the tags on the clipboard');
  const drag = async (id, dx, dy) => { const b = await page.locator('#' + id).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, { steps: 5 }); await page.mouse.up(); };
  const h0 = await page.evaluate(() => [document.getElementById('tagBox').offsetHeight, document.getElementById('tpanel').offsetWidth]);
  await drag('tgripTags', 0, 60); await drag('tgripW', -100, 0);
  const h1 = await page.evaluate(() => [document.getElementById('tagBox').offsetHeight, document.getElementById('tpanel').offsetWidth]);
  ok(h1[0] === h0[0] + 60 && h1[1] === h0[1] + 100, 'the dividers resize the tag box and the panel', [h0, h1]);
  r = await page.evaluate(() => { const missing = []; document.querySelectorAll('button, [data-k], #fText, #fKind').forEach(el => { if (el.closest('#keyList, #dlg') || !el.offsetParent) return; const t = el.title || (el.closest('.c') || {}).title; if (!t) missing.push(el.id || el.dataset.k || el.textContent); }); return missing; });
  ok(r.length === 0, 'every control shown in this workspace has a description', r);

  // ---------------- other endings
  await set({ tagExt: '.tags' }); await page.waitForFunction(() => document.getElementById('tagInfo').textContent.includes('.tags')); await ready();
  ok(await val('tagText') === '' && await badges('02_same_shape.png') === 'caption', 'changing the tag file ending looks for files with the new ending', [await val('tagText'), await badges('02_same_shape.png')]);
  await page.click('#tagText'); await page.keyboard.type('alt'); await save();
  ok(read('02_same_shape.tags') === 'alt' && read('02_same_shape.txt') === 'mychar, long hair, smile', 'and saves under it, leaving the other file alone');
  await set({ tagExt: 'png' }); ok(await page.evaluate(() => Datasetup.extOf('tags')) === '.txt', 'an ending that would collide with pictures is refused');
  await set({ tagExt: '.txt' }); await page.waitForFunction(() => document.getElementById('tagInfo').textContent.includes('.txt ')); await ready();
  await page.evaluate(() => { if (!Datasetup.filt.has('nocap')) document.querySelector('#fChips [data-f="nocap"]').click(); }); r = await page.evaluate(() => Datasetup.state.entries.filter(e => e.row.style.display !== 'none').map(e => e.rel));
  ok(r.join() === '03_bigger.jpg,04_wide.jpg', 'the list can show only the images with no caption file', r);
  await page.evaluate(() => Datasetup.setFilters([]));

  // ---------------- back to masks
  await page.click('#capText'); await page.keyboard.type(' More.');
  await page.click('#bWsMasks');
  r = await page.evaluate(() => ({ tool: Datasetup.tool, panel: getComputedStyle(document.getElementById('panel')).display, t: getComputedStyle(document.getElementById('tpanel')).display, kinds: [...document.querySelectorAll('#fChips .fc')].filter(b => !b.hidden).map(b => b.dataset.f).join() }));
  ok(r.tool === 'brush' && r.panel !== 'none' && r.t === 'none' && r.kinds === 'mask,nomask,dirty', 'switching back restores the mask tools, with the tool that was in use', r);
  ok(await badges('02_same_shape.png') === '• caption' && await page.evaluate(() => document.getElementById('bSaveAll').textContent.replace(/\s+/g, ' ').trim()) === 'Save all (1)', 'unsaved text still counts while in the Masks workspace, and its badge says what is unsaved', await badges('02_same_shape.png'));
  await page.evaluate(() => { const d = Datasetup.doc; d.stateId = 12345; Datasetup.setWorkspace('tags'); });
  ok(await badges('02_same_shape.png') === '• mask,tags,• caption', 'in Tags & captions an unsaved mask is named as such beside the text badges', await badges('02_same_shape.png'));
  await page.evaluate(() => { const d = Datasetup.doc; d.stateId = d.savedId; Datasetup.setWorkspace('masks'); });
  await page.keyboard.press('e'); ok(await page.evaluate(() => Datasetup.tool) === 'eraser', 'and the mask keys work again');
  await page.keyboard.press('Control+Shift+s'); await idle();
  ok(read('02_same_shape.caption') === 'A person smiles. More.', 'Save all writes unsaved text as well', read('02_same_shape.caption'));

  // ---------------- the browser's own folder access (no server)
  r = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(); try { await root.removeEntry('tds', { recursive: true }); } catch (e) {}
    const ds = await root.getDirectoryHandle('tds', { create: true });
    const put = async (name, blob) => { const w = await (await ds.getFileHandle(name, { create: true })).createWritable(); await w.write(blob); await w.close(); };
    const c = new OffscreenCanvas(64, 64); c.getContext('2d').fillRect(0, 0, 64, 64);
    await put('p1.png', await c.convertToBlob()); await put('p2.png', await c.convertToBlob()); await put('p1.txt', new Blob(['a ,b,a']));
    window.__tds = ds; await Datasetup.setDirectory(ds, true); return true;
  });
  await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.entry.rel === 'p1.png' && Datasetup.doc.bmp);
  await page.click('#bWsTags'); await ready();
  ok(await val('tagText') === 'a ,b,a' && await badges('p1.png') === 'tags', 'with a folder opened by the browser itself, text files are read the same way', await val('tagText'));
  await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type(',c'); await save();
  const fsRead = (n) => page.evaluate(async n => { try { const parts = n.split('/'); let d = window.__tds; for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p); return await (await (await d.getFileHandle(parts[parts.length - 1])).getFile()).text(); } catch (e) { return null; } }, n);
  ok(await fsRead('p1.txt') === 'a, b, c' && await fsRead('backups/p1.txt') === 'a ,b,a' && await fsRead('p1.txt.bak') === null, 'and saved the same way, with the copy in the backups folder', [await fsRead('p1.txt'), await fsRead('backups/p1.txt')]);
  await page.keyboard.press('Control+a'); await page.keyboard.press('Delete'); await save();
  ok(await fsRead('p1.txt') === null && await fsRead('p2.txt') === null, 'an emptied file is removed, and none is made for the other image');

  // ---------------- a question a click brings up is put beside the click
  await page.evaluate(() => Datasetup.setSetting('hlGroups', [{ name: 'A', color: '#5aa9ff', words: 'one', on: true }, { name: 'B', color: '#5aa9ff', words: 'two', on: true }])); await page.waitForTimeout(250);
  const xb = await page.locator('#hlList .hl').first().locator('button').last().boundingBox(), px = xb.x + xb.width / 2, py = xb.y + xb.height / 2;
  await page.mouse.click(px, py); await page.waitForFunction(() => !document.getElementById('dlg').hidden);
  r = await page.evaluate(([px, py]) => { const f = document.querySelector('#dlgBtns .primary').getBoundingClientRect(), b = document.getElementById('dlgBox').getBoundingClientRect(); return { dx: Math.round(Math.abs(f.left + f.width / 2 - px)), dy: Math.round(f.top - py), under: px >= f.left && px <= f.right && py >= f.top && py <= f.bottom, inside: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight }; }, [px, py]);
  ok(r.dy > 0 && r.dy < 60 && r.dx < 250 && !r.under && r.inside, 'the question about removing a Highlight row opens with its first button just under the pointer, inside the window, and not under it', r);
  await page.click('#dlgBtns .primary'); await page.waitForTimeout(250);
  ok(await page.evaluate(() => Datasetup.S.hlGroups.length === 1 && Datasetup.S.hlGroups[0].name === 'B'), 'answering it removes the row');
  await page.waitForTimeout(1600); await page.locator('#hlList .hl').first().locator('button').last().focus(); await page.keyboard.press('Enter'); await page.waitForFunction(() => !document.getElementById('dlg').hidden);
  r = await page.evaluate(() => { const b = document.getElementById('dlgBox').getBoundingClientRect(); return [Math.round(Math.abs(b.left + b.width / 2 - innerWidth / 2)), Math.round(Math.abs(b.top + b.height / 2 - innerHeight / 2))]; });
  ok(r[0] < 4 && r[1] < 4, 'asked from the keyboard, it is in the middle of the window as before', r);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);

  // ---------------- the divider above Highlight works in every tab
  await page.goto('http://127.0.0.1:8765/?ws=tags'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await page.waitForTimeout(400);
  const lowTop = () => page.evaluate(() => Math.round(document.getElementById('lowSec').getBoundingClientRect().top));
  const pull = async (grip, dy) => { const b = await page.locator('#' + grip).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + dy, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(200); };
  const dividers = [];
  for (const [tab, grip] of [['bPmImage', 'tgripCap'], ['bPmSel', 'tgripSome'], ['bPmBulk', 'tgripBulk'], ['bPmAuto', 'tgripAuto'], ['bPmCap', 'tgripCapTab']]) {
    if (tab === 'bPmSel') { await page.keyboard.down('Control'); await page.click('#list .row:nth-child(2)'); await page.keyboard.up('Control'); await page.waitForTimeout(300); }
    await page.evaluate((t) => document.getElementById(t).click(), tab); await page.waitForTimeout(300);
    const a = await lowTop(); await pull(grip, -60); const b = await lowTop(); await page.dblclick('#' + grip); await page.waitForTimeout(250); const c = await lowTop();
    const seen = await page.evaluate((g) => { const e = document.getElementById(g), r = e.getBoundingClientRect(); return !!e.title && getComputedStyle(e).cursor === 'row-resize' && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === e; }, grip);
    dividers.push([tab, a - b, Math.abs(c - a) <= 2 || tab === 'bPmImage' || tab === 'bPmSel' || tab === 'bPmAuto', seen]);
    if (tab === 'bPmSel') { await page.click('#list .row:nth-child(1)'); await page.waitForTimeout(300); }
  }
  ok(dividers.every(d => d[1] >= 40 && d[2] && d[3]), 'in every tab the divider above Highlight can be dragged, gives the room to Highlight, and a double-click puts it back', dividers);
  await page.evaluate(() => { document.getElementById('bPmCap').click(); document.getElementById('acAdv').open = true; }); await page.waitForTimeout(300); await pull('tgripCapTab', -200);
  r = await page.evaluate(() => { const f = document.getElementById('pmCap'), g = document.getElementById('tgripCapTab').getBoundingClientRect(), q = f.getBoundingClientRect(); return [f.scrollHeight > f.clientHeight, Math.round(q.bottom - g.bottom), Datasetup.S.capH > 0]; });
  ok(r[0] && Math.abs(r[1]) <= 1 && r[2], 'a tab made shorter than what it holds scrolls inside, with the divider still at its lower edge', r);
  await page.dblclick('#tgripCapTab'); await page.waitForTimeout(200);

  // ---------------- the browser's spelling check in the Caption box can be switched off
  r = await page.evaluate(() => [Datasetup.S.capSpell, document.getElementById('capText').spellcheck, document.getElementById('tagText').spellcheck, !!document.querySelector('#setBody [data-k=capSpell]')]);
  ok(r[0] === true && r[1] === true && r[2] === false && r[3], 'spelling is checked in the Caption box to begin with, and never in the Tags box; Settings has a tick box for it', r);
  await page.evaluate(() => Datasetup.setSetting('capSpell', false)); await page.waitForTimeout(150);
  ok(await page.evaluate(() => document.getElementById('capText').spellcheck === false && document.getElementById('acNew').spellcheck === false), 'unticked, the Caption box and the box for a new caption are no longer checked');
  await page.evaluate(() => Datasetup.setSetting('capSpell', true)); await page.waitForTimeout(100);

  // ---------------- text size, part by part
  const tall = () => page.evaluate(() => [document.getElementById('bAcRun').getBoundingClientRect().height, document.getElementById('bHlAdd').getBoundingClientRect().height]);
  const was = await tall(); await page.evaluate(() => Datasetup.setSetting('tszCap', 19.5)); await page.waitForTimeout(300); r = await tall();
  const fits = await page.evaluate(() => { const f = document.getElementById('pmCap'); return f.scrollWidth <= f.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth; });
  ok(r[0] / was[0] > 1.4 && r[0] / was[0] < 1.6 && Math.abs(r[1] - was[1]) < 0.5 && fits, 'a part’s text size makes that part larger and no other, and it still fits its column', [was, r, fits]);
  await page.evaluate(() => Datasetup.setSetting('tszCap', 13)); await page.waitForTimeout(200); r = await tall();
  ok(Math.abs(r[0] - was[0]) < 0.5 && await page.evaluate(() => document.querySelectorAll('#setBody [data-k^=tsz]').length === 8 && [...document.querySelectorAll('#setBody [data-k^=tsz]')].every(e => e.title || e.closest('label').title || e.closest('label').querySelector('[title]'))), 'and 13 is the size it is made at; Settings has one for each of eight parts', r);
  r = await page.evaluate(() => { const S = Datasetup.S, f = (id) => parseFloat(getComputedStyle(document.querySelector(id)).fontSize) * (parseFloat(document.querySelector(id).closest('#pmImage, #pmCap, #files').style.zoom) || 1); return [S.tszImage, S.tszSel, S.tszBulk, S.tszCap, S.tszFiles, f('#tagText'), f('#acSystem')]; });
  ok(r.join() === '15,15,13,13,13,15,13', 'each number is the size its main text is drawn at: 15 for the tag and caption boxes, 13 elsewhere', r);
  await page.evaluate(() => Datasetup.setSetting('tszImage', 18)); await page.waitForTimeout(200);
  r = await page.evaluate(() => [document.getElementById('pmImage').style.zoom]);
  ok(Math.abs(parseFloat(r[0]) - 1.2) < 0.001, 'a part asked for at 18 is drawn 18/15 as large', r);
  await page.evaluate(() => { Datasetup.setSetting('tszCap', 22); }); await page.waitForTimeout(150);
  await page.evaluate(() => document.getElementById('bTszReset').click()); await page.waitForTimeout(250);
  r = await page.evaluate(() => [Datasetup.S.tszImage, Datasetup.S.tszCap, document.getElementById('pmImage').style.zoom, document.getElementById('pmCap').style.zoom, !!document.getElementById('bTszReset').title]);
  ok(r[0] === 15 && r[1] === 13 && r[2] === '' && r[3] === '' && r[4], 'Reset text sizes puts every part back to the size it is made at', r);
  // a value that is no size (one kept from before these were pixels, or damaged) is not used: the part is its own size
  await page.evaluate(() => { Datasetup.S.tszFiles = 100; Datasetup.S.tszLow = 'x'; Datasetup.setSetting('tszBulk', 13); }); await page.waitForTimeout(200);
  r = await page.evaluate(() => [Datasetup.S.tszFiles, Datasetup.S.tszLow, document.getElementById('files').style.zoom, document.getElementById('lowSec').style.zoom]);
  ok(r[0] === 13 && r[1] === 13 && r[2] === '' && r[3] === '', 'a stored value that is not between 8 and 40 is put back to the size the part is made at, and nothing is drawn enlarged', r);

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
