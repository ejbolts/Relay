// A real recording as timed frames: node rec.mjs port tag
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
const [port, tag] = process.argv.slice(2);
const dir = `rec-${tag}`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
const p = await open({ port, account: 'sample-regular', device: '390x844' }); const { page, context } = p;
await page.addStyleTag({ content: '[class*=toast],dialog,[role=dialog]:not(.live-workout-sheet){display:none!important}' });
await page.evaluate(() => (document.querySelector('.app-tab-start.live') ?? [...document.querySelectorAll('.next-session-actions .primary')].find((x) => /Start/.test(x.textContent) && x.checkVisibility()))?.click());
await page.waitForSelector('.live-workout-sheet:not([hidden]) .workout-sheet-grab', { timeout: 60000 }); await page.waitForTimeout(3000);
await page.evaluate(() => document.querySelector('.workout-sheet-grab').click()); await page.waitForTimeout(2500);
await page.evaluate(() => { document.querySelector('.week-strip')?.scrollIntoView({ block: 'center', behavior: 'instant' }); }); await page.waitForTimeout(1500);
const cdp = await context.newCDPSession(page); const frames = [];
cdp.on('Page.screencastFrame', async (f) => { frames.push(f.metadata.timestamp); writeFileSync(`${dir}/${String(frames.length).padStart(4, '0')}.jpg`, Buffer.from(f.data, 'base64')); await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); });
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 720, maxHeight: 1560, everyNthFrame: 1 });
await page.waitForTimeout(4800);
await page.evaluate(() => document.querySelector('.app-tab-start.live').click()); await page.waitForTimeout(1800);
await page.evaluate(() => document.querySelector('.workout-sheet-grab').click()); await page.waitForTimeout(3200);
await cdp.send('Page.stopScreencast'); writeFileSync(`${dir}/times.json`, JSON.stringify(frames)); console.log(tag, frames.length, 'frames', (frames.at(-1) - frames[0]).toFixed(1), 's'); await p.close();
