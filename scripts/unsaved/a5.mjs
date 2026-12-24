import { start } from './lib.mjs';
const [port] = process.argv.slice(2);
const h = await start({ port, account: 'sample-regular', device: '390x844', context: { serviceWorkers: 'block' } }); const { page, wait } = h;
const panel = page.locator('.profile-sharing'), url = `${h.s.base}/api/sharing`;
const server = async () => (await (await page.context().request.get(url)).json()).visibility;
const state = async (w) => console.log(w, '| line:', (await panel.locator('.sharing-unchanged').allInnerTexts()).join('') || '-', '| badge', (await panel.locator('.sharing-state').allInnerTexts()).join(), '| server', await server());
const pick = (v) => page.locator(`.sharing-visibility input[value="${v}"]`).check();
const openIt = async () => { await page.goto(`${h.s.base}/#settings`); await page.reload(); await page.locator('.settings-category-card').first().waitFor(); await page.locator('.settings-category-card:visible').filter({ hasText: 'Account' }).click(); await page.locator('.sharing-visibility').waitFor(); await wait(500); };
try {
  await openIt(); await pick('private'); await page.locator('.sharing-start').click(); await wait(1000); await state('made private');
  await page.route('**/api/sharing', async (r) => { if (r.request().method() === 'PUT') { await r.fetch(); await r.abort('connectionreset'); } else await r.continue(); });
  await pick('public'); await page.locator('.sharing-start').click(); await wait(1500); await state('public confirmed, answer lost');
  await pick('followers'); await wait(300); await state('Friends only picked'); await page.locator('.sharing-unchanged').scrollIntoViewIfNeeded(); await page.screenshot({ path: 'sharing-says-private-is-public-390x844.png' });
  await page.unroute('**/api/sharing');
  // another page and back
  await page.evaluate(() => { location.hash = '#dashboard'; }); await wait(900); await page.evaluate(() => { location.hash = '#settings'; }); await wait(900); await state('left and back');
} catch (e) { console.log('FAILED', e.message.split('\n')[0], e.stack.match(/a5.mjs:\d+/g)); }
await h.s.close();
