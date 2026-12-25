// Other ways a press can go: a scroll event during the press, leaving, cancel, a second finger, long press; does the hold ever stay?
import { createRequire } from 'node:module'; import fs from 'node:fs';
const { chromium } = createRequire('/home/user/Relay/')('playwright'); const js = fs.readFileSync('hook.js', 'utf8'); const N = 6;
const b = await chromium.launch(); const T = (s, type, pts) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
const cases = {
  'touch, page still settling (1 px scroll event during press)': async (p, s, x, y) => { await T(s, 'touchStart', [{ x, y }]); await p.evaluate(() => scrollBy(0, 1)); await p.waitForTimeout(40); await p.evaluate(() => show(85)); await p.waitForTimeout(40); await T(s, 'touchEnd', []); },
  'mouse, 1 px scroll event during press': async (p, s, x, y) => { await p.mouse.move(x, y); await p.mouse.down(); await p.evaluate(() => scrollBy(0, 1)); await p.waitForTimeout(40); await p.evaluate(() => show(85)); await p.waitForTimeout(40); await p.mouse.up(); },
  'touch, finger scrolls away': async (p, s, x, y) => { await T(s, 'touchStart', [{ x, y }]); await p.evaluate(() => show(85)); for (let i = 1; i < 9; i++) { await T(s, 'touchMove', [{ x, y: y - i * 12 }]); await p.waitForTimeout(10); } await T(s, 'touchEnd', []); },
  'touch, finger slides off sideways': async (p, s, x, y) => { await T(s, 'touchStart', [{ x, y }]); await p.evaluate(() => show(85)); for (let i = 1; i < 9; i++) { await T(s, 'touchMove', [{ x: x + i * 20, y }]); await p.waitForTimeout(10); } await T(s, 'touchEnd', []); },
  'mouse, leaves, comes back, lifts': async (p, s, x, y) => { await p.mouse.move(x, y); await p.mouse.down(); await p.evaluate(() => show(85)); await p.mouse.move(x + 200, y); await p.waitForTimeout(40); await p.mouse.move(x, y); await p.mouse.up(); },
  'touch, second finger on another button': async (p, s, x, y) => { await T(s, 'touchStart', [{ x, y, id: 1 }]); await p.evaluate(() => show(85)); await T(s, 'touchStart', [{ x, y, id: 1 }, { x, y: y + 160, id: 2 }]); await p.waitForTimeout(30); await T(s, 'touchEnd', [{ x, y, id: 1 }]); await p.waitForTimeout(30); await T(s, 'touchEnd', []); },
  'touch, long press 900 ms': async (p, s, x, y) => { await T(s, 'touchStart', [{ x, y }]); await p.evaluate(() => show(85)); await p.waitForTimeout(900); await T(s, 'touchEnd', []); },
  'space held, focus moves on by Tab': async (p) => { await p.locator('#bench .t').focus(); await p.keyboard.down('Space'); await p.evaluate(() => show(85)); await p.keyboard.press('Tab'); await p.keyboard.up('Space'); },
  'field focused, 85 arrives, then tick by touch': async (p, s, x, y) => { await p.locator('#bench input').focus(); await p.evaluate(() => show(85)); await p.waitForTimeout(20); await T(s, 'touchStart', [{ x, y }]); await p.waitForTimeout(60); await T(s, 'touchEnd', []); },
};
await Promise.all(Object.entries(cases).map(async ([name, act]) => {
  const touch = name.startsWith('touch') || name.includes('by touch'); const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: touch, isMobile: touch }); const got = {};
  for (const version of name.startsWith('field') ? ['before', 'after'] : ['after']) for (let i = 0; i < N; i++) {
    const p = await c.newPage(); const s = await c.newCDPSession(p);
    await p.route('http://t.test/**', r => r.fulfill({ contentType: 'text/html', body: '<meta name=viewport content="width=device-width"><div id=root></div>' }));
    await p.goto('http://t.test/#' + version); await p.addScriptTag({ content: js }); await p.waitForSelector('#bench .t'); const r = await p.locator('#bench .t').boundingBox();
    await act(p, s, r.x + 40, r.y + 30); await p.waitForTimeout(150);
    const [t, o] = await p.evaluate(() => [ticked.join(','), document.querySelector('#bench output').textContent]); const k = `${version}: recorded ${t || 'nothing'}, then ${o}`; got[k] = (got[k] || 0) + 1; await p.close();
  }
  console.log(name, JSON.stringify(got)); await c.close();
}));
await b.close();
