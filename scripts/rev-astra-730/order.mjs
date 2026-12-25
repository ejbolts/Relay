// Order of pointerup, a zero timer set in it, and click: touch through CDP and mouse, plain and slowed.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/home/user/Relay/')('playwright');
const b = await chromium.launch();
for (const [touch, cpu] of [[true, 1], [true, 4], [false, 1]]) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: touch, isMobile: touch });
  const p = await c.newPage(); const s = await c.newCDPSession(p);
  await p.setContent('<meta name=viewport content="width=device-width"><button style="position:absolute;left:100px;top:100px;width:80px;height:80px;touch-action:manipulation">x</button>');
  await p.evaluate(() => { window.runs = []; let t0, r; const B = document.querySelector('button');
    window.addEventListener('pointerdown', () => { r = []; runs.push(r); }, true);
    window.addEventListener('pointerup', () => { t0 = performance.now(); setTimeout(() => r.push(['timer', +(performance.now() - t0).toFixed(1)])); }, true);
    B.addEventListener('click', () => r.push(['click', +(performance.now() - t0).toFixed(1)])); });
  await s.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  for (let i = 0; i < 20; i++) {
    if (touch) { await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 140, y: 140 }] }); await p.waitForTimeout(80);
      await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else { await p.mouse.move(140, 140); await p.mouse.down(); await p.waitForTimeout(80); await p.mouse.up(); }
    await p.waitForTimeout(120);
  }
  const runs = await p.evaluate(() => runs); const first = {}; for (const r of runs) { const k = r.map(x => x[0]).join('>'); first[k] = (first[k] || 0) + 1; }
  const d = runs.map(r => r.find(x => x[0] === 'click')?.[1]).filter(x => x != null).sort((a, z) => a - z);
  console.log(touch ? 'touch' : 'mouse', 'cpu x' + cpu, first, 'click after pointerup, ms: median', d[d.length >> 1], 'max', d.at(-1));
  await c.close();
}
await b.close();
