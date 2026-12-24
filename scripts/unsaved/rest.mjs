import { start } from './lib.mjs';
const [port, device = '390x844', scheme = 'light'] = process.argv.slice(2);
const h = await start({ port, account: 'sample-regular', device, context: { serviceWorkers: 'block', colorScheme: scheme } }); const { page, wait, editor } = h;
const say = (...a) => console.log(device, scheme, ...a);
const panel = page.locator('.profile-sharing'), url = `${h.s.base}/api/sharing`;
const server = async () => (await (await page.context().request.get(url)).json()).visibility;
const state = async (w) => say(w, '| line:', (await panel.locator('.sharing-unchanged').allInnerTexts()).join('') || '-', '| badge', (await panel.locator('.sharing-state').allInnerTexts()).join() || '-', '| alert', (await panel.locator('[role=alert]').allInnerTexts()).join() || '-', '| server', await server(), '| sideways', await page.evaluate(() => document.documentElement.scrollWidth - innerWidth));
const pick = (v) => page.locator(`.sharing-visibility input[value="${v}"]`).check();
const confirm = () => page.locator('.sharing-start').click();
try {
  await page.goto(`${h.s.base}/#settings`); await page.reload(); await page.locator('.settings-category-card').first().waitFor(); await page.locator('.settings-category-card:visible').filter({ hasText: 'Account' }).click(); await page.locator('.sharing-visibility').waitFor(); await wait(500);
  if (await server() !== 'public') { await pick('public'); await confirm(); await wait(1000); } await state('start');
  let mode = 'lost';
  await page.route('**/api/sharing', async (r) => { if (r.request().method() === 'PUT') { if (mode === 'refused') return r.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"No"}' }); await r.fetch(); return r.abort('connectionreset'); } if (mode === 'both') return r.abort('connectionreset'); await r.continue(); });
  await pick('private'); await confirm(); await wait(1500); await state('private confirmed, answer lost'); await pick('followers'); await wait(200); await state('then Friends only picked'); await pick('private');
  mode = 'both'; await pick('public'); await confirm(); await wait(1500); await state('public confirmed, answer and read lost'); await panel.scrollIntoViewIfNeeded(); await page.screenshot({ path: `both-lost-${device}-${scheme}.png` });
  mode = 'lost'; await panel.getByRole('button', { name: 'Try again' }).click(); await wait(800); await state('Try again');
  mode = 'refused'; await pick('private'); await confirm(); await wait(1500); await state('refused'); await page.unroute('**/api/sharing');
  // The split: Forward then Discard, a space after the name, a typed type.
  await page.goto(`${h.s.base}/#dashboard`); await wait(1200); await h.openEditor(); await editor.locator('.split-editor-all').click(); await wait(800);
  await page.locator('header button[aria-label="Settings"]:visible').first().click(); await wait(800); await h.back(2000);
  const again = async () => { if (!(await editor.count())) { await page.locator('.routine-card').first().evaluate((c) => { if (!c.open) c.querySelector('summary').click(); }); await wait(300); await page.locator('.routine-card[open] .routine-actions button', { hasText: 'Edit split' }).first().click(); await editor.waitFor(); await wait(500); } };
  await again(); await h.plus(); await h.fwd(); await h.st('Forward asks'); await h.discard(); await wait(1200); await h.st('Discard goes on to Settings');
  await h.back(2000); await again(); const name = editor.locator('.routine-name-input'); await name.fill(`${await name.inputValue()} `); await editor.locator('.popup-dialog-back').click(); await wait(600); await h.st('a space after the name, arrow');
  await again(); await editor.locator('.split-new-type summary').click(); await editor.locator('.split-new-type input').fill('Full body A'); await editor.locator('.popup-dialog-back').click(); await wait(600); await h.st('typed type, arrow'); await h.keep(); await wait(300); say('typed type kept:', await editor.locator('.split-new-type input').inputValue());
} catch (e) { console.log('FAILED', e.message.split('\n')[0], e.stack.match(/rest.mjs:\d+/g)); await page.screenshot({ path: 'fail-rest.png' }); }
console.log('problems', JSON.stringify(h.s.problems)); await h.s.close();
