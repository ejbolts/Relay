// split.mjs: the split preview before and after, and moved over by keyboard after.
import { open } from './tools/relay.mjs';
import { writeFileSync } from 'node:fs';
const list=[];
for (const [device, scheme] of [['360x780','light'],['390x844','dark'],['440x956','light']]) { const pair=[];
 for (const [port,tag] of [['8452','before'],['8451','after']]) {
  const { page, close, problems } = await open({ port, account:'sample-heavy', device, context:{ colorScheme: scheme, reducedMotion:'reduce' } });
  await page.getByRole('button',{name:'Settings'}).first().click(); await page.waitForTimeout(700);
  const g = page.locator('main button:visible',{hasText:/^Training/}).first(); if (await g.count()) await g.click(); await page.waitForTimeout(1200);
  await page.locator('main button:visible',{hasText:/^Your split/}).first().click(); await page.waitForTimeout(1200); for (let i=0;i<3 && await page.locator('dialog[open]').count();i++){ await page.keyboard.press('Escape'); await page.waitForTimeout(500);}
  const two = page.getByRole('button',{name:'Two-month calendar'}); if (!(await two.count())) { console.log('no toggle', (await page.locator('main').innerText()).slice(0,300)); await close(); continue; }
  await two.first().click(); await page.waitForTimeout(700);
  const cal = page.locator('.calendar-panel:has(.calendar-preview)').first(); const f=`px/split-preview-${scheme}-${device}-${tag}.png`; await cal.screenshot({ path:f, animations:'disabled' }); pair.push(f);
  if (tag==='after') { const say=()=>page.evaluate(()=>document.activeElement.getAttribute('aria-label')); await two.first().focus(); await page.keyboard.press('Tab'); console.log(device, 'Tab:', await say()); for (const k of ['ArrowRight','PageDown','End','PageUp']) { await page.keyboard.press(k); console.log('  ',k, await say()); } await page.keyboard.press('Enter'); await page.waitForTimeout(300); console.log('   Enter opens', await page.locator('dialog[open]').count(), 'problems', problems.length); await cal.screenshot({path:`px/keys-split-${scheme}-${device}.png`}); await page.keyboard.press('Tab'); console.log('   Tab out:', await page.evaluate(()=>document.activeElement.textContent.slice(0,40))); }
  await close(); }
 list.push(pair); }
writeFileSync('px/list-split.json', JSON.stringify(list));
