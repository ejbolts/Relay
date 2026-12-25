// node show.mjs <port> <tag> <device> [scheme] [friend] [lift] [widths for a sweep]
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, tag, device, scheme = 'light', friend = 'Avery', lift = 'Assisted Pull-up', sweep = '', account = 'sample-regular'] = process.argv.slice(2);
const { page, problems, close } = await open({ port, device, account, context: { colorScheme: scheme } });
// The training added by seed.py earned something; put its celebration away whenever it shows.
await page.addLocatorHandler(page.locator('dialog.unlock-spotlight[open]'), async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(400); });
process.on('uncaughtException', (e) => { console.log(String(e.message).slice(0, 400)); process.exit(1); });
const out = (name, size = device) => `shots/${name}-${tag}-${size}${scheme === 'dark' ? '-dark' : ''}.png`;
const rest = (ms) => page.waitForTimeout(ms);
const widths = sweep.split(',').filter(Boolean).map(Number);
// Text cut off, on more lines than it should have, or a page wider than the screen.
const measure = (scope) => page.evaluate((scope) => {
  const root = document.querySelector(scope); if (!root) return ['missing ' + scope];
  const bad = [];
  if (document.documentElement.scrollWidth > innerWidth) bad.push('page scrolls sideways');
  const card = root.getBoundingClientRect();
  for (const el of root.querySelectorAll('b, small, strong, .head-to-head-values > span, header span')) {
    if (!el.offsetParent) continue;
    const r = el.getBoundingClientRect(), text = el.textContent.trim().slice(0, 30);
    const range = document.createRange(); range.selectNodeContents(el);
    const lines = new Set([...range.getClientRects()].map((x) => Math.round(x.bottom / 4))).size;
    if (r.right > card.right + 1 || r.left < card.left - 1) bad.push(`outside: ${text}`);
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') bad.push(`cut: ${text}`);
    if (el.matches('small') && lines > 1) bad.push(`lines ${lines}: ${text}`);
    if (el.matches('b') && lines > (el.querySelector('small') ? 2 : 1)) bad.push(`lines ${lines}: ${text}`);
  }
  return bad;
}, scope);
async function shots(name, scope) {
  if (!widths.length) { await page.locator(scope).last().screenshot({ path: out(name) }); return; }
  const height = page.viewportSize().height;
  for (const width of widths) {
    await page.setViewportSize({ width, height }); await rest(250);
    await page.locator(scope).last().screenshot({ path: out(name, width) });
    console.log(name, width, JSON.stringify(await measure(scope)));
  }
  await page.setViewportSize({ width: Number(device.split('x')[0]), height });
}
await page.locator('.app-tab', { hasText: 'Training' }).click(); await rest(500);
await page.locator('[role=tab]:visible, .segmented-control button:visible').filter({ hasText: 'Exercises' }).first().click(); await rest(500);
await page.locator('input[placeholder*="earch exercises"]:visible').first().fill(lift); await rest(600);
await page.locator('.exercise-list-open:visible').first().click();
await page.locator('.lift-leaderboard').waitFor(); await rest(900);
await page.locator('.lift-leaderboard').evaluate((el) => el.scrollIntoView({ block: 'center' })); await rest(400);
await shots('ranking', '.lift-leaderboard');
console.log(await page.locator('.lift-leaderboard li > *').evaluateAll((all) => all.map((x) => x.ariaLabel)));
console.log('heading', await page.locator('.lift-leaderboard header span').innerText());
await page.locator('.app-tab', { hasText: 'Social' }).click(); await rest(600);
await page.locator('[role=tab]:visible').filter({ hasText: /^Friends/ }).first().click(); await rest(700);
await page.locator(`button[aria-label^="Open ${friend}"]:visible`).first().click();
await page.locator('.head-to-head').waitFor(); await rest(1200);
await page.locator('.head-to-head .show-more-button').click(); await rest(600);
await page.locator('.lift-picker input[type=search]').fill(lift.split(' ')[0]); await rest(500);
await shots('picker', '.lift-picker');
const found = page.locator('.lift-picker-list button');
for (let i = 0; i < await found.count(); i += 1) await found.nth(i).click();
await page.locator('.lift-picker input[type=search]').fill('Bench Press'); await rest(400);
await page.locator('.lift-picker-list button').first().click();
await page.locator('.popup-dialog-close:visible').last().click(); await rest(1600);
await page.locator('.head-to-head').evaluate((el) => el.scrollIntoView({ block: 'center' })); await rest(500);
await shots('versus', '.head-to-head');
console.log(await page.locator('.head-to-head-lifts li > *').evaluateAll((all) => all.map((x) => x.ariaLabel)));
console.log('heading', await page.locator('.head-to-head header span').first().innerText(), '| problems', problems);
await close();
