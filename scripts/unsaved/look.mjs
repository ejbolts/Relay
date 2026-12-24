// node look.mjs <port> <account> <scheme> : both questions and the sharing line at every size, measured and photographed
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from './ready.mjs';
const [port, account, scheme] = process.argv.slice(2);
const sizes = ['320x568', '344x882', '375x667', '384x832', '393x852', '402x874', '412x915', '466x678', '669x951', '690x829', ...Array.from({ length: 13 }, (_, i) => `${320 + i * 10}x780`)];
const s = await open({ port, account, device: '390x844', context: { colorScheme: scheme } });
const { page } = s;
await ready(page);
const wait = (ms) => page.waitForTimeout(ms);
const question = page.locator('dialog.discard-changes-dialog');
const editor = page.locator('dialog.routine-editor-screen');
const bad = [];
async function each(name, look) {
  for (const size of sizes) {
    const [width, height] = size.split('x').map(Number);
    await page.setViewportSize({ width, height }); await wait(250);
    const r = await page.evaluate(look);
    const wrong = r.wide > 0 || r.items.some((i) => i.left < 0 || i.right > width + 0.5 || i.clipped || (i.button && (i.w < 44 || i.h < 44)));
    if (wrong) bad.push([name, size, r]);
    console.log(account, scheme, name, size, wrong ? 'WRONG' : 'ok', 'lines', r.items.map((i) => i.lines).join('/'));
    if (['320x568', '690x829'].includes(size)) await page.screenshot({ path: `/tmp/relay-review/unsaved/look-${name}-${account.slice(7)}-${scheme}-${size}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 }); await wait(250);
}
const measure = `(root, rows) => { const items = [...document.querySelector(root).querySelectorAll(rows)].map((e) => { const r = e.getBoundingClientRect(); const range = document.createRange(); range.selectNodeContents(e); return { text: e.textContent.slice(0, 50), left: r.left, right: r.right, w: Math.round(r.width), h: Math.round(r.height), button: e.tagName === 'BUTTON', clipped: e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline', lines: new Set([...range.getClientRects()].map((q) => Math.round(q.top))).size }; }); return { wide: Math.max(0, document.documentElement.scrollWidth - innerWidth), items }; }`;
const ask = `(${measure})('dialog.discard-changes-dialog', 'h2, p, button')`;
try {
  await page.locator('.app-tab').first().click();
  await page.getByRole('button', { name: 'Edit split' }).first().click(); await editor.waitFor(); await wait(600);
  await editor.locator('.routine-day.is-open .routine-stepper button').nth(1).click(); await page.keyboard.press('Escape'); await question.waitFor();
  await each('split-question', ask);
  await question.getByRole('button', { name: 'Discard', exact: true }).click(); await wait(900);
  for (let i = 0; i < 6 && !(await page.locator('.movement-card:visible').count()); i += 1) { await page.locator('main button:visible').filter({ hasText: /^\W*(Start workout|Resume)\b/ }).first().click({ timeout: 4000 }).catch(() => {}); await wait(1500); }
  await ready(page, 1500);
  await page.locator('.movement-overflow > summary:visible').first().click(); await wait(250);
  await page.getByRole('button', { name: /^(Add|Edit) note$/ }).first().click(); await wait(300);
  await page.locator('.movement-note-dialog textarea').fill('Typed ' + Date.now()); await page.keyboard.press('Escape'); await question.waitFor();
  await each('note-question', ask);
  await question.getByRole('button', { name: 'Keep editing' }).click(); await wait(300);
  await each('note-dialog', `(${measure})('dialog.movement-note-dialog', 'h2, button')`);
} catch (e) { console.log('FAILED', e.message.split('\n')[0], e.stack.match(/look.mjs:\d+/g)); await page.screenshot({ path: '/tmp/relay-review/unsaved/fail-look.png' }); }
console.log('WRONG', JSON.stringify(bad, null, 1).slice(0, 3000)); console.log('problems', JSON.stringify(s.problems));
await s.close();
