// Before/after pictures at the three core sizes: node media.mjs <port> <before|after> <account,...>
import { open, CORE } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { calm } from './calm.mjs';
const [port, state, accounts] = process.argv.slice(2);
const out = '/tmp/relay-review/media/weekly-streak';
for (const account of accounts.split(',')) {
  const { page, close, problems } = await open({ port, account, device: '390x844' });
  page.setDefaultTimeout(90000);
  await page.addLocatorHandler(page.locator('dialog[open]').first(), () => calm(page, 2));
  await page.waitForFunction(() => /workout/.test(document.querySelector('.week-card header')?.textContent ?? '')); await calm(page);
  const each = async (screen, selector) => { for (const size of CORE) { const [width, height] = size.split('x').map(Number); await page.setViewportSize({ width, height }); await page.waitForTimeout(400); if (await page.locator('dialog[open]').count()) await calm(page, 2); await page.locator(selector).first().evaluate((el) => { el.scrollIntoView({ block: 'start' }); scrollBy(0, -130); }); await page.waitForTimeout(500); for (let tries = 0; tries < 4; tries += 1) { await page.screenshot({ path: `${out}/features-${screen}-${account.replace('sample-', '')}-${state}-${size}.png` }); if (!(await page.locator('dialog[open]').count())) break; await calm(page, 3); } } };
  await each('home-week', '.week-card');
  await page.locator('.week-card-switch').click(); await page.waitForTimeout(900);
  await each('home-calendar', '.week-card');
  await page.locator('.week-card-switch').click(); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400);
  await page.locator('[aria-label*="profile" i]:visible').first().click(); await page.locator('.calendar-panel:has(.consistency-header-actions)').waitFor(); await calm(page, 3);
  await each('profile-consistency', '.calendar-panel:has(.consistency-header-actions)');
  console.log(state, account, problems.length ? problems : 'no console problems');
  await close();
}
