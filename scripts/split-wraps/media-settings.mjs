// Settings > Training and > Data, scrolled to the places that changed: node media-settings.mjs <port> <before|after> <device> <account> [scheme]
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from '../unsaved/ready.mjs';
const [port, state, device, account, scheme = 'light'] = process.argv.slice(2);
const s = await open({ port, account, device, context: { colorScheme: scheme } }); const { page } = s; await ready(page); const out = {};
for (const [group, name, sel, up] of [['Training', 'settings-training', '.training-split-setting', 90], ['Data', 'settings-data', '.data-transfer-actions, .settings-actions', 150]]) {
  await page.goto(`${s.base}/#settings`); await page.reload(); await page.locator('.settings-category-card').first().waitFor();
  await page.locator('.settings-category-card:visible').filter({ hasText: group }).first().click(); await page.waitForTimeout(800);
  await page.evaluate(([q, u, g]) => { const e = g === 'Data' ? [...document.querySelectorAll('.settings-hub button, .settings-hub label')].find((x) => x.offsetParent && /Choose CSV file/.test(x.textContent)) : [...document.querySelectorAll(q)].find((x) => x.offsetParent); scrollTo(0, e.getBoundingClientRect().top + scrollY - u); }, [sel, up, group]); await page.waitForTimeout(300);
  await page.screenshot({ path: `/tmp/relay-review/media/split-wraps/${name}-${state}${scheme === 'dark' ? '-dark' : ''}${account === 'sample-regular' ? '' : `-${account.slice(7)}`}-${device}.png` });
  if (group === 'Training') out.gap = await page.evaluate(() => { const g = [...document.querySelectorAll('.training-preferences-grid')].find((x) => x.offsetParent); return Math.round(g.nextElementSibling.querySelector('button').getBoundingClientRect().top - g.querySelector('input').getBoundingClientRect().bottom); });
  out[group] = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
}
console.log(device, state, account, scheme, JSON.stringify(out), JSON.stringify(s.problems)); await s.close();
