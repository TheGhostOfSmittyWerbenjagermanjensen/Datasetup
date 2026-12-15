// SPDX-License-Identifier: MIT
// Nothing runs out of its place and nothing is cut off: no part of the page leaves its column or the window, even
// with every text box dragged taller, and every number box and drop-down shows its longest value whole beside its
// arrows; and no control touches its neighbour. Looked at in every face of the panels, every tool, every pop-up and
// every section of Settings.
const { chromium } = require('playwright');
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); };
(async () => {
  const browser = await chromium.launch();
  for (const [W, H] of [[1920, 1080], [1366, 768]]) {
    const p = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
    // DATASETUP_TEST_FONT=<a font's name> draws everything in that font: text is wider on some computers than others
    if (process.env.DATASETUP_TEST_FONT) await p.addInitScript((f) => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = `*{font-family:"${f}"!important}`; document.head.append(s); }), process.env.DATASETUP_TEST_FONT);
    p.on('pageerror', e => { fails++; console.log('  [page error]', e.message); });
    await p.goto('http://127.0.0.1:8765/?ws=tags'); await p.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await p.waitForTimeout(400);
    let found = [], say, pops;
    const spill = (grow) => p.evaluate((grow) => {
      const out = [], vh = innerHeight, vw = innerWidth;
      if (grow) document.querySelectorAll('textarea').forEach(t => { if (t.offsetParent && getComputedStyle(t).resize !== 'none') t.style.height = (t.offsetHeight + 500) + 'px'; });
      document.querySelectorAll('details').forEach(d => { if (d.offsetParent) d.open = true; });
      const clipper = (el) => { for (let a = el.parentElement; a; a = a.parentElement) { const s = getComputedStyle(a); if (/auto|scroll|hidden/.test(s.overflowY)) return a; } return null; };
      for (const box of ['tpanel', 'panel', 'files', 'top', 'opts']) { const el = document.getElementById(box) || document.querySelector(box); if (!el || !el.offsetParent) continue; const r = el.getBoundingClientRect();
        if (r.bottom > vh + 1 || r.right > vw + 1) out.push(box + ' leaves the window');
        for (const k of el.querySelectorAll('*')) { if (!k.offsetParent || k.closest('.pop')) continue; const q = k.getBoundingClientRect(); if (!q.width || !q.height) continue; const c = clipper(k);
          const lim = c && el.contains(c) ? null : r; if (lim && (q.bottom > lim.bottom + 1 || q.right > lim.right + 1)) { out.push(`${box}: ${k.id || k.tagName + '.' + k.className} runs ${Math.round(Math.max(q.bottom - lim.bottom, q.right - lim.right))}px out`); break; } } }
      const foot = document.querySelector('footer').getBoundingClientRect(); if (foot.bottom > vh + 1) out.push('the status bar leaves the window');
      document.querySelectorAll('.pop').forEach(pp => { if (pp.hidden) return; const r = pp.getBoundingClientRect(); if (r.bottom > vh + 1 || r.right > vw + 1 || r.top < 0) out.push('pop ' + pp.id + ' leaves the window');
        for (const k of pp.querySelectorAll('*')) { if (!k.offsetParent) continue; const q = k.getBoundingClientRect(); const c = clipper(k); if (!(c && (pp.contains(c))) && (q.bottom > r.bottom + 1)) { out.push('pop ' + pp.id + ': ' + (k.id || k.tagName) + ' runs out'); break; } } });
      if (document.documentElement.scrollHeight > vh + 1) out.push('the page scrolls: ' + document.documentElement.scrollHeight);
      return out; }, grow);
    say = async (what) => { for (const g of [false, true]) { const r = await spill(g); const rr = r.filter(x => !/fgripW/.test(x)); if (rr.length) found.push(`${what}${g ? ' (text boxes made taller)' : ''}: ${rr.join(' | ')}`); } };
    for (const m of ['bPmImage', 'bPmBulk', 'bPmAuto', 'bPmCap']) { await p.click('#' + m); await p.waitForTimeout(300); await say(m); await p.reload(); await p.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await p.waitForTimeout(300); }
    await p.click('#bLowTags'); await p.waitForTimeout(300); await say('dataset tags'); await p.click('#bLowHl');
    await p.keyboard.down('Control'); await p.click('#list .row:nth-child(2)').catch(() => {}); await p.keyboard.up('Control'); await p.waitForTimeout(300); await say('selected');
    await p.click('#wsMasks, #bWsMasks').catch(() => {}); await p.waitForTimeout(300); await say('masks');
    pops = await p.evaluate(() => [...document.querySelectorAll('.pop')].map(x => x.id));
    for (const id of pops) { await p.evaluate((id) => { document.querySelectorAll('.pop').forEach(x => { x.hidden = x.id !== id; }); }, id); await p.waitForTimeout(100);
      if (id === 'popSettings') { const n = await p.evaluate(() => document.querySelectorAll('#setNav button').length); for (let i = 0; i < n; i++) { await p.evaluate((i) => document.querySelectorAll('#setNav button')[i].click(), i); await p.waitForTimeout(80); await say('Settings section ' + i); } }
      else await say(id); }
    ok(found.length === 0, `at ${W}×${H}, no part of the page runs out of its column or the window, whatever is opened and however tall the text boxes are dragged`, found);
    await p.goto('http://127.0.0.1:8765/?ws=tags'); await p.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await p.waitForTimeout(400); found = [];
    const clip = () => p.evaluate(() => { const out = [], g = document.createElement('canvas').getContext('2d');
      document.querySelectorAll('details').forEach(d => { if (d.offsetParent) d.open = true; });
      for (const el of document.querySelectorAll('input[type=number], select')) { if (!el.offsetParent || !el.offsetWidth) continue; const s = getComputedStyle(el); g.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        const texts = el.tagName === 'SELECT' ? [...el.options].map(o => o.textContent) : [el.value, el.max, el.min].filter(Boolean);
        const w = Math.max(0, ...texts.map(t => g.measureText(t).width)), room = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - (el.tagName === 'SELECT' ? (parseFloat(s.paddingRight) > 16 ? 0 : 18) : 22) + (el.tagName === 'SELECT' ? 0 : el.offsetWidth - 2 - el.clientWidth);
        if (w > room + 0.5) out.push(`${el.id || el.dataset.k || el.getAttribute('aria-label')} needs ${Math.ceil(w - room)}px more (${texts.sort((a, b) => b.length - a.length)[0]})`); }
      return out; });
    const seen = new Set(); say = async (what) => { const r = (await clip()).filter(x => !seen.has(x)); r.forEach(x => seen.add(x)); if (r.length) found.push(what + ': ' + r.join(' | ')); };
    for (const m of ['bPmImage', 'bPmBulk', 'bPmAuto', 'bPmCap']) { await p.click('#' + m); await p.waitForTimeout(300); await say(m); }
    await p.click('#bPmImage'); await p.click('#bLowTags'); await p.waitForTimeout(300); await say('dataset tags');
    await p.goto('http://127.0.0.1:8765/?ws=masks'); await p.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await p.waitForTimeout(400); await say('masks');
    for (const t of await p.evaluate(() => [...document.querySelectorAll('button.tool')].map(x => x.dataset.tool))) { await p.evaluate((t) => Datasetup.setTool(t), t); await p.waitForTimeout(120); await say('tool ' + t); }
    pops = await p.evaluate(() => [...document.querySelectorAll('.pop')].map(x => x.id));
    for (const id of pops) { await p.evaluate((id) => { document.querySelectorAll('.pop').forEach(x => { x.hidden = x.id !== id; }); document.querySelectorAll('#' + id + ' [hidden]').forEach(x => { if (!x.classList.contains('pop')) x.dataset.washidden = 1; }); }, id); await p.waitForTimeout(100);
      if (id === 'popSettings') { const n = await p.evaluate(() => document.querySelectorAll('#setNav button').length); for (let i = 0; i < n; i++) { await p.evaluate((i) => document.querySelectorAll('#setNav button')[i].click(), i); await p.waitForTimeout(80); await say('Settings section ' + i); } }
      else { await say(id); if (id === 'popCap') for (const m of ['bCnServer', 'bCnLlama', 'bCnHf']) { await p.evaluate((m) => document.getElementById(m).click(), m); await p.waitForTimeout(80); await say(id + ' ' + m); } } }
    ok(found.length === 0, `at ${W}×${H}, every number box and drop-down shows its longest value whole beside its arrows`, found);
    found = [];
    const go = async (ws) => { await p.goto('http://127.0.0.1:8765/?ws=' + ws); await p.waitForFunction(() => Datasetup.doc && Datasetup.doc.bmp); await p.waitForTimeout(400); };
    const tight = (root) => p.evaluate((root) => { const MIN = innerHeight < 860 ? 3 : 4, out = [];      // a low window sets the mask panel's rows closer, to fit without scrolling
      const scope = document.querySelector(root); if (!scope || !scope.offsetParent && getComputedStyle(scope).position !== 'fixed') return out;
      // wholly in view: not cut by the edge of something that scrolls
      const whole = (e, r) => { for (let a = e.parentElement; a && a !== scope.parentElement; a = a.parentElement) { const s = getComputedStyle(a); if (/auto|scroll|hidden/.test(s.overflowY)) { const q = a.getBoundingClientRect(); if (r.bottom > q.bottom + 1 || r.top < q.top - 1) return false; } } return true; };
      const els = [...scope.querySelectorAll('button, input:not([type=checkbox]):not([type=radio]):not([type=range]), select, textarea, details.bar, .seg, .tbox, .bighole')].filter(e => { if (!e.offsetParent || e.closest('summary')) return false; if (e.closest('.seg, #wsSwitch, #saveSplit') && !e.classList.contains('seg')) return false; if (e.classList.contains('xbtn') || e.classList.contains('rst')) return false; if (e.closest('.tbox') && !e.classList.contains('tbox')) return false; if (e.closest('.chips, .keyrow, #wheelGrid, .hl, #convTable, #tagLines, #list, #ovBody, #setNav')) return false; const r = e.getBoundingClientRect(); if (r.width <= 4 || r.height <= 4) return false; return whole(e, r); });
      const texts = [...scope.querySelectorAll('.note, .lbl, .ph, .thead, label, .brow > span, h3')].filter(e => e.offsetParent && !e.closest('summary') && !e.closest('.chips, .keyrow, #wheelGrid, .hl, #convTable, #tagLines, #list, #ovBody, #setNav') && e.textContent.trim() && e.getBoundingClientRect().height > 4 && whole(e, e.getBoundingClientRect()));
      for (const t of texts) { const rt = t.getBoundingClientRect(); for (const [c, rc] of els.map(e => [e, e.getBoundingClientRect()])) { if (t.contains(c) || c.contains(t)) continue; const ox = Math.min(rt.right, rc.right) - Math.max(rt.left, rc.left); for (const [g, w] of [[rc.top - rt.bottom, 'above'], [rt.top - rc.bottom, 'below']]) if (ox > 20 && g > -8 && g < 1) out.push(`text “${t.textContent.trim().slice(0, 24)}” ${w} ${c.id || c.dataset.k || c.tagName}: ${g.toFixed(1)}px`); } }
      const name = (e) => e.id || e.dataset.k || (e.className && String(e.className).split(' ')[0]) || (e.textContent || '').trim().slice(0, 18) || e.tagName;
      const R = els.map(e => [e, e.getBoundingClientRect()]);
      for (let i = 0; i < R.length; i++) for (let j = 0; j < R.length; j++) { if (i === j) continue; const [a, ra] = R[i], [c, rc] = R[j]; if (a.contains(c) || c.contains(a)) continue;
        const ox = Math.min(ra.right, rc.right) - Math.max(ra.left, rc.left), oy = Math.min(ra.bottom, rc.bottom) - Math.max(ra.top, rc.top);
        const gv = rc.top - ra.bottom, gh = rc.left - ra.right;
        if (ox > Math.min(ra.width, rc.width) * 0.3 && gv > -3 && gv < MIN) out.push(`${name(a)} above ${name(c)}: ${gv.toFixed(1)}px`);
        if (oy > Math.min(ra.height, rc.height) * 0.3 && gh > -3 && gh < MIN) out.push(`${name(a)} beside ${name(c)}: ${gh.toFixed(1)}px`); }
      return out; }, root);
    // text held in a narrow column, wrapping line after line, while the row it sits in has room to spare; and a text
    // box narrower than the place it is in with nothing beside it
    const narrow = (root) => p.evaluate((root) => { const out = [], scope = document.querySelector(root); if (!scope) return out;
      const skip = '.chips, .keyrow, #wheelGrid, .hl, #convTable, #tagLines, #list, #ovBody, #setNav, summary, button, select, option';
      const inner = (e) => { const s = getComputedStyle(e); return e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); };
      for (const el of scope.querySelectorAll('*')) { if (!el.offsetParent || el.closest(skip)) continue; const par = el.parentElement, ps = getComputedStyle(par), r = el.getBoundingClientRect();
        if (el.tagName === 'TEXTAREA') { const beside = [...par.children].some(c => c !== el && c.offsetParent && getComputedStyle(c).position !== 'absolute' && Math.min(c.getBoundingClientRect().bottom, r.bottom) - Math.max(c.getBoundingClientRect().top, r.top) > 4);
          if (!beside && r.width < inner(par) * 0.7) out.push(`text box ${el.id || el.dataset.k} is ${Math.round(r.width)}px wide in ${Math.round(inner(par))}px`); continue; }
        if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
        const tops = new Set(); for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const rg = document.createRange(); rg.selectNodeContents(n); for (const q of rg.getClientRects()) if (q.width > 1) tops.add(Math.round(q.top)); } const lines = tops.size; if (lines < 2) continue;
        if (!/flex/.test(ps.display) || /column/.test(ps.flexDirection)) continue;
        const row = [...par.children].filter(c => c.offsetParent && getComputedStyle(c).position !== 'absolute').map(c => c.getBoundingClientRect()).filter(q => Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 2);
        const free = inner(par) - row.reduce((a, q) => a + q.width, 0) - (parseFloat(ps.columnGap) || 0) * (row.length - 1);
        if (free > 24) out.push(`“${el.textContent.trim().slice(0, 28)}” (${el.id || el.className || el.tagName}) wraps onto ${lines} lines with ${Math.round(free)}px unused beside it`); }
      return out; }, root);
    // where the browser draws scroll bars over the content (as it does in these checks, in Firefox on Windows 11 and
    // on macOS), nothing lies in the strip a bar widens into: no control, no text, and no text box's own text
    const under = (root) => p.evaluate((root) => { const out = [], scope = document.querySelector(root), BAND = 14; if (!scope) return out;
      const scrolls = (e) => /auto|scroll/.test(getComputedStyle(e).overflowY);
      for (const E of [scope, ...scope.querySelectorAll('*')]) { if (!E.offsetWidth || !scrolls(E)) continue; const s = getComputedStyle(E);
        if (E.offsetWidth - E.clientWidth - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth) > 1) continue;      // this bar has room of its own
        const name = E.id || E.dataset.k || E.getAttribute('aria-label') || E.tagName + '.' + String(E.className).split(' ')[0];
        if (E.tagName === 'TEXTAREA') { if (parseFloat(s.paddingRight) < BAND) out.push(`${name}: its text can run under its scroll bar (only ${s.paddingRight} kept clear)`); continue; }
        if (E.scrollHeight <= E.clientHeight + 1) continue;
        const r = E.getBoundingClientRect(), right = r.left + E.clientLeft + E.clientWidth, x0 = right - BAND; let n = 0;
        for (const k of E.querySelectorAll('*')) { if (n >= 3) break; if (!k.offsetParent) continue; let a = k.parentElement; while (a && a !== E && !scrolls(a)) a = a.parentElement; if (a !== E) continue;
          const box = k.matches('button, input, select, textarea, .chip, .swatch, img, canvas, progress'); let rects = [];
          if (box) rects = [k.getBoundingClientRect()]; else for (const t of k.childNodes) if (t.nodeType === 3 && t.textContent.trim()) { const g = document.createRange(); g.selectNodeContents(t); rects.push(...g.getClientRects()); }
          let cut = Infinity; for (let c = box ? k.parentElement : k; c && c !== E; c = c.parentElement) if (getComputedStyle(c).overflowX !== 'visible') cut = Math.min(cut, c.getBoundingClientRect().right);      // what an ellipsis or a clipped box hides is not there
          rects = rects.map(q => ({ left: q.left, top: q.top, bottom: q.bottom, right: Math.min(q.right, cut), width: Math.min(q.right, cut) - q.left, height: q.height }));
          const hit = rects.find(q => q.width > 1 && q.height > 1 && q.bottom > r.top + 1 && q.top < r.bottom - 1 && q.right > x0 + 1 && q.left < right);
          if (hit) { n++; out.push(`${name}: ${k.id || k.dataset.k || (k.textContent || '').trim().slice(0, 20) || k.tagName} lies ${Math.round(hit.right - x0)}px under its scroll bar`); } } }
      return out; }, root);
    // every text is drawn at one of the page's five sizes (--fs-s, --fs-n, --fs, --fs-box, --fs-big in the style sheet)
    const sized = (root) => p.evaluate((root) => { const out = [], scope = document.querySelector(root); if (!scope) return out;
      const cs = getComputedStyle(document.documentElement), allowed = ['--fs-s', '--fs-n', '--fs', '--fs-box', '--fs-big'].map(v => parseFloat(cs.getPropertyValue(v)));
      const seen = new Set(), note = (el, what) => { const f = parseFloat(getComputedStyle(el).fontSize); if (allowed.some(a => Math.abs(a - f) < 0.01)) return; const k = f + ' ' + (el.id || el.dataset.k || el.tagName + '.' + String(el.className).split(' ')[0]); if (!seen.has(k)) { seen.add(k); out.push(`${f}px: ${el.id || el.dataset.k || el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).split(' ')[0] : '')} “${what.trim().slice(0, 18)}”`); } };
      const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) { const el = n.parentElement; if (!n.textContent.trim() || !el.offsetParent || el.closest('svg, script, style')) continue; note(el, n.textContent); }
      for (const c of scope.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]), textarea, select')) if (c.offsetParent) note(c, c.value || c.placeholder || '');
      return out; }, root);
    // buttons that stand together in one row of one group are one height
    const even = (root) => p.evaluate((root) => { const out = [], scope = document.querySelector(root); if (!scope) return out;
      const GROUP = '.og, .btns, .thead, .brow, .bar, .actrow, .acthead, header, footer, #findBar, .keyrow, #selBar, #bigBar, .ovhead, .hl, .tl, .cpRow, #dlgBtns, #fSumRow';
      const JOINED = '.seg, #wsSwitch, #saveSplit, #sortSplit';            // buttons joined into one control count as that control
      const groups = new Map();
      for (const b of scope.querySelectorAll('button, ' + JOINED)) { if (!b.offsetParent || (b.tagName === 'BUTTON' && b.closest(JOINED)) || b.classList.contains('xbtn') || b.classList.contains('chip') || b.classList.contains('swatch') || b.closest('#list, #wheelGrid, #ctx, #tc, #setNav, summary')) continue; const g = b.closest(GROUP); if (!g) continue; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(b); }
      for (const [g, bs] of groups) { const rows = [];
        for (const b of bs) { const r = b.getBoundingClientRect(), mid = r.top + r.height / 2; let row = rows.find(x => Math.abs(x.mid - mid) < 9); if (!row) rows.push(row = { mid, items: [] }); row.items.push([b, r.height]); }
        for (const row of rows) { const hs = row.items.map(x => Math.round(x[1] * 2) / 2), lo = Math.min(...hs), hi = Math.max(...hs); if (hi - lo > 0.5) { const name = (e) => e.id || e.dataset.k || e.dataset.tool || (e.textContent || '').trim().slice(0, 14) || e.className; out.push(`${g.id || g.className || g.tagName}: ` + row.items.map(x => `${name(x[0])} ${Math.round(x[1] * 10) / 10}`).join(', ')); } } }
      return out; }, root);
    const found6 = [], seen6 = new Set();
    const found5 = [], seen5 = new Set();
    const found4 = [], seen4 = new Set();
    const found3 = [], seen3 = new Set();
    const seen2 = new Set(), say2 = async (what, root) => { const r = (await tight(root)).filter(x => !seen2.has(x)); r.forEach(x => seen2.add(x)); if (r.length) found.push(what + ': ' + r.join(' | '));
      const n = (await narrow(root)).filter(x => !seen3.has(x)); n.forEach(x => seen3.add(x)); if (n.length) found3.push(what + ': ' + n.join(' | '));
      const v = (await even(root)).filter(x => !seen6.has(x)); v.forEach(x => seen6.add(x)); if (v.length) found6.push(what + ': ' + v.join(' | '));
      const z = (await sized(root)).filter(x => !seen5.has(x)); z.forEach(x => seen5.add(x)); if (z.length) found5.push(what + ': ' + z.join(' | '));
      const u = (await under(root)).filter(x => !seen4.has(x)); u.forEach(x => seen4.add(x)); if (u.length) found4.push(what + ': ' + u.join(' | ')); };
    const openAll = () => p.evaluate(() => document.querySelectorAll('details').forEach(d => { if (d.offsetParent) d.open = true; }));
    await go('tags'); await p.evaluate(() => Datasetup.setSetting('hlGroups', Array.from({ length: 14 }, (_, i) => ({ name: 'Group ' + i, color: '#5aa9ff', words: 'one, two, three', on: true })))); await p.waitForTimeout(200);
    if (W >= 1920) await say2('top bar', 'header'); await say2('files column', '#files');
    for (const [what, root] of [['top bar', 'header'], ['status bar', 'footer'], ['image area', '#stage']]) { const v = (await even(root)).filter(x => !seen6.has(x)); v.forEach(x => seen6.add(x)); if (v.length) found6.push(what + ': ' + v.join(' | ')); const z = (await sized(root)).filter(x => !seen5.has(x)); z.forEach(x => seen5.add(x)); if (z.length) found5.push(what + ': ' + z.join(' | ')); }
    for (const m of ['bPmImage', 'bPmBulk', 'bPmAuto', 'bPmCap']) { await p.click('#' + m); await p.waitForTimeout(300); await openAll(); await p.waitForTimeout(100); await say2('tab ' + m, '#tpanel'); }
    await p.keyboard.down('Control'); await p.click('#list .row:nth-child(2)').catch(() => {}); await p.keyboard.up('Control'); await p.waitForTimeout(300); await say2('tab Selected', '#tpanel');
    await go('masks'); await p.evaluate(() => document.querySelectorAll('#panel details').forEach(d => { d.open = true; })); await say2('masks panel', '#panel');
    for (const t of await p.evaluate(() => [...document.querySelectorAll('button.tool')].map(x => x.dataset.tool))) { await p.evaluate((t) => Datasetup.setTool(t), t); await p.waitForTimeout(120); await say2('tool ' + t, '#opts'); }
    const pops2 = await p.evaluate(() => [...document.querySelectorAll('.pop')].map(x => x.id));
    for (const id of pops2) { await p.evaluate((id) => { document.querySelectorAll('.pop').forEach(x => { x.hidden = x.id !== id; }); }, id); await p.waitForTimeout(100); await openAll();
      if (id === 'popSettings') { const n = await p.evaluate(() => document.querySelectorAll('#setNav button').length); for (let i = 0; i < n; i++) { await p.evaluate((i) => document.querySelectorAll('#setNav button')[i].click(), i); await p.waitForTimeout(80); await say2('Settings section ' + i, '#popSettings'); } }
      else if (id === 'popCap') for (const m of ['bCnServer', 'bCnLlama', 'bCnHf']) { await p.evaluate((m) => document.getElementById(m).click(), m); await p.waitForTimeout(80); await openAll(); await say2(id + ' ' + m, '#' + id); }
      else await say2(id, '#' + id); }
    ok(found.length === 0, `at ${W}×${H}, no control touches its neighbour: buttons, boxes and the texts beside them keep a gap (buttons joined into one aside; the top bar at 1920 wide and more)`, found);
    ok(found6.length === 0, `at ${W}×${H}, buttons that stand together in a row are one height`, found6);
    ok(found5.length === 0, `at ${W}×${H}, every text is drawn at one of the page's five sizes`, found5);
    ok(found4.length === 0, `at ${W}×${H}, nothing lies where a scroll bar drawn over the content would cover it`, found4);
    ok(found3.length === 0, `at ${W}×${H}, no text is squeezed into a narrow column beside unused room, and no text box is narrower than its place`, found3);
    await p.context().close();
  }
  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
