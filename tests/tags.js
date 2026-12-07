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
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp);
  const idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  const set = (o) => page.evaluate(o => { for (const k in o) MaskStudio.setSetting(k, o[k]); }, o);
  const ready = (kind = 'tagText') => page.waitForFunction(k => !document.getElementById(k).readOnly, kind);
  const go = async (rel) => { await page.evaluate(r => MaskStudio.gotoIndex(MaskStudio.state.entries.findIndex(e => e.rel === r)), rel); await page.waitForFunction(r => MaskStudio.doc && MaskStudio.doc.entry.rel === r && MaskStudio.doc.bmp, rel); await page.waitForFunction(r => { const t = MaskStudio.texts.get(r); return t && t.tags.loaded && t.caption.loaded && !document.getElementById('tagText').readOnly; }, rel); };
  const val = (id) => page.evaluate(i => document.getElementById(i).value, id);
  const txt = (id) => page.evaluate(i => document.getElementById(i).textContent, id);
  const badges = (rel) => page.evaluate(r => [...MaskStudio.state.entries.find(e => e.rel === r).row.querySelectorAll('.tag')].map(t => t.textContent).join(','), rel);
  const save = async () => { await page.keyboard.press('Control+s'); await idle(); };
  let r;

  // ---------------- the switch
  ok(await page.evaluate(() => getComputedStyle(document.getElementById('tpanel')).display) === 'none', 'the text panel is hidden in the Masks workspace');
  await page.click('#bWsTags'); await ready();
  r = await page.evaluate(() => ({ panel: getComputedStyle(document.getElementById('tpanel')).display, masks: getComputedStyle(document.getElementById('panel')).display, tools: getComputedStyle(document.querySelector('button.tool')).display, opts: getComputedStyle(document.getElementById('opts')).display, tool: MaskStudio.tool, ws: MaskStudio.ws, stage: document.getElementById('stage').getBoundingClientRect().height > 500 }));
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
  ok(await badges('02_same_shape.png') === 'unsaved' && /2 /.test(await txt('bSaveAll')) === false && /unsaved/.test(await txt('tagInfo')), 'typing marks the image as unsaved', await badges('02_same_shape.png'));
  await page.keyboard.press('Control+z');
  ok(await val('tagText') === 'mychar,  long hair', 'Ctrl+Z in the box takes back the last burst of typing', await val('tagText'));
  await page.keyboard.press('Control+z'); ok(await val('tagText') === '', 'a second Ctrl+Z takes back the first');
  await page.keyboard.press('Control+y'); await page.keyboard.press('Control+Shift+z');
  ok(await val('tagText') === 'mychar,  long hair, smile ,long hair,', 'Ctrl+Y and Ctrl+Shift+Z bring them back', await val('tagText'));
  await page.click('#bUndo'); ok(await val('tagText') === 'mychar,  long hair', 'the Undo button works on the text box last used');
  await page.click('#bRedo');
  ok(read('02_same_shape.txt') === null, 'nothing is written while typing');
  await save();
  ok(read('02_same_shape.txt') === 'mychar, long hair, smile', 'Save tidies the spacing and drops the repeated tag', read('02_same_shape.txt'));
  ok(await val('tagText') === 'mychar, long hair, smile' && await badges('02_same_shape.png') === 'tags', 'the box then shows what was written, and the image is no longer unsaved', [await val('tagText'), await badges('02_same_shape.png')]);
  await page.keyboard.press('Control+z'); ok(await val('tagText') === 'mychar,  long hair, smile ,long hair,', 'undo after a save returns the text as it was typed');
  await page.keyboard.press('Control+y');
  await page.click('#capText'); await page.keyboard.type('  A person smiles.\n\n'); await save();
  ok(read('02_same_shape.caption') === 'A person smiles.' && await badges('02_same_shape.png') === 'tags,caption', 'a caption is saved with the space at its ends removed', read('02_same_shape.caption'));
  ok(!fs.existsSync(D + '02_same_shape.txt.bak'), 'a file that was not there before gets no .bak');

  // ---------------- an existing file: backup, exact option, emptying
  await go('01_jagged.png'); await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type('hat');
  await save();
  ok(read('01_jagged.txt') === '1girl, solo, red_dress, hat' && read('01_jagged.txt.bak') === RAW, 'saving over an existing file tidies it and keeps the original as .bak', read('01_jagged.txt'));
  await set({ txtExact: true }); await page.keyboard.type(' ,  x,,\n'); await save();
  ok(read('01_jagged.txt') === '1girl, solo, red_dress, hat ,  x,,\n' && read('01_jagged.txt.bak') === RAW, '“exactly as typed” writes the box untouched, and the .bak stays the first original', read('01_jagged.txt'));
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
  r = await page.evaluate(() => { const g = MaskStudio.S.hlGroups; return [g.length, new Set(g.slice(0, 16).map(x => x.color)).size, document.getElementById('hlList').scrollHeight > document.getElementById('hlList').clientHeight, document.documentElement.scrollHeight <= window.innerHeight]; });
  ok(r[0] === 22 && r[1] === 16 && r[2] && r[3], 'groups are not limited in number: 22 groups, 16 different starting colours, and a long list scrolls inside its own area', r);
  await page.waitForTimeout(700); await page.reload(); await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp); await ready();
  ok(await page.evaluate(() => MaskStudio.ws === 'tags' && MaskStudio.S.hlGroups.length === 22 && MaskStudio.S.hlGroups[0].name === 'Hair'), 'the workspace and the highlight groups are remembered after a reload');
  await page.evaluate(() => MaskStudio.setSetting('hlGroups', MaskStudio.S.hlGroups.slice(0, 2)));

  // ---------------- keys while typing, copy, layout
  await go('02_same_shape.png'); await page.click('#tagText'); await page.keyboard.press('PageDown');
  await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.entry.rel === '03_bigger.jpg');
  ok(await page.evaluate(() => document.activeElement.id) === 'tagText', 'Page Down moves to the next image while the caret stays in the box');
  await page.keyboard.press('PageUp'); await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.entry.rel === '02_same_shape.png' && MaskStudio.doc.bmp); await ready();
  await page.keyboard.type('b'); ok((await val('tagText')).includes('b') && await page.evaluate(() => MaskStudio.tool) === 'pan', 'letters typed in a box are text, not tool keys');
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
  await set({ tagExt: 'png' }); ok(await page.evaluate(() => MaskStudio.extOf('tags')) === '.txt', 'an ending that would collide with pictures is refused');
  await set({ tagExt: '.txt' }); await page.waitForFunction(() => document.getElementById('tagInfo').textContent.includes('.txt ')); await ready();
  await page.selectOption('#fKind', 'nocap'); r = await page.evaluate(() => MaskStudio.state.entries.filter(e => e.row.style.display !== 'none').map(e => e.rel));
  ok(r.join() === '03_bigger.jpg,04_wide.jpg', 'the list can show only the images with no caption file', r);
  await page.selectOption('#fKind', 'all');

  // ---------------- back to masks
  await page.click('#capText'); await page.keyboard.type(' More.');
  await page.click('#bWsMasks');
  r = await page.evaluate(() => ({ tool: MaskStudio.tool, panel: getComputedStyle(document.getElementById('panel')).display, t: getComputedStyle(document.getElementById('tpanel')).display, kinds: [...document.getElementById('fKind').options].map(o => o.value).join() }));
  ok(r.tool === 'brush' && r.panel !== 'none' && r.t === 'none' && r.kinds === 'all,mask,nomask,dirty', 'switching back restores the mask tools, with the tool that was in use', r);
  ok(await badges('02_same_shape.png') === 'unsaved' && await page.evaluate(() => document.getElementById('bSaveAll').textContent) === 'Save all (1)', 'unsaved text still counts while in the Masks workspace');
  await page.keyboard.press('e'); ok(await page.evaluate(() => MaskStudio.tool) === 'eraser', 'and the mask keys work again');
  await page.keyboard.press('Control+Shift+s'); await idle();
  ok(read('02_same_shape.caption') === 'A person smiles. More.', 'Save all writes unsaved text as well', read('02_same_shape.caption'));

  // ---------------- the browser's own folder access (no server)
  r = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(); try { await root.removeEntry('tds', { recursive: true }); } catch (e) {}
    const ds = await root.getDirectoryHandle('tds', { create: true });
    const put = async (name, blob) => { const w = await (await ds.getFileHandle(name, { create: true })).createWritable(); await w.write(blob); await w.close(); };
    const c = new OffscreenCanvas(64, 64); c.getContext('2d').fillRect(0, 0, 64, 64);
    await put('p1.png', await c.convertToBlob()); await put('p2.png', await c.convertToBlob()); await put('p1.txt', new Blob(['a ,b,a']));
    window.__tds = ds; await MaskStudio.setDirectory(ds, true); return true;
  });
  await page.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.entry.rel === 'p1.png' && MaskStudio.doc.bmp);
  await page.click('#bWsTags'); await ready();
  ok(await val('tagText') === 'a ,b,a' && await badges('p1.png') === 'tags', 'with a folder opened by the browser itself, text files are read the same way', await val('tagText'));
  await page.click('#tagText'); await page.keyboard.press('Control+End'); await page.keyboard.type(',c'); await save();
  const fsRead = (n) => page.evaluate(async n => { try { return await (await (await window.__tds.getFileHandle(n)).getFile()).text(); } catch (e) { return null; } }, n);
  ok(await fsRead('p1.txt') === 'a, b, c' && await fsRead('p1.txt.bak') === 'a ,b,a', 'and saved the same way, with the .bak', [await fsRead('p1.txt'), await fsRead('p1.txt.bak')]);
  await page.keyboard.press('Control+a'); await page.keyboard.press('Delete'); await save();
  ok(await fsRead('p1.txt') === null && await fsRead('p2.txt') === null, 'an emptied file is removed, and none is made for the other image');

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
