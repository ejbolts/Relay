// media.mjs: before/after pictures by real keys. Before: the first Tab stop and the calendar after the same keys.
import { open } from './tools/relay.mjs';
const out='/tmp/relay-review/media/calendar-keyboard';
for (const [device, scheme] of [['360x780','light'],['390x844','light'],['440x956','light'],['390x844','dark'],['1440x900','light']]) for (const [port, name] of [['8452','before'],['8451','after']]) {
  const { page, close, problems } = await open({ port, account:'sample-heavy', device, context:{ colorScheme: scheme, reducedMotion:'reduce' } });
  const k = async (key, w=150) => { await page.keyboard.press(key); await page.waitForTimeout(w); };
  const tag = `${name}-${device}${scheme==='dark'?'-dark':''}`;
  await page.waitForTimeout(900); for (let i=0;i<4 && await page.locator('dialog[open]').count();i++) await k('Escape',400);
  await page.evaluate(() => { const m=document.createElement('button'); document.body.prepend(m); m.focus(); m.remove(); }); await k('Tab',300);
  await page.screenshot({ path:`${out}/skip-${tag}.png` });
  await page.locator('.app-tab',{hasText:'Training'}).click(); await page.waitForTimeout(1500);
  await page.locator('.history-calendar-panel [data-date="2026-12-25"]').focus(); await k('ArrowUp',500); await k('ArrowLeft',500);
  await page.screenshot({ path:`${out}/calendar-${tag}.png` });
  console.log(tag, await page.evaluate(()=>document.activeElement.getAttribute('data-date')), problems.length); await close();
}
