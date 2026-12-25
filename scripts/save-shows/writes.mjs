import { start, btn, say } from './flows.mjs';
const s = await start({ target: +process.argv[2], offset: 14300, hash: '#dashboard' }); const { page, L } = s;
const last = () => page.evaluate(() => localStorage.getItem('relay-last-save'));
const writes = (w) => { say(w.padEnd(22), L.log.filter((r) => r.m !== 'GET').map((r) => `${r.m} ${r.u} ${r.c}`).join(', ') || 'no writes'); L.log.length = 0; };
await page.waitForTimeout(5000); writes('opened'); say('last save', await last());
for (const t of ['Training', 'Social', 'Body', 'Home']) { await btn(page, `^${t}$`).click(); await page.waitForTimeout(1800); writes(t); }
await btn(page, '^Start .*workout$').click().catch(() => {}); await page.waitForTimeout(2500); await btn(page, '^(Mark set \\d+ complete|Complete set)').click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(6000); writes('live workout'); say('last save', await last());
await s.end(); process.exit(0);
