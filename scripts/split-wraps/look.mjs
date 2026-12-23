// node look.mjs <port> <tag> <account> <scheme> <text%> <widths> : the split editor at each width
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from '../unsaved/ready.mjs';
const [port, tag, account, scheme, text, widths] = process.argv.slice(2);
const out = '/tmp/relay-review/split-wraps';
const s = await open({ port, account, device: '390x844', context: { colorScheme: scheme } });
const { page } = s;
await ready(page);
if (text !== '100') await page.addStyleTag({ content: `:root{font-size:${text}%!important}` });
await page.locator('.app-tab').first().click();
await page.getByRole('button', { name: /^Edit split$/ }).first().click();
const editor = page.locator('dialog.routine-editor-screen');
await editor.waitFor(); await page.waitForTimeout(900);
for (const w of widths.split(',')) {
  await page.setViewportSize({ width: Number(w), height: 1500 });
  await page.waitForTimeout(350);
  await page.locator('.routine-cycle-heading').evaluate((e) => e.scrollIntoView({ block: 'start' }));
  const facts = await page.evaluate(() => {
    const d = document.querySelector('dialog.routine-editor-screen');
    const r = (q) => { const e = d.querySelector(q)?.getBoundingClientRect(); return e && [Math.round(e.width), Math.round(e.height), Math.round(e.right)]; };
    return { scroll: [d.scrollWidth, d.clientWidth], name: r('.routine-day.is-open .routine-exercise-card-name'), card: r('.routine-day.is-open .routine-exercise-card'), type: r('.routine-day.is-open .routine-day-type'), small: [...d.querySelectorAll('.routine-day.is-open .routine-exercise-main small')].map((e) => Math.round(e.getBoundingClientRect().height)) };
  });
  console.log(tag, account, w, JSON.stringify(facts));
  await page.screenshot({ path: `${out}/look-${tag}-${account.slice(7)}-${scheme}-${text}-${w}.png` });
}
console.log('problems', JSON.stringify(s.problems));
await s.close();
