// node name.mjs <port> <before|after> <device> [scheme] : text typed in "Name this workout", and every way out
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from './ready.mjs';
const [port, state, device, scheme = 'light'] = process.argv.slice(2);
const s = await open({ port, account: 'sample-regular', device, context: { colorScheme: scheme } });
const { page } = s; await ready(page);
const typed = 'Heavy upper ' + device.split('x')[0] + (scheme === 'dark' ? ' dark' : '') + (state === 'after' ? '' : ' b');
const wait = (ms) => page.waitForTimeout(ms);
const say = (...a) => console.log(device, state, scheme, ...a);
const box = page.locator('dialog.workout-name-dialog'), field = box.locator('input'), question = page.locator('dialog.discard-changes-dialog');
const openBox = async () => { await page.locator('button[aria-label="Workout options"]:visible').first().click(); await wait(300); await page.getByRole('menuitem', { name: /Rename workout/ }).click(); await box.waitFor(); await wait(250); };
const ways = {
  'phone back': () => page.goBack({ waitUntil: 'commit' }).catch(() => {}), escape: () => page.keyboard.press('Escape'),
  x: () => box.locator('.popup-dialog-close').click(), beside: () => page.mouse.click(5, 5), cancel: () => box.getByRole('button', { name: 'Cancel' }).click(),
};
try {
  for (let i = 0; i < 6 && !(await page.locator('.movement-card:visible').count()); i += 1) { await page.locator('main button:visible').filter({ hasText: /^\W*(Start workout|Resume)\b/ }).first().click({ timeout: 4000 }).catch(() => {}); await wait(1500); }
  await ready(page, 1500);
  for (const [name, leave] of Object.entries(ways)) {
    await openBox(); await leave(); await wait(500); say(name, 'untouched: asked', await question.count(), 'open', await box.count());
    await openBox(); const was = await field.inputValue(); await field.fill(typed + ' ' + name); await leave(); await wait(500);
    say(name, 'typed: asked', await question.count(), 'open', await box.count());
    if (name === 'phone back') await page.screenshot({ path: `/tmp/relay-review/media/unsaved/logger-workout-name-back-${state}${scheme === 'dark' ? '-dark' : ''}-${device}.png` });
    if (await question.count()) {
      await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await wait(400); say(name, 'back on the question keeps', JSON.stringify(await field.inputValue()), 'asked', await question.count());
      await leave(); await wait(300); await question.getByRole('button', { name: 'Keep editing' }).click(); await wait(300); say(name, 'keep', JSON.stringify(await field.inputValue()));
      await leave(); await wait(300); await question.getByRole('button', { name: 'Discard', exact: true }).click(); await wait(500); say(name, 'discard: open', await box.count(), await page.evaluate(() => location.hash));
    }
    await openBox(); say(name, 'then holds', JSON.stringify(await field.inputValue()), 'was', JSON.stringify(was)); await ways.cancel(); await wait(300);
  }
  await openBox(); await field.fill(typed); await box.getByRole('button', { name: 'Save name' }).click(); await wait(500); say('save: open', await box.count(), 'asked', await question.count(), await page.getByRole('heading', { name: typed }).count());
} catch (e) { say('FAILED', e.message.split('\n')[0], e.stack.match(/name.mjs:\d+/g)); }
say('problems', JSON.stringify(s.problems)); await s.close();
