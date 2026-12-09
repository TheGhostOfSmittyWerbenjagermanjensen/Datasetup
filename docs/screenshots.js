// SPDX-License-Identifier: MIT
// Takes the README's screenshots into docs/images. Needs Playwright and a running server:
//   python docs/sample_images.py sample_set
//   DATASETUP_DATA=/tmp/ms-shots python datasetup_server.py --folder sample_set --test-sam --keep-running
//   node docs/screenshots.js
const { chromium } = require('playwright');
const path = require('path');
const OUT = path.join(__dirname, 'images');
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1760, height: 1000 }, deviceScaleFactor: 2 })).newPage();
  await page.goto('http://127.0.0.1:8765/'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp);
  await page.waitForTimeout(800);                                         // thumbnails
  const scr = (x, y) => page.evaluate(([x, y]) => { const r = document.getElementById('view').getBoundingClientRect(), v = Datasetup.view; return [r.left + v.ox + x * v.scale, r.top + v.oy + y * v.scale]; }, [x, y]);
  const drag = async (a, b) => { let [x, y] = await scr(...a); await page.mouse.move(x, y); await page.mouse.down(); [x, y] = await scr(...b); await page.mouse.move(x, y, { steps: 10 }); await page.mouse.up(); await page.waitForTimeout(150); };
  const clipOf = async (sel, pad = 10) => { const r = await page.locator(sel).boundingBox(); return { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.width + pad * 2, height: r.height + pad * 2 }; };
  const shot = (name, clip) => page.screenshot({ path: path.join(OUT, name), clip });

  // the Tags & captions workspace, which the page opens in: tags coloured by group, and a caption
  await page.evaluate(() => Datasetup.setSetting('hlGroups', [
    { name: 'Hair', color: '#5b8def', words: 'blue hair, black hair, brown hair, short hair', on: true },
    { name: 'Clothes', color: '#d9a441', words: 'yellow coat, blue coat', on: true },
    { name: 'Place', color: '#4caf7a', words: 'meadow, hills, tree, outdoors', on: true }]));
  await page.waitForTimeout(500); await shot('tags.png');

  // the Masks workspace: a mask, a selection box, the brush
  await page.goto('http://127.0.0.1:8765/?ws=masks'); await page.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await page.waitForTimeout(800);
  // the first picture's mask covers the head only; paint part of the coat, so that a half-made mask is in view
  await page.keyboard.press('v'); await drag([380, 180], [760, 820]);
  await page.keyboard.press('b'); await page.evaluate(() => { Datasetup.setSetting('size', 70); Datasetup.setSetting('soft', 20); });
  await drag([480, 450], [650, 445]); await drag([655, 500], [470, 505]); await drag([465, 560], [640, 565]); await drag([645, 620], [540, 640]);
  { const [x, y] = await scr(545, 642); await page.mouse.move(x, y); }
  await page.waitForTimeout(200); await shot('editor.png');

  // the top bar and the options bar of the SAM click tool
  await page.keyboard.press('s'); await page.waitForTimeout(500); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  { const r = await page.locator('#opts').boundingBox(); await shot('toolbar.png', { x: 0, y: 0, width: 1760, height: r.y + r.height + 2 }); }

  // the SAM set-up panel
  await page.click('#bSettings'); await page.click('#bSamSetup'); await page.waitForTimeout(500);
  await shot('sam-setup.png', await clipOf('#popSam'));
  await page.keyboard.press('Escape');

  // the action wheel, with Grow highlighted
  await page.keyboard.press('b');
  { const [x, y] = await scr(600, 470); await page.mouse.move(x, y); await page.keyboard.down('q'); await page.waitForTimeout(300); await page.mouse.move(x, y - 110, { steps: 4 }); await page.waitForTimeout(150);
    await shot('wheel.png', { x: x - 330, y: y - 250, width: 660, height: 500 }); await page.keyboard.press('Escape'); await page.keyboard.up('q'); }

  // the wheel's editor
  await page.click('#bKeys'); await page.click('#bWheelEdit'); await page.waitForTimeout(300);
  await shot('wheel-editor.png', await clipOf('#popWheel'));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
