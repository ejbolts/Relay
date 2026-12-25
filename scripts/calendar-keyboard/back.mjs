// back.mjs <port>: the browser's Back button after reaching each state with real keys or clicks.
import { open } from './tools/relay.mjs';
const [port, device='1440x900'] = process.argv.slice(2);
const { page, close, problems } = await open({ port, account:'sample-heavy', device });
const st = async () => page.url().startsWith('about') ? '(left the app)' : page.evaluate(() => { const a=document.activeElement; const v=[...document.querySelectorAll('main > .cached-tab-panel')].find(p=>!p.hidden); return JSON.stringify({ hash: location.hash, tab: document.querySelector('.app-tab.active')?.textContent, dialog: document.querySelector('dialog[open] h2')?.textContent ?? null, focus: (a===document.body?'(page)':(a.dataset.date ?? (a.getAttribute('aria-label')||a.textContent.trim()).slice(0,30))), hidden: !!a.closest('[hidden]'), entries: history.length }); });
const say = async (l) => console.log(l.padEnd(44), await st());
const back = async (l) => { await page.goBack({ waitUntil:'commit' }).catch(e=>console.log('  goBack', e.message.slice(0,60))); await page.waitForTimeout(900); await say(l); };
const k = async (key, wait=0) => { await page.keyboard.press(key); if (wait) await page.waitForTimeout(wait); };
await page.waitForTimeout(1200); await say('start');
// A step to come back to: Settings opens on top of Home with a key, then Training.
const deep = async () => { await page.locator('.app-tab',{hasText:'Home'}).focus(); await k('Enter',900); await page.getByRole('button',{name:'Settings'}).first().focus(); await k('Enter',1100); await page.locator('.app-tab',{hasText:'Training'}).focus(); await k('Enter',1400); };
await deep(); await say('Training, by key');
const cal = page.locator('.history-calendar-panel');
await cal.locator('[data-date="2026-12-25"]').focus(); await k(port==='8451'||process.argv[4]==='keys'?'ArrowLeft':'Shift+Tab',300); await say('one day back in the calendar');
await k('Enter',900); await say('day opened with Enter'); await back('  Back 1'); await back('  Back 2');
// The same with a click.
await deep(); await say('Training again');
await cal.locator('[data-date="2026-12-23"]').click(); await page.waitForTimeout(900); await say('day opened with a click'); await back('  Back 1');
await deep(); await say('Training again');
// Several months back, then Back: arrow keys must not have added steps.
if (await page.locator('.skip-link').count()) {
  await cal.locator('[data-date="2026-12-25"]').focus(); await k('PageUp'); await k('PageUp'); await k('PageUp',500); await say('three months back by key'); await back('  Back 1'); await deep();
  await page.locator('.app-tab',{hasText:'Social'}).focus(); await k('Enter',1200); await say('Social'); await page.locator('.skip-link').focus(); await k('Enter',300); await say('Social, Skip to content'); await k('Tab',200); await say('  Tab'); await back('  Back 1'); await page.goForward().catch(()=>{}); await page.waitForTimeout(900); await say('  Forward');
  await page.locator('.app-tab',{hasText:'Home'}).focus(); await k('Enter',900); await page.getByRole('button',{name:'Settings'}).first().focus(); await k('Enter',1200); await page.locator('.skip-link').focus(); await k('Enter',300); await say('Settings, Skip to content'); await back('  Back 1');
}
console.log('problems', problems); await close();
