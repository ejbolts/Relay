import { open } from './tools/relay.mjs';
const [port='8451', css=''] = process.argv.slice(2);
for (const scheme of ['dark','light']) {
const { page, close } = await open({ port, account:'sample-heavy', device:'390x844', context: { colorScheme: scheme } });
await page.evaluate(async()=>{ const s=await (await fetch('/api/settings')).json().catch(()=>null); window.__s=s; });
await page.locator('.app-tab',{hasText:'Training'}).click(); await page.waitForTimeout(1800);
if (css) await page.addStyleTag({ content: css });
const panel = page.locator('.history-calendar-panel .calendar-scroll');
// Friday 25 Dec moved to the first column, as on a Monday, and once without today's ring.
await page.locator('.history-calendar-panel [data-date="2026-12-25"]').focus(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowRight');
await panel.screenshot({ path: `px/ring-a-${scheme}.png` });
await page.evaluate(()=>{ const p=document.querySelector('.history-calendar-panel'); const t=p.querySelector('[data-date="2026-12-25"]'); t.classList.remove('today-ringed','scheduled'); t.querySelector('.calendar-today-ring')?.remove(); const m=p.querySelector('[data-date="2026-12-21"]'); const n=m.nextSibling; t.parentNode.insertBefore(t,m); t.focus({preventScroll:true}); });
await page.keyboard.press('Shift');
await panel.screenshot({ path: `px/ring-b-${scheme}.png` });
await page.evaluate(()=>document.activeElement.blur()); await panel.screenshot({ path: `px/ring-c-${scheme}.png` });
await page.evaluate(()=>{ const t=document.querySelector('.history-calendar-panel [data-date="2026-11-30"]'); t.focus(); }); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300);
await panel.screenshot({ path: `px/ring-d-${scheme}.png` });
await close(); }
