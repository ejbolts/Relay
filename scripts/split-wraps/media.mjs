// node media.mjs <port> <before|after> <device> <account> [scheme] : pictures of the touched places, and a press on every moved button
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from '../unsaved/ready.mjs';
const [port, state, device, account, scheme = 'light'] = process.argv.slice(2);
const dark = scheme === 'dark' ? '-dark' : '';
const who = account === 'sample-regular' ? '' : `-${account.slice(7)}`;
const dir = '/tmp/relay-review/media/split-wraps';
const s = await open({ port, account, device, context: { colorScheme: scheme } });
const { page } = s;
const say = (...a) => console.log(device, state, account, scheme, ...a);
const wait = (ms) => page.waitForTimeout(ms);
const shot = (name) => page.screenshot({ path: `${dir}/${name}-${state}${dark}${who}-${device}.png` });
await ready(page);
const ed = page.locator('dialog.routine-editor-screen');
const day = ed.locator('.routine-day.is-open');
const inside = (locator) => locator.evaluate((e) => { const r = e.getBoundingClientRect(); const c = e.closest('.routine-day')?.getBoundingClientRect() ?? { left: 0, right: innerWidth }; return [Math.round(r.width), Math.round(r.height), r.left >= c.left - 0.5 && r.right <= Math.min(c.right, innerWidth) + 0.5 ? 'inside' : 'CUT OFF']; });
const step = async (name, run) => { try { say(name, JSON.stringify(await run()) ?? ''); } catch (e) { say(name, 'FAILED', e.message.split('\n')[0]); } };
try {
  await page.locator('.app-tab').first().click();
  await page.getByRole('button', { name: /^Edit split$/ }).first().click();
  await ed.waitFor(); await wait(900);
  await ed.locator('.routine-cycle-heading').evaluate((e) => { const d = e.closest('dialog'); (d.scrollHeight > d.clientHeight ? d : document.scrollingElement).scrollBy(0, e.getBoundingClientRect().top - 90); });
  await wait(300);
  await shot('split-editor-day');
  say('sideways', await ed.evaluate((d) => [d.scrollWidth, d.clientWidth]));
  for (const [name, q] of Object.entries({ 'move later': '.routine-icon-button[aria-label$="later"]', 'remove day': '.routine-icon-button[aria-label^="Remove day"]', 'add type': '.routine-day-add-type', type: '.routine-day-type', '?': '.exercise-muscle-help-button', menu: '.routine-exercise-menu > summary', fewer: '.routine-stepper button >> nth=0', more: '.routine-stepper button >> nth=1', reps: '.routine-rep-range select' }))
    await step(name, () => inside(day.locator(q).first()));
  // The muscle credits popup and the ⋮ menu.
  await step('open ?', async () => { await day.locator('.exercise-muscle-help-button').first().click({ timeout: 4000 }); const d = page.locator('.exercise-muscle-dialog'); await d.waitFor({ timeout: 4000 }); await d.locator('button[aria-label^="Close"]').click(); await wait(400); return 'opened'; });
  await step('open menu', async () => { await day.locator('.routine-exercise-menu > summary').first().click({ timeout: 4000 }); await wait(250); await shot('split-editor-menu'); const side = await ed.evaluate((d) => [d.scrollWidth, d.clientWidth]); const m = await day.locator('.movement-overflow-menu').evaluate((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), innerWidth]; }); await day.getByText('Move later').click({ timeout: 4000 }); await wait(250); return { side, m, first: await day.locator('.routine-exercise-card-name').first().innerText() }; });
  await step('one more set', async () => { const o = day.locator('.routine-stepper output').first(); const a = await o.innerText(); await day.locator('.routine-stepper button').nth(1).click({ timeout: 4000 }); return [a, await o.innerText()]; });
  await step('pick another exercise', async () => { await day.locator('.routine-exercise-name').first().selectOption({ index: 5 }, { timeout: 4000 }); return day.locator('.routine-exercise-card-name').first().innerText(); });
  // The longest type, then a second and a third one.
  await step('longest type', async () => { const sel = day.locator('.routine-day-type').first(); const long = await sel.evaluate((e) => [...e.options].sort((a, b) => b.text.length - a.text.length)[0].value); await sel.selectOption(long); await wait(300); return [await sel.evaluate((e) => e.selectedOptions[0].text), await inside(sel), await inside(day.locator('.routine-day-add-type')), await inside(day.locator('.routine-icon-button[aria-label^="Remove day"]')), await ed.evaluate((d) => [d.scrollWidth, d.clientWidth])]; });
  await step('three types', async () => { await day.locator('.routine-day-add-type').click({ timeout: 4000 }); await wait(200); await day.locator('.routine-day-add-type').click({ timeout: 4000 }); await wait(300); await shot('split-editor-mixed-day'); return [await day.locator('.routine-day-type').count(), await inside(day.locator('.routine-day-extra-remove').last()), await ed.evaluate((d) => [d.scrollWidth, d.clientWidth])]; });
  await step('remove a type', async () => { await day.locator('.routine-day-extra-remove').last().click({ timeout: 4000 }); await wait(200); return day.locator('.routine-day-type').count(); });
  await step('move day', async () => { await day.locator('.routine-icon-button[aria-label$="later"]').first().click({ timeout: 4000 }); await wait(400); return day.locator('.routine-day-title strong').innerText(); });
  await step('volume sheet', async () => { await ed.locator('.split-volume-row').first().click({ timeout: 4000 }); await wait(700); await shot('split-volume-sheet'); return page.locator('.split-muscle-stepper button').first().evaluate((e) => [e.offsetWidth, e.offsetHeight]); });
  await page.reload(); await ready(page, 4000);
  // Settings.
  for (const [group, name] of [['Training', 'settings-training'], ['Data', 'settings-data']]) {
    await page.goto(`${s.base}/#settings`); await page.reload(); await page.locator('.settings-category-card').first().waitFor();
    await page.locator('.settings-category-card:visible').filter({ hasText: group }).first().click(); await wait(700);
    await page.evaluate((q) => { const e = [...document.querySelectorAll(q)].find((x) => x.offsetParent); if (e) scrollTo(0, e.getBoundingClientRect().top + scrollY - 90); }, group === 'Data' ? '.data-transfer-actions' : '.training-split-setting');
    if (group === 'Data') await page.evaluate(() => scrollBy(0, -260));
    await wait(300); await shot(name);
    say(name, 'sideways', await page.evaluate(() => [document.scrollingElement.scrollWidth, innerWidth]));
  }
} catch (e) { say('FAILED', e.message.split('\n')[0]); await page.screenshot({ path: `/tmp/relay-review/split-wraps/fail-${state}-${device}${who}.png` }); }
say('problems', JSON.stringify(s.problems));
await s.close();
