// A real recording as timed frames: node rec.mjs port tag
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
const [port, tag] = process.argv.slice(2);
const dir = `rec-${tag}`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
const p = await open({ port, account: 'sample-regular', device: '390x844', context: { deviceScaleFactor: 1 } }); const { page, context } = p;
await page.addStyleTag({ content: '[class*=toast],dialog,[role=dialog]:not(.live-workout-sheet){display:none!important}' });
await page.evaluate(() => (document.querySelector('.app-tab-start.live') ?? [...document.querySelectorAll('.next-session-actions .primary')].find((x) => /Start/.test(x.textContent) && x.checkVisibility()))?.click());
await page.waitForSelector('.live-workout-sheet:not([hidden]) .workout-sheet-grab', { timeout: 60000 }); await page.waitForTimeout(3000);
await page.tap('.workout-sheet-grab'); await page.waitForTimeout(2500);
await page.evaluate(() => { document.querySelector('.week-strip')?.scrollIntoView({ block: 'center', behavior: 'instant' }); }); await page.waitForTimeout(1500);
await page.evaluate(() => document.activeElement?.blur()); const cdp = await context.newCDPSession(page); const frames = [];
const shots = []; cdp.on('Page.screencastFrame', (f) => { void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); frames.push(f.metadata.timestamp); shots.push(f.data); });
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: 390, maxHeight: 844, everyNthFrame: 1 });
await page.waitForTimeout(4800);
await page.tap('.app-tab-start.live'); await page.waitForTimeout(1800);
await page.tap('.workout-sheet-grab'); await page.waitForTimeout(3200);
await cdp.send('Page.stopScreencast'); shots.forEach((s, i) => writeFileSync(`${dir}/${String(i + 1).padStart(4, '0')}.jpg`, Buffer.from(s, 'base64'))); writeFileSync(`${dir}/times.json`, JSON.stringify(frames)); console.log(tag, frames.length, 'frames', (frames.at(-1) - frames[0]).toFixed(1), 's'); await p.close();
