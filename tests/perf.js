// SPDX-License-Identifier: MIT
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  page.on('pageerror', e => console.log('[page error]', e.message));
  await page.goto('http://127.0.0.1:8765/?ws=masks');
  const r = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    try { await root.removeEntry('big', { recursive: true }); } catch (e) {}
    const ds = await root.getDirectoryHandle('big', { create: true });
    const W = 4000, H = 3000, c = new OffscreenCanvas(W, H), g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, W, H); grad.addColorStop(0, '#345'); grad.addColorStop(1, '#cba'); g.fillStyle = grad; g.fillRect(0, 0, W, H);
    g.fillStyle = '#e33'; g.beginPath(); g.ellipse(2000, 1500, 900, 700, 0, 0, 7); g.fill();
    const w = await (await ds.getFileHandle('big.jpg', { create: true })).createWritable(); await w.write(await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 })); await w.close();
    const t = {}; let t0 = performance.now();
    await MaskStudio.setDirectory(ds); t.open = performance.now() - t0;
    const d = MaskStudio.doc;
    // an organic blob mask: ellipse
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = (x - 2000) / 900, dy = (y - 1500) / 700; if (dx * dx + dy * dy < 1) d.mask[y * W + x] = 255; }
    t0 = performance.now(); MaskStudio.growShrink(d, 20, 6, false); t.grow20soft = performance.now() - t0;
    t0 = performance.now(); MaskStudio.growShrink(d, 100, 0, true); t.shrink100 = performance.now() - t0;
    t0 = performance.now(); MaskStudio.gaussBlur(d.mask, W, H, 20); t.blur20 = performance.now() - t0;
    MaskStudio.setSetting('fillSrc', 'image'); MaskStudio.setSetting('fillThr', 40); MaskStudio.setSetting('fillContig', true);
    t0 = performance.now(); const sel = MaskStudio.floodSelect(d, 2000, 1500); t.fillImage = performance.now() - t0;
    let n = 0; for (let i = 0; i < sel.length; i++) if (sel[i]) n++;
    t.fillPixels = n;
    t0 = performance.now(); await MaskStudio.encodeGrayPng(d.mask, W, H); t.encodePng = performance.now() - t0;
    t.undo = d.undo.length; t.histKB = Math.round(d.bytes / 1024);
    return t;
  });
  // brush on the big image through real mouse events: a 300 px soft brush dragged across
  await page.evaluate(() => { MaskStudio.setSetting('size', 300); MaskStudio.setSetting('soft', 50); MaskStudio.setSetting('grey', 255); MaskStudio.setSetting('strength', 100); MaskStudio.setTool('brush'); });
  const box = await page.evaluate(() => { const r = document.getElementById('view').getBoundingClientRect(), v = MaskStudio.view, d = MaskStudio.doc; return [r.left + v.ox, r.top + v.oy, d.w * v.scale, d.h * v.scale]; });
  const t0 = Date.now();
  await page.mouse.move(box[0] + 40, box[1] + 40); await page.mouse.down();
  await page.mouse.move(box[0] + box[2] - 40, box[1] + box[3] - 40, { steps: 60 }); await page.mouse.up();
  r.strokeAcross16MP_ms = Date.now() - t0;
  r.afterStroke = await page.evaluate(() => ({ undo: MaskStudio.doc.undo.length, histKB: Math.round(MaskStudio.doc.bytes / 1024) }));
  for (const k in r) if (typeof r[k] === 'number') r[k] = Math.round(r[k]);
  console.log(JSON.stringify(r, null, 1));
  await browser.close();
})();
