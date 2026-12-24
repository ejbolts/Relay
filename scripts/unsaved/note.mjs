// node note.mjs <port> <before|after> <device> [scheme] [account] : text typed in the logger's exercise note, and every way out
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from './ready.mjs';
const [port, state, device, scheme = 'light', account = 'sample-regular'] = process.argv.slice(2);
const media = '/tmp/relay-review/media/unsaved';
const tag = (scheme === 'dark' ? '-dark' : '') + (account === 'sample-regular' ? '' : `-${account.slice(7)}`);
const s = await open({ port, account, device, context: { colorScheme: scheme } });
const { page } = s;
await ready(page);
const say = (...a) => console.log(device, state, account, scheme, ...a);
const wait = (ms) => page.waitForTimeout(ms);
const note = page.locator('dialog.movement-note-dialog');
const question = page.locator('dialog.discard-changes-dialog');
const field = note.locator('textarea');
const openNote = async () => {
  await page.locator('.movement-overflow > summary:visible').first().click(); await wait(250);
  await page.getByRole('button', { name: /^(Add|Edit) note$/ }).first().click();
  await note.waitFor(); await wait(250);
};
const ways = {
  'phone back': () => page.goBack({ waitUntil: 'commit' }).catch(() => {}),
  escape: () => page.keyboard.press('Escape'),
  x: () => note.locator('.popup-dialog-close').click(),
  beside: () => page.mouse.click(5, 5),
  cancel: () => note.getByRole('button', { name: 'Cancel' }).click(),
};
const here = () => page.evaluate(() => location.hash);
try {
  if (!(await page.locator('.movement-card:visible').count())) {
    for (let i = 0; i < 6 && !(await page.locator('.movement-card:visible').count()); i += 1) { await page.locator('main button:visible, .content-page button:visible').filter({ hasText: /^\W*(Start workout|Resume)\b/ }).first().click({ timeout: 4000 }).catch(() => {}); await wait(1500); }
    await page.locator('.movement-card:visible').first().waitFor(); await wait(900); await ready(page, 1500);
  }
  for (const [name, leave] of Object.entries(ways)) {
    await openNote();
    await leave(); await wait(500);
    say(name, 'untouched: asked', await question.count(), 'note open', await note.count(), await here());
    if (await note.count()) await ways.cancel();
    await openNote();
    await field.fill('Left shoulder clicks on the last reps'); await wait(150);
    await leave(); await wait(500);
    say(name, 'typed: asked', await question.count(), 'note open', await note.count(), await here());
    if (name === 'phone back') await page.screenshot({ path: `${media}/logger-exercise-note-back-${state}${tag}-${device}.png` });
    if (await question.count()) {
      await question.getByRole('button', { name: 'Keep editing' }).click(); await wait(300);
      say(name, 'keep:', JSON.stringify(await field.inputValue()), 'focus in field', await field.evaluate((e) => e === document.activeElement));
      await leave(); await wait(400);
      await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await wait(400);
      say(name, 'back on the question: asked', await question.count(), 'note', await note.count(), JSON.stringify(await field.inputValue()), await here());
      await leave(); await wait(400);
      await question.getByRole('button', { name: 'Discard', exact: true }).click(); await wait(500);
      say(name, 'discard: note', await note.count(), 'asked', await question.count(), await here(), 'logger', await page.locator('.movement-card:visible').count() > 0);
    }
    await openNote(); say(name, 'then holds', JSON.stringify(await field.inputValue())); await ways.cancel(); await wait(200);
    if (await question.count()) await question.getByRole('button', { name: 'Discard', exact: true }).click();
  }
  await openNote(); await field.fill('  Saved note  '); await note.getByRole('button', { name: 'Save note' }).click(); await wait(400);
  say('save: note', await note.count(), 'asked', await question.count(), 'line', await page.locator('.movement-note-line').first().innerText());
  await openNote(); await field.fill('Saved note '); await ways.escape(); await wait(400);
  say('only a space added: asked', await question.count(), 'note', await note.count());
} catch (e) { say('FAILED', e.message.split('\n')[0]); await page.screenshot({ path: `/tmp/relay-review/unsaved/fail-note-${state}-${device}.png` }); }
say('problems', JSON.stringify(s.problems));
await s.close();
