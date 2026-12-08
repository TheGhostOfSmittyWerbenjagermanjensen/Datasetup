// SPDX-License-Identifier: MIT
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://127.0.0.1:8765/?ws=masks'); await p.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp);
  for (const [w, h] of [[1920, 1080], [1500, 900], [1366, 768], [1280, 720]]) { await p.setViewportSize({ width: w, height: h }); for (const t of ['brush', 'sam', 'select']) { await p.evaluate(t => MaskStudio.setTool(t), t); const m = await p.evaluate(() => { const q = document.getElementById('panel'); return [q.scrollHeight - q.clientHeight, document.getElementById('opts').offsetHeight]; }); console.log(w + 'x' + h, t, 'panel overflow', m[0], 'options bar height', m[1]); } }
  await p.setViewportSize({ width: 1366, height: 768 }); await p.evaluate(() => MaskStudio.setTool('select')); await p.screenshot({ path: 'shot_small.png' });
  await b.close(); })();
