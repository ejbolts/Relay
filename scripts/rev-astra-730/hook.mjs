// A tick with the newer history (85) arriving while the finger is down: what is recorded? Real input through CDP.
import { createRequire } from 'node:module'; import fs from 'node:fs';
const { chromium } = createRequire('/home/user/Relay/')('playwright'); const js = fs.readFileSync(process.argv[2], 'utf8'); const N = +(process.argv[3] || 15);
const b = await chromium.launch();
for (const version of ['before', 'after']) for (const how of ['touch', 'touch slow', 'mouse', 'space', 'enter']) {
  const touch = how.startsWith('touch'); const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: touch, isMobile: touch });
  const got = {};
  for (let i = 0; i < N; i++) {
    const p = await c.newPage(); const s = await c.newCDPSession(p);
    await p.route('http://t.test/**', r => r.fulfill({ contentType: 'text/html', body: '<meta name=viewport content="width=device-width"><div id=root></div>' }));
    await p.goto('http://t.test/#' + version); await p.addScriptTag({ content: js }); await p.waitForSelector('#bench .t');
    if (how === 'touch slow') await s.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const r = await p.locator('#bench .t').boundingBox(); const x = r.x + 40, y = r.y + 30;
    if (touch) await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    else if (how === 'mouse') { await p.mouse.move(x, y); await p.mouse.down(); }
    else { await p.locator('#bench .t').focus(); await p.keyboard.down(how === 'space' ? 'Space' : 'Enter'); }
    await p.waitForTimeout(30); await p.evaluate(() => show(85)); await p.waitForTimeout(30);
    if (touch) await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else if (how === 'mouse') await p.mouse.up(); else await p.keyboard.up(how === 'space' ? 'Space' : 'Enter');
    await p.waitForTimeout(60); const [t, o] = await p.evaluate(() => [ticked.join(','), document.querySelector('#bench output').textContent]);
    const k = `recorded ${t || 'nothing'}, then shows ${o}`; got[k] = (got[k] || 0) + 1; await p.close();
  }
  console.log(version.padEnd(6), how.padEnd(10), JSON.stringify(got)); await c.close();
}
await b.close();
