import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const port = Number(process.argv[2]);
const rows = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('gym-video-logger.active-workout.v1') ?? 'null')?.movements.map((m) => m.sets.map((s) => `${s.weight_kg == null ? '-' : Math.round(s.weight_kg * 100) / 100}x${s.reps}${s.completed ? '*' : ''}${s.fromPrevious ? '' : '!'}${s.suggested ? '' : '?'}`).join(' ')));
for (const account of ['sample-edge', 'sample-heavy', 'sample-new']) {
  const { page, problems, close } = await open({ port, account, device: '390x844' });
  page.setDefaultTimeout(60000);
  await page.addLocatorHandler(page.locator('dialog.weekly-review-popup[open], dialog.unlock-spotlight[open]'), async () => { await page.keyboard.press('Escape'); });
  await page.addLocatorHandler(page.locator('dialog.inactive-workout-dialog[open]'), async (dialog) => { console.log(account, 'inactive dialog:', (await dialog.innerText()).replace(/\n+/g, ' | ')); await dialog.getByRole('button', { name: /continue|keep|resume/i }).first().click(); });
  await dismissPrompts(page, 3000);
  if (!(await rows(page))) {
    const start = page.locator('.next-session-actions button').first();
    if (await start.count()) await start.click(); else console.log(account, 'nothing up next');
  } else { await page.evaluate(() => { location.hash = '#log'; }); await page.reload(); }
  await page.waitForTimeout(4000);
  console.log(account, 'rows (! entered, ? no suggestion kept)', JSON.stringify(await rows(page)));
  const tick = page.getByRole('button', { name: /^Complete set \d+$/ }).first();
  if (await tick.count()) { await tick.click(); await page.waitForTimeout(1000); console.log(account, 'first open set ticked', JSON.stringify((await rows(page)).slice(0, 4))); }
  await page.screenshot({ path: `/tmp/relay-review/back-off/account-${account}.png` });
  console.log(account, 'problems', JSON.stringify(problems));
  await close();
}
