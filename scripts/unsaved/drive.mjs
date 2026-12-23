// node drive.mjs <port> <before|after> <device> [account] [scheme]
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from './ready.mjs';
const [port, state, device, account = 'sample-regular', scheme = 'light'] = process.argv.slice(2);
const out = '/tmp/relay-review/unsaved';
const media = '/tmp/relay-review/media/unsaved';
const tag = scheme === 'dark' ? '-dark' : '';
const extra = account === 'sample-regular' ? '' : `-${account.slice(7)}`;
const s = await open({ port, account, device, context: { colorScheme: scheme } });
const { page } = s;
await ready(page);
const say = (...a) => console.log(device, state, account, ...a);
const editor = page.locator('dialog.routine-editor-screen');
const question = page.locator('dialog.discard-changes-dialog');
const wait = (ms) => page.waitForTimeout(ms);
const sets = () => editor.locator('.routine-day.is-open .routine-stepper output').first().innerText();
async function openEditor() {
  await page.locator('.app-tab').first().click();
  await page.getByRole('button', { name: 'Edit split' }).first().click();
  await editor.waitFor();
  await wait(500);
}
const ways = {
  arrow: () => editor.locator('.popup-dialog-back').click(),
  escape: () => page.keyboard.press('Escape'),
  'phone back': () => page.goBack({ waitUntil: 'commit' }).catch(() => {}),
  'all splits': () => editor.locator('.split-editor-all').click(),
};
try {
  for (const [name, leave] of Object.entries(ways)) {
    await openEditor();
    await leave();
    await wait(1200);
    say(name, 'unchanged:', 'asked', await question.count(), 'editor open', await editor.count(), await page.evaluate(() => location.hash));
    if (await editor.count()) { await ways.arrow(); await wait(500); }
    if (name === 'all splits') { await page.goBack({ waitUntil: 'commit' }); await wait(1200); }
    await openEditor();
    const before = await sets();
    await editor.locator('.routine-day.is-open .routine-stepper button').nth(1).click();
    await wait(200);
    const changed = await sets();
    if (name === 'arrow') await page.screenshot({ path: `${out}/editor-${state}-${device}${tag}${extra}.png` });
    await leave();
    await wait(900);
    const asked = await question.count();
    say(name, `changed ${before}->${changed}:`, 'asked', asked, 'editor open', await editor.count(), await page.evaluate(() => location.hash));
    if (name === 'arrow')
      await page.screenshot({ path: `${media}/split-leave-with-changes-${state}${tag}${extra}-${device}.png` });
    if (asked) {
      // Keep editing, by the button, then by phone Back on the question.
      await question.getByRole('button', { name: 'Keep editing' }).click();
      await wait(400);
      say(name, 'keep: sets', await sets(), 'asked', await question.count());
      await leave(); await wait(500);
      await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await wait(500);
      say(name, 'back on question: sets', await sets(), 'asked', await question.count(), await page.evaluate(() => location.hash));
      await leave(); await wait(500);
      await question.getByRole('button', { name: 'Discard', exact: true }).click();
      await wait(1200);
      say(name, 'discard: editor', await editor.count(), 'asked', await question.count(), await page.evaluate(() => location.hash));
    }
    if (await page.evaluate(() => location.hash) === '#split') { await page.goBack({ waitUntil: 'commit' }); await wait(1200); }
    say('now at', await page.evaluate(() => location.hash));
  }
  // The changes really were dropped, and nothing was saved.
  await openEditor();
  say('after discards sets', await sets());
  await ways.arrow(); await wait(500);
} catch (e) { say('FAILED', e.message.split('\n')[0]); await page.screenshot({ path: `${out}/fail-${state}-${device}.png` }); }
say('problems', JSON.stringify(s.problems));
await s.close();
