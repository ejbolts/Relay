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
try {
  for (const answer of ['Keep editing', 'Discard']) {
    let release;
    const gate = new Promise((r) => { release = r; });
    let held = 0;
    await page.context().route(/\/api\/personal-records/, async (route) => { held += 1; await gate; await route.continue().catch(() => {}); });
    await page.evaluate(() => { location.hash = '#dashboard'; });
    await page.reload(); await page.getByRole('button', { name: /^Edit split$/ }).first().waitFor(); await wait(1500);
    await page.locator('.app-tab-start button, button.app-tab-start, .app-tab-bar button').filter({ hasText: /Start/ }).first().click(); await wait(500);
    await page.getByRole('button', { name: /Up next/ }).last().click(); await wait(500);
    await say(`requests held ${held}, Up next chosen`);
    await page.getByRole('button', { name: /^Edit split$/ }).first().click(); await editor.waitFor(); await wait(500);
    await editor.locator('.routine-day.is-open .routine-stepper button').nth(1).click(); await say('split changed');
    release(); await wait(4000); await say("Home's figures arrived");
    if (await question.count()) { await question.getByRole('button', { name: answer, exact: true }).click(); await wait(1500); await say(answer); }
    await page.context().unroute(/\/api\/personal-records/);
    if (await editor.count()) { await page.keyboard.press('Escape'); await wait(400); if (await question.count()) await question.getByRole('button', { name: 'Discard', exact: true }).click(); await wait(800); }
  }
} catch (e) { console.log('FAILED', e.message.split('\n')[0]); await page.screenshot({ path: `/tmp/relay-review/unsaved/fail-held-${port}.png` }); }
console.log('problems', JSON.stringify(s.problems));
await s.close();
