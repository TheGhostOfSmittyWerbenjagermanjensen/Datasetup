// SPDX-License-Identifier: MIT
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const alive = () => { try { execSync('curl -s -m 2 http://127.0.0.1:8765/health', { stdio: 'pipe' }); return true; } catch (e) { return false; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  const mode = process.argv[2];
  const a = await ctx.newPage(); await a.goto('http://127.0.0.1:8765/?ws=masks'); await a.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp);
  if (mode === 'off') { await a.evaluate(() => MaskStudio.setSetting('stopServer', false)); await sleep(800); await a.close(); await sleep(9000); console.log(alive() ? 'PASS' : 'FAIL', 'with "Stop the server" turned off, closing the tab leaves the server running'); }
  else {
    const b = await ctx.newPage(); await b.goto('http://127.0.0.1:8765/?ws=masks'); await b.waitForFunction(() => MaskStudio.doc && MaskStudio.doc.bmp);
    await a.close(); await sleep(9000);
    console.log(alive() ? 'PASS' : 'FAIL', 'with two tabs open, closing one leaves the server running');
    await b.close(); await sleep(9000);
    console.log(!alive() ? 'PASS' : 'FAIL', 'closing the last tab (no Exit button) stops the server within 9 s');
  }
  await browser.close();
})();
