// node sharing.mjs <port> <before|after> <device> [account] [scheme]
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from './ready.mjs';
const [port, state, device, account = 'sample-regular', scheme = 'light'] = process.argv.slice(2);
const media = '/tmp/relay-review/media/unsaved';
const tag = scheme === 'dark' ? '-dark' : '';
const extra = account === 'sample-regular' ? '' : `-${account.slice(7)}`;
const s = await open({ port, account, device, context: { colorScheme: scheme } });
const { page } = s;
await ready(page);
const say = (...a) => console.log(device, state, account, ...a);
const wait = (ms) => page.waitForTimeout(ms);
const checked = () => page.locator('.sharing-visibility input:checked').getAttribute('value');
const line = async () => ((await page.locator('.sharing-unchanged').count()) ? page.locator('.sharing-unchanged').innerText() : '-');
try {
  await page.goto(`${s.base}/#settings`); await page.reload(); await page.locator('.settings-category-card').first().waitFor();
  const openPage = async () => {
    await page.locator('.settings-category-card:visible').filter({ hasText: 'Account' }).click();
    await page.locator('.sharing-visibility').waitFor(); await wait(400);
  };
  await openPage();
  const saved = await checked();
  const next = saved === 'private' ? 'public' : 'private';
  say('saved', saved, 'badge', await page.locator('.sharing-state').innerText());
  await page.locator(`.sharing-visibility input[value="${next}"]`).check();
  await wait(300);
  await page.locator('.sharing-start').scrollIntoViewIfNeeded();
  await page.evaluate(() => { const e = document.querySelector('.profile-sharing'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 90); });
  await wait(300);
  await page.screenshot({ path: `${media}/settings-sharing-choice-waits-${state}${tag}${extra}-${device}.png` });
  say('chosen', await checked(), 'line:', await line());
  // Back to the settings list and in again.
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator('.overlay-header-back:visible, .settings-back:visible').first().click(); await wait(500);
  if (!(await page.locator('.settings-category-card:visible').count())) { await page.goto(`${s.base}/#settings`); await wait(500); }
  await openPage();
  say('after leaving', await checked(), 'line:', await line(), 'button', await page.locator('.sharing-start').count());
  await page.evaluate(() => { const e = document.querySelector('.profile-sharing'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 90); });
  await wait(300);
  await page.screenshot({ path: `${media}/settings-sharing-after-leaving-${state}${tag}${extra}-${device}.png` });
  if (state === 'after') {
    await page.locator(`.sharing-visibility input[value="followers"]`).check(); await wait(200);
    say('line for', saved, await line());
    await page.locator('.sharing-start').click(); await wait(900);
    say('confirmed', await checked(), 'badge', await page.locator('.sharing-state').innerText(), 'line:', await line());
    await page.locator(`.sharing-visibility input[value="public"]`).check(); await wait(200);
    say('line for followers:', await line());
    await page.locator('.sharing-start').click(); await wait(900);
  }
} catch (e) { say('FAILED', e.message.split('\n')[0]); await page.screenshot({ path: `/tmp/relay-review/unsaved/fail-sharing-${state}-${device}.png` }); }
say('problems', JSON.stringify(s.problems));
await s.close();
