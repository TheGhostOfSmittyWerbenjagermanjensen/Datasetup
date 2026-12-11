// SPDX-License-Identifier: MIT
// Finding duplicates: the three levels, mirrored copies, the sets in the list, the side-by-side view with its
// facts, choosing which one stays, "Not duplicates", and putting the extras away with their files.
const { chromium } = require('playwright');
const fs = require('fs');
const { execFileSync } = require('child_process');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
const D = 'data2/', has = (n) => fs.existsSync(D + n), read = (n) => has(n) ? fs.readFileSync(D + n, 'utf8') : null;
// Two unlike pictures, and copies of the first: the same bytes, smaller and as a JPEG, mirrored, slightly cropped.
execFileSync('python3', ['-I', '-c', `
import random, shutil
from PIL import Image, ImageDraw
def blobs(seed):
    random.seed(seed); im = Image.new('RGB', (900, 700), tuple(random.randint(0, 255) for _ in range(3))); d = ImageDraw.Draw(im)
    for _ in range(40):
        x, y, r = random.randint(0, 900), random.randint(0, 700), random.randint(20, 200)
        d.ellipse((x - r, y - r, x + r, y + r), fill=tuple(random.randint(0, 255) for _ in range(3)))
    return im
a = blobs(1); a.save('${D}ka_one.png'); shutil.copy('${D}ka_one.png', '${D}kb_copy.png')
a.resize((450, 350), Image.LANCZOS).save('${D}kc_small.jpg', quality=80)
a.transpose(Image.FLIP_LEFT_RIGHT).save('${D}kd_mirror.png')
a.crop((27, 21, 873, 679)).save('${D}ke_cropped.png')
blobs(2).save('${D}kf_other.png')
Image.new('L', (450, 350), 255).save('${D}kc_small-masklabel.png')
`]);
fs.writeFileSync(D + 'kc_small.txt', 'small, copy'); fs.writeFileSync(D + 'kc_small.caption', 'A small copy.'); fs.writeFileSync(D + 'kb_copy.txt', 'copy');
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 950 } })).newPage();
  page.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  const ready = () => page.waitForFunction(() => !Datasetup.dup.busy && Datasetup.state.entries.every(e => Datasetup.dup.info.has(e.rel)) && /set|No duplicates/.test(document.getElementById('dupState').textContent));
  const sets = () => page.evaluate(() => Datasetup.dup.sets.map(s => s.kind + ':' + s.members.map(e => e.rel).join('+') + ' keep ' + s.best.rel).join(' | '));
  const listed = () => page.evaluate(() => [...document.querySelectorAll('#list > *')].filter(x => x.style.display !== 'none').map(x => x.classList.contains('dgrp') ? '[' + x.textContent.trim() + ']' : x._entry.rel + (x.querySelector('.keep') ? '*' : '')).join(' '));
  const set = (k, v) => page.evaluate(([k, v]) => Datasetup.setSetting(k, v), [k, v]).then(() => page.waitForTimeout(250));
  const dlg = async (press = true) => { await page.waitForFunction(() => !document.getElementById('dlg').hidden); const t = await page.evaluate(() => document.getElementById('dlgText').textContent); if (press) { await page.click('#dlgBtns .primary'); await page.waitForFunction(() => document.getElementById('dlg').hidden); } return t; };
  const idle = () => page.waitForFunction(() => document.getElementById('busy').style.display === 'none');
  let r;

  // ---------------- looking, and the sets at each level
  ok(await page.evaluate(() => !document.getElementById('fcDupes').hidden && document.getElementById('dupBars').hidden), 'the filter of Tags & captions offers “Duplicates”, and its bars are hidden until it is chosen');
  const before = await page.evaluate(() => Datasetup.state.entries.map(e => e.rel).join());
  await page.evaluate(() => { if (!Datasetup.filt.has('dupes')) document.querySelector('#fChips [data-f="dupes"]').click(); }); await ready();
  ok(await sets() === 'picture:ka_one.png+kb_copy.png+kc_small.jpg keep kb_copy.png', 'at “Same picture” the copy and the smaller JPEG are one set with the original; the mirrored, cropped and unlike pictures are not', await sets());
  ok(await listed() === '[Set 1 · 3 images same picture] ka_one.png kb_copy.png* kc_small.jpg', 'the list shows only that set, under a heading, and marks the one to keep', await listed());
  ok(/1 set · 3 images of 10/.test(await page.evaluate(() => document.getElementById('dupState').textContent)), 'and says how many sets and images there are', await page.evaluate(() => document.getElementById('dupState').textContent));
  await page.click('#bDupFile'); await page.waitForTimeout(250);
  ok(await sets() === 'file:ka_one.png+kb_copy.png keep kb_copy.png', '“Same file” keeps only the byte-for-byte copy; of two equal pictures the one with tags is proposed', await sets());
  await page.click('#bDupSimilar'); await page.waitForTimeout(250);
  ok(await sets() === 'similar:ka_one.png+kb_copy.png+kc_small.jpg+ke_cropped.png keep kb_copy.png', '“Similar” adds the slightly cropped one', await sets());
  await page.click('#bDupPicture'); await page.click('.dupFlip input'); await page.waitForTimeout(250);
  ok(await sets() === 'picture:ka_one.png+kb_copy.png+kc_small.jpg+kd_mirror.png keep kb_copy.png', 'with “Mirrored copies too” the mirrored one joins the set', await sets());
  await page.click('.dupFlip input'); await page.waitForTimeout(250);
  await page.fill('#fText', 'small'); await page.waitForTimeout(200);
  ok(await listed() === '[Set 1 · 3 images same picture] kc_small.jpg', 'the name filter still narrows what is listed', await listed()); await page.fill('#fText', ''); await page.waitForTimeout(200);

  // ---------------- a set side by side
  await page.click('#list .dgrp'); await page.waitForFunction(() => !document.getElementById('selGrid').hidden && document.querySelectorAll('#selGrid .tile').length === 3);
  r = await page.evaluate(() => ({ picked: [...Datasetup.picked].sort().join(), facts: [...document.querySelectorAll('#selGrid .tile .facts')].map(f => f.textContent), keep: [...document.querySelectorAll('#selGrid .keepBtn')].map(b => b.textContent), bar: [...document.querySelectorAll('#dupBar button')].map(b => b.textContent), head: document.querySelector('#list .dgrp').classList.contains('cur') }));
  ok(r.picked === 'ka_one.png,kb_copy.png,kc_small.jpg' && r.head, 'a click on the heading selects the set’s images and shows them side by side', r.picked);
  ok(/^900 × 700 · \d+ KB · no tags, caption or mask$/.test(r.facts[0]) && /^900 × 700 · \d+ KB · tags$/.test(r.facts[1]) && /^450 × 350 · \d+ KB · tags, caption, mask$/.test(r.facts[2]), 'each shows its size, its file size and what belongs to it', r.facts);
  ok(r.keep.join() === 'Keep this one,Keep,Keep this one' && r.bar.join() === 'Not duplicates,Put the other 2 away', 'the proposed one is marked, the others can be chosen instead, and the bar offers what can be done', [r.keep, r.bar]);
  await page.locator('#selGrid .keepBtn').nth(0).click(); await page.waitForTimeout(300);
  ok(await sets() === 'picture:ka_one.png+kb_copy.png+kc_small.jpg keep ka_one.png' && /ka_one\.png\* kb_copy\.png kc_small/.test(await listed()) && await page.evaluate(() => document.querySelectorAll('#selGrid .keepBtn')[0].textContent) === 'Keep', '“Keep this one” makes another image the one that stays', await sets());
  r = await page.evaluate(() => { const out = []; document.querySelectorAll('#dupBars button, #dupBars input, #dupBar button, #selGrid .keepBtn, #list .dgrp').forEach(el => { if (!(el.title || (el.closest('.c') || {}).title)) out.push(el.id || el.className); }); return out; });
  ok(r.length === 0, 'every control of it has a description', r);

  // ---------------- putting the others away
  await page.click('#bDupAway'); r = await dlg(false);
  ok(/Put these 2 images away\?/.test(r) && /kb_copy\.png/.test(r) && /kc_small\.jpg/.test(r) && /“duplicates”/.test(r) && /Nothing is deleted/.test(r), 'it names what will be moved and where, and says that nothing is deleted', r.slice(0, 60));
  await page.click('#dlgBtns .primary'); await idle(); await page.waitForFunction(() => Datasetup.state.entries.length === 8); await ready();
  r = fs.readdirSync(D + 'duplicates').sort().join();
  ok(r === 'kb_copy.png,kb_copy.txt,kc_small-masklabel.png,kc_small.caption,kc_small.jpg,kc_small.txt' && has('ka_one.png') && !has('kb_copy.png') && !has('kc_small.txt') && read('duplicates/kc_small.txt') === 'small, copy', 'the others are moved into “duplicates” with their mask, tags and caption; the one to keep stays', r);
  ok(/No duplicates among the 8 images/.test(await page.evaluate(() => document.getElementById('dupState').textContent)) && await listed() === '' && await page.evaluate(() => Datasetup.doc.entry.rel) === 'ka_one.png', 'the folder is listed again without them, the kept image is shown, and no set is left');
  ok(await page.evaluate(() => Datasetup.state.entries.every(e => !e.rel.startsWith('duplicates'))), 'the folder of duplicates is not listed as part of the dataset');

  // ---------------- not duplicates; every set at once; a failure half way
  await page.click('#bDupSimilar'); await page.waitForTimeout(250);
  ok(await sets() === 'similar:ka_one.png+ke_cropped.png keep ka_one.png', 'the cropped one is still found as similar', await sets());
  await page.click('#list .dgrp'); await page.waitForFunction(() => document.querySelectorAll('#selGrid .tile').length === 2); await page.click('#bDupNot'); await page.waitForTimeout(300);
  ok(await sets() === '' && await page.evaluate(() => Datasetup.S.dupOk.length) === 1, '“Not duplicates” takes the set out of the results and remembers it', await sets());
  await page.waitForTimeout(700); await page.reload(); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await page.evaluate(() => { if (!Datasetup.filt.has('dupes')) document.querySelector('#fChips [data-f="dupes"]').click(); }); await ready();
  ok(await sets() === '' && await page.evaluate(() => Datasetup.S.dupLevel) === 'similar', 'after a reload it is still left out, and the level is remembered', await sets());
  await page.click('#bSettings'); await page.evaluate(() => Datasetup.secReveal('bDupOkReset')); await page.click('#bDupOkReset'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await sets() === 'similar:ka_one.png+ke_cropped.png keep ka_one.png', 'Settings brings such sets back', await sets());
  fs.copyFileSync(D + 'kf_other.png', D + 'kg_other2.png'); fs.copyFileSync(D + 'kf_other.png', D + 'kh_other3.png'); fs.writeFileSync(D + 'kf_other.txt', 'keep me');
  await page.evaluate(() => Datasetup.openServerFolder('', true)); await page.waitForFunction(() => Datasetup.state.entries.length === 10); await page.evaluate(() => { if (!Datasetup.filt.has('dupes')) document.querySelector('#fChips [data-f="dupes"]').click(); }); await ready();
  ok(await sets() === 'similar:ka_one.png+ke_cropped.png keep ka_one.png | file:kf_other.png+kg_other2.png+kh_other3.png keep kf_other.png', 'images added to the folder are looked at when it is opened again, and form a second set', await sets());
  await page.click('#list .dgrp'); await page.waitForFunction(() => document.querySelectorAll('#selGrid .tile').length === 2);
  ok(await page.evaluate(() => document.getElementById('bDupAwayAll').textContent) === 'Put all extras away (3)', 'with several sets, one button offers to put every extra away');
  const listing = () => fs.readdirSync(D).sort().join() + ' | ' + fs.readdirSync(D + 'duplicates').sort().join();
  fs.mkdirSync(D + 'duplicates/kh_other3.png'); const was0 = listing();          // a folder where the last move must land: that move will fail
  await page.click('#bDupAwayAll'); await dlg(); r = await dlg(false);
  ok(/could not be put away/.test(r) && /taken back/.test(r), 'if a move fails half way, the moves already made are taken back and you are told', r.slice(0, 80));
  await page.locator('#dlgBtns button').first().click(); await idle();
  ok(listing() === was0 && has('ke_cropped.png') && has('kg_other2.png'), 'the folder is exactly as it was');
  fs.rmdirSync(D + 'duplicates/kh_other3.png'); await page.evaluate(() => { if (!Datasetup.filt.has('dupes')) document.querySelector('#fChips [data-f="dupes"]').click(); }); await ready();
  await page.click('#list .dgrp'); await page.waitForFunction(() => document.querySelectorAll('#selGrid .tile').length === 2);
  await page.click('#bDupAwayAll'); await dlg(); await idle(); await page.waitForFunction(() => Datasetup.state.entries.length === 7); await ready();
  ok(has('duplicates/ke_cropped.png') && has('duplicates/kg_other2.png') && has('duplicates/kh_other3.png') && has('kf_other.png') && read('kf_other.txt') === 'keep me' && listing() !== was0, 'it moves the extras of every set and leaves each set’s keeper with its tags');
  await page.evaluate(() => Datasetup.setFilters([])); await page.waitForTimeout(250);
  r = await page.evaluate(() => ({ heads: document.querySelectorAll('#list .dgrp').length, bars: document.getElementById('dupBars').hidden, order: [...document.querySelectorAll('#list .row')].map(x => x._entry.rel).join() === Datasetup.state.entries.map(e => e.rel).join(), all: [...document.querySelectorAll('#list .row')].every(x => x.style.display !== 'none') }));
  ok(r.heads === 0 && r.bars && r.order && r.all, 'choosing another filter puts the list back in its own order, without headings', r);
  await page.click('#bWsMasks'); ok(await page.evaluate(() => document.getElementById('fcDupes').hidden), 'the Masks workspace, where only one image is chosen at a time, does not offer it');

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
