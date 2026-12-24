// node held.mjs <port> <device> : a start that waits for Home's figures while the split editor holds changes
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from './ready.mjs';
const [port, device] = process.argv.slice(2);
const s = await open({ port, account: 'sample-regular', device, context: { serviceWorkers: 'block' } });
const { page } = s;
await ready(page);
const wait = (ms) => page.waitForTimeout(ms);
const editor = page.locator('dialog.routine-editor-screen');
const question = page.locator('dialog.discard-changes-dialog');
const say = async (what) => console.log(device, port, what, '| question', await question.count(), 'editor', await editor.count(), 'waiting', await page.getByText('Getting your latest training').count(), await page.evaluate(() => location.hash));
/** Puts away a workout that an earlier run left open, through its own menu. */
const clear = async () => {
  await wait(1500);
  const resume = page.locator('.live-session-row button:visible');
  if (!(await resume.count())) return;
  await resume.first().click(); await page.locator('.movement-card:visible').first().waitFor();
  await page.locator('button[aria-label="Workout options"]:visible').first().click(); await wait(400);
  await page.getByRole('menuitem', { name: /Discard (workout|session)/ }).first().click(); await wait(400);
  await page.locator('.discard-workout-button').click(); await wait(1500);
  await page.evaluate(() => { location.hash = '#dashboard'; }); await wait(1000);
  console.log('cleared; still running', await resume.count());
};
let days = 0;
// The app answers a slow read from its saved copy after 4 s, which ends the wait; stretched here to leave time to drive it.
try {
  await clear();
  for (const answer of ['Keep editing', 'Discard']) {
    let release;
    const gate = new Promise((r) => { release = r; });
    let held = 0;
    await page.context().route(/\/api\/(dashboard|personal-records)/, async (route) => { held += 1; await gate; await route.continue().catch(() => {}); });
    await page.evaluate(() => { location.hash = '#dashboard'; });
    // The app opened on a later day than its saved figures, which is when a start waits.
    days += 1;
    await page.addInitScript((shift) => {
      const plain = window.setTimeout.bind(window);
      window.setTimeout = (run, ms, ...rest) => plain(run, ms === 4000 ? 90000 : ms, ...rest);
      const Real = window.__RealDate ?? Date; window.__RealDate = Real;
      window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + shift); } static now() { return Real.now() + shift; } };
    }, days * 86400000);
    await page.reload(); await page.getByRole('button', { name: /^Edit split$/ }).first().waitFor(); await wait(150);
    await page.evaluate(() => { window.__bar = []; new MutationObserver(() => { const t = (document.querySelector('.background-activity-bar')?.textContent ?? '-') + ' ' + location.hash; if (window.__bar.at(-1)?.[1] !== t) window.__bar.push([Math.round(performance.now()), t]); }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true }); });
    console.log('page date', await page.evaluate(() => new Date().toISOString()), 'since load', await page.evaluate(() => Math.round(performance.now())));
    await page.locator('button:visible').filter({ hasText: /^\W*Start$/ }).last().click(); await wait(300);
    await page.locator('.start-menu.open .start-menu-option').nth(1).click(); await wait(150);
    console.log(JSON.stringify(await page.evaluate(() => [Math.round(performance.now()), window.__bar])));
    await say(`requests held ${held}, Up next chosen`);
    await page.getByRole('button', { name: /^Edit split$/ }).first().click(); await editor.waitFor(); await wait(500);
    await editor.locator('.routine-day.is-open .routine-stepper button').nth(1).click(); await say('split changed');
    release(); await wait(4000); await say("Home's figures arrived");
    if (await question.count()) { await question.getByRole('button', { name: answer, exact: true }).click(); await wait(1500); await say(answer); }
    await page.context().unroute(/\/api\/(dashboard|personal-records)/);
    await clear();
    if (await editor.count()) { await page.keyboard.press('Escape'); await wait(400); if (await question.count()) await question.getByRole('button', { name: 'Discard', exact: true }).click(); await wait(800); }
  }
} catch (e) { console.log('FAILED', e.message.split('\n').slice(0, 14).join('\n'), e.stack.match(/held.mjs:\d+/g)); await page.screenshot({ path: `/tmp/relay-review/unsaved/fail-held-${port}.png` }); }
console.log('problems', JSON.stringify(s.problems));
await s.close();
