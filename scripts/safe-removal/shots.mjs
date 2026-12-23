// Screens for before/after. node shots.mjs <port> <before|after> <WxH,...> [account] [dark|light] [outDir]
import { go, logger, cards, draft, brief, menu, tick, group, finish, press, clearDialogs, holdToast } from './lib.mjs';
import { reset } from './reset.mjs';
const [port, tag, sizes, account = 'sample-regular', scheme = 'light', out = '/tmp/relay-review/media/safe-removal'] = process.argv.slice(2);
const wide = () => document.scrollingElement.scrollWidth - innerWidth;
for (const device of sizes.split(',')) {
  await reset(+port, account);
  const r = await go({ port: +port, account, device, context: { colorScheme: scheme } }); const { page } = r;
  const shot = (screen, state) => page.screenshot({ path: `${out}/${screen}-${state}-${tag}${scheme === 'dark' ? '-dark' : ''}-${device}.png` });
  await logger(page);
  await group(page, 0, [0]);
  await tick(page, 0, 0); await tick(page, 0, 1);
  await clearDialogs(page, 300);
  await page.waitForTimeout(300);
  // Remove exercise 1, which has ticked sets.
  await menu(page, 0, 'Remove exercise'); await page.waitForTimeout(500);
  const q = page.locator('dialog[open]');
  if (await q.count()) {
    await shot('logger', 'remove-question');
    console.log(device, 'question', (await q.last().innerText()).replace(/\n+/g, ' | '), await q.last().evaluate((d) => { const h = d.querySelector('h2'); const b = [...d.querySelectorAll('footer button')].map((x) => x.getBoundingClientRect()); return { box: d.getBoundingClientRect().toJSON(), titleLines: Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)), buttons: b.map((x) => [Math.round(x.width), Math.round(x.height)]), focus: document.activeElement.textContent }; }).then(JSON.stringify));
    await press(page, q.last().locator('button', { hasText: /^Remove$/ }));
  }
  const said = tag === 'before' ? 'none on the base' : await holdToast(page);
  await page.waitForTimeout(700);
  await shot('logger', 'removed');
  console.log(device, 'toast', said, 'card 1:', (await cards(page).nth(0).innerText()).split('\n').slice(0, 6).join(' / '), 'overflow', await page.evaluate(wide));
  const undo = page.locator('.toast button', { hasText: 'Undo' });
  if (await undo.count()) {
    await tick(page, 0, 0);
    const still = await undo.count();
    if (still) await press(page, undo, 1500);
    console.log(device, 'undone', brief(await draft(page)), 'undo still there', still);
    await shot('logger', 'undone');
  }
  console.log(device, 'problems', r.problems.slice(0, 4));
  await r.close();
}
