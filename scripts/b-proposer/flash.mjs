import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { writeFileSync } from 'node:fs';
const [port, account, wait, tries, cpu, lat] = process.argv.slice(2);
const { page, close, context } = await open({ port: Number(port), account });
await context.addInitScript(() => { window.__l = []; window.__log = (...a) => window.__l.push([Math.round(performance.now()), ...a]); let last=''; const look = () => { const c = document.querySelector('.next-session-actions')?.closest('.pulse-card'); const t = c ? c.innerText.replace(/\n/g, '|').slice(0, 24) : ''; if (t !== last) { last=t; window.__log('CARD', t); } requestAnimationFrame(look); }; requestAnimationFrame(look); });
await page.waitForTimeout(Number(wait));
const cdp = await context.newCDPSession(page); await cdp.send('Network.enable');
if (Number(lat)) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: Number(lat), downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 });
if (Number(cpu) > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(cpu) });
for (let n = 0; n < Number(tries); n++) {
  await page.reload(); await page.waitForTimeout(6000);
  const l = await page.evaluate(() => window.__l);
  const bad = l.some((x) => x[1] === 'CARD' && /^Ready/.test(x[2]));
  console.log(n, bad ? 'FLASH' : 'ok', bad ? '\n' + l.map((x) => x.join(' ')).join('\n') : l.filter((x) => x[1] === 'CARD' || x[1]==='copies').map((x) => x.join(' ')).join(' ; '));
}
await close();
