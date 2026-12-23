// Dialog and toast at every size, by resizing one page. node sweep.mjs <port> <account> [scheme]
import { go, logger, cards, menu, tick, press, holdToast } from './lib.mjs';
import { reset } from './reset.mjs';
const [port, account, scheme = 'light', match = ''] = process.argv.slice(2);
const tagged = match ? `${account}-${match.slice(0, 8)}` : account;
const sizes = ['320x568', '344x882', '360x780', '375x667', '384x832', '390x844', '393x852', '402x874', '412x915', '440x956', '466x678', '669x951', '690x829', '1440x900', ...Array.from({ length: 13 }, (_, i) => `${320 + 10 * i}x844`)];
if (account !== 'sample-edge') await reset(+port, account);
const r = await go({ port: +port, account, device: '390x844', context: { colorScheme: scheme } }); const { page } = r;
await logger(page);
const names = await cards(page).locator('.movement-history-link').allInnerTexts(); const at = Math.max(0, names.findIndex((n) => n.includes(match))); console.log('removing', names[at], 'of', names.length);
if (!(await cards(page).nth(at).locator('.row-complete-button.done').count())) await tick(page, at, 0);
const look = (sel) => page.evaluate((sel) => {
  const box = document.querySelector(sel); const b = box?.getBoundingClientRect();
  const lines = (e) => { const g = document.createRange(); g.selectNodeContents(e); return new Set([...g.getClientRects()].map((q) => Math.round(q.top / 4))).size; };
  return { box: b && [b.left, b.top, b.width, b.height].map(Math.round), text: [...(box?.querySelectorAll('h2, p, button') ?? [])].map((e) => { const q = e.getBoundingClientRect(); return `${(e.textContent.trim() || e.ariaLabel).slice(0, 18)}:${lines(e)}l ${Math.round(q.width)}x${Math.round(q.height)}`; }), sideways: document.scrollingElement.scrollWidth - innerWidth, out: b && (b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight) };
}, sel);
const all = async (sel, name) => { for (const s of sizes) { const [width, height] = s.split('x').map(Number); await page.setViewportSize({ width, height }); await page.waitForTimeout(250); const l = await look(sel); console.log(name, s, JSON.stringify(l)); if (['320x568', '344x882', '466x678', '690x829', '1440x900'].includes(s)) await page.screenshot({ path: `sweep/${name}-${tagged}-${scheme}-${s}.png` }); } };
await menu(page, at, 'Remove exercise'); await page.locator('dialog[open]').last().waitFor();
await all('dialog[open]', 'question');
await page.setViewportSize({ width: 390, height: 844 });
await press(page, page.locator('dialog[open] button', { hasText: /^Remove$/ })); console.log(await holdToast(page));
// Focus keeps it on screen while the page changes size.
await page.locator('.toast .toast-close').focus();
await all('.toast', 'toast');
await press(page, page.locator('.toast button', { hasText: 'Undo' }));
await page.waitForTimeout(6000); const live = await (await r.context.request.get(`${r.base}/api/active-workout`)).json(); console.log('server has', live.draft.movements.length, 'of', names.length);
console.log('after undo', await cards(page).count(), r.problems); await r.close();
