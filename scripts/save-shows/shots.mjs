// node shots.mjs <port> <before|after> <device>: the day's workout 8 s after saving it, on a line where reads take 10 s.
import { start, btn, say, signs } from './flows.mjs';
const [, , port, name, device] = process.argv; const DAY = '2026-12-15';
const s = await start({ target: +port, offset: 14700 + Math.floor(Math.random() * 90), hash: '#history', device }); const { page, L } = s;
const errors = []; page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 120)));
await page.waitForTimeout(3000);
const day = () => page.locator(`[data-date="${DAY}"]`).first().click();
await day(); await page.waitForTimeout(700); await page.screenshot({ path: `/tmp/relay-review/media/save-shows/${name}-start-${device}.png` });
await btn(page, '^Edit workout').click(); await page.waitForTimeout(900);
L.delay = (r) => (r.method === 'GET' && !/health/.test(r.url) ? 10000 : 0);
await page.getByLabel('Workout end time').fill({ '390x844': '19:45', '360x780': '19:50', '440x956': '19:55' }[device]); await page.getByRole('button', { name: 'Save', exact: true }).first().click();
await page.waitForTimeout(7300);
if (!(await page.getByRole('dialog').count())) await day(); await page.waitForTimeout(700);
await page.screenshot({ path: `/tmp/relay-review/media/save-shows/${name}-saved-${device}.png` });
say(device, name, 'signs:', await signs(page), '| dialog:', (await page.getByRole('dialog').allInnerTexts()).join('|').replace(/\s+/g, ' ').slice(0, 200), '| errors', errors.length);
await s.end(); process.exit(0);
