// node both.mjs <port> <device> : A9's question together with A4's Back over menus (the throw-away merge)
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from './ready.mjs';
const [port, device] = process.argv.slice(2);
const s = await open({ port, account: 'sample-regular', device });
const { page } = s;
await ready(page);
const wait = (ms) => page.waitForTimeout(ms);
const here = () => page.evaluate(() => location.hash);
const back = async () => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await wait(600); };
const question = page.locator('dialog.discard-changes-dialog');
const editor = page.locator('dialog.routine-editor-screen');
const say = async (what, extra = '') => console.log(device, what, '| menu', await page.locator('.movement-overflow-menu:visible').count(), 'search', await page.locator('.routine-exercise-search:visible').count(), 'question', await question.count(), 'editor', await editor.count(), 'note', await page.locator('dialog.movement-note-dialog').count(), await here(), extra);
try {
  await page.locator('.app-tab').first().click();
  await page.getByRole('button', { name: /^Edit split$/ }).first().click();
  await editor.waitFor(); await wait(700);
  const day = editor.locator('.routine-day.is-open');
  await day.locator('.routine-exercise-menu > summary').first().click(); await wait(200); await say('split unchanged, menu open');
  await back(); await say('  Back');
  await day.locator('.routine-stepper button').nth(1).click();
  await day.locator('.routine-exercise-menu > summary').first().click(); await wait(200); await say('split changed, menu open');
  await back(); await say('  Back: only the menu closes');
  await back(); await say('  Back: asks');
  await back(); await say('  Back on the question: keeps');
  await day.locator('button.routine-add-exercise').click(); await wait(300); await say('split changed, search open');
  await back(); await say('  Back: only the search closes');
  await back(); await say('  Back: asks');
  await question.getByRole('button', { name: 'Keep editing' }).click(); await wait(300); await say('  Keep editing', 'sets ' + (await day.locator('.routine-stepper output').first().innerText()));
  await back(); await question.getByRole('button', { name: 'Discard', exact: true }).click(); await wait(900); await say('  Back, Discard: leaves');
  for (let i = 0; i < 6 && !(await page.locator('.movement-card:visible').count()); i += 1) { await page.locator('main button:visible, .content-page button:visible').filter({ hasText: /^\W*(Start workout|Resume)\b/ }).first().click({ timeout: 4000 }).catch(() => {}); await wait(1500); }
  await page.locator('.movement-card:visible').first().waitFor(); await wait(900); await ready(page, 1500); await say('workout open');
  await page.locator('.movement-overflow > summary:visible').first().click(); await wait(250); await say('workout menu open');
  await back(); await say('  Back: only the menu closes');
  await page.locator('.movement-overflow > summary:visible').first().click(); await wait(250);
  await page.getByRole('button', { name: /^(Add|Edit) note$/ }).first().click(); await wait(300);
  await page.locator('.movement-note-dialog textarea').fill('Typed'); await back(); await say('note typed, Back: asks');
  await back(); await say('  Back on the question: keeps', await page.locator('.movement-note-dialog textarea').inputValue());
  await back(); await question.getByRole('button', { name: 'Discard', exact: true }).click(); await wait(500); await say('  Back, Discard: note closed, workout still open');
  await back(); await say('  Back: leaves the workout');
} catch (e) { console.log('FAILED', e.message.split('\n')[0]); await page.screenshot({ path: `/tmp/relay-review/unsaved/fail-both-${device}.png` }); }
console.log('problems', JSON.stringify(s.problems));
await s.close();
