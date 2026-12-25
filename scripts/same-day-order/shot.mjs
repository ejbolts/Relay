import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { mkdirSync } from 'node:fs';
const out = '/tmp/relay-review/media/same-day-order'; mkdirSync(out, { recursive: true });
const devices = process.argv[2] ? process.argv[2].split(',') : ['390x844'];
for (const device of devices) for (const [port, tag] of [[8412, 'before'], [8411, 'after']]) {
  const { page, close, problems } = await open({ port, device });
  const tab = async (name) => { await page.locator('.app-tab', { hasText: name }).first().click(); await page.waitForTimeout(1200); };
  page.setDefaultTimeout(6000);
  await tab(/Training/);
  await page.locator('main button:visible', { hasText: /^Exercises/ }).first().click(); await page.waitForTimeout(900);
  await page.locator('input[placeholder*="earch exercises"]:visible').first().fill('Zottman'); await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/list-${tag}-${device}.png` });
  await page.locator('.exercise-list-open:visible').first().click();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${out}/exercise-${tag}-${device}.png` });
  console.log(device, tag, (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 700), 'problems', problems);
  await close();
}
