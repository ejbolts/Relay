// px.mjs <scheme> <width,...> [account]: the same screens on the build before (8452) and after (8451), pixel by pixel.
import { open } from './tools/relay.mjs';
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const [scheme='dark', sizes='360x780,390x844,440x956', account='sample-heavy'] = process.argv.slice(2);
async function shots(port, device, tag) {
  const { page, close, problems } = await open({ port, account, device, context: { colorScheme: scheme, reducedMotion: 'reduce' } });
  const out = {};
  const take = async (name, target) => { await page.waitForTimeout(700); const f=`px/${name}-${scheme}-${device}-${tag}.png`; const b = await (target??page).screenshot({ path: f, animations: 'disabled' }); out[name]=f; };
  const esc = async () => { for (let i=0;i<4 && await page.locator('dialog[open]').count();i++){ await page.keyboard.press('Escape'); await page.waitForTimeout(400);} };
  await page.waitForTimeout(1500); await esc();
  await take('home-top');
  const strip = page.locator('.week-strip:visible').first(); await strip.scrollIntoViewIfNeeded(); await take('home-strip', page.locator('section:has(> * .week-strip), .pulse-card:has(.week-strip)').first());
  await page.getByRole('button',{name:'Show calendar'}).click(); await page.waitForTimeout(1200);
  await take('home-calendar', page.locator('.calendar-panel:visible').first());
  await page.locator('.app-tab',{hasText:'Training'}).click(); await page.waitForTimeout(2000); await esc();
  await take('training-top');
  await take('training-calendar', page.locator('.history-calendar-panel'));
  // two months back by touch-like scrolling
  await page.locator('.history-calendar-panel .calendar-scroll').evaluate((el)=>{ el.scrollLeft -= 2*el.clientWidth; }); await page.waitForTimeout(1500);
  await take('training-calendar-back', page.locator('.history-calendar-panel'));
  // a day opened by a tap, and closed again
  const day = page.locator('.history-calendar-panel .calendar-day.trained:visible').nth(3); 
  await page.locator('.history-calendar-panel .calendar-scroll').evaluate((el)=>{ el.scrollLeft = el.scrollWidth; }); await page.waitForTimeout(900);
  await page.locator('.history-calendar-panel .calendar-month').last().locator('.calendar-day.trained').first().tap(); await take('day-open');
  await page.locator('dialog[open] .popup-dialog-close').tap(); await page.waitForTimeout(500); await take('day-closed', page.locator('.history-calendar-panel'));
  await page.locator('.app-tab',{hasText:'Social'}).click(); await page.waitForTimeout(1500); await esc(); await page.locator('button:visible',{hasText:/^Friends/}).first().click(); await page.waitForTimeout(900);
  const friend = page.locator('.friend-open:visible').first(); 
  if (await friend.count()) { await friend.click(); await page.waitForTimeout(2200); const panel = page.locator('.cached-tab-panel:not([hidden]) .calendar-panel:visible').first(); if (await panel.count()) { await panel.scrollIntoViewIfNeeded(); await take('friend-calendar', panel); await panel.locator('.calendar-day:not(.trained):not(.empty)').nth(4).tap({ force: true }); await take('friend-calendar-tapped', panel);} else console.log('no friend calendar'); } else console.log('no friend');
  await page.goto(page.url().split('#')[0]); await page.waitForTimeout(2500); await esc();
  const edit = page.getByRole('button',{name:'Edit split'}).first(); if (await edit.count()) { await edit.click(); await page.waitForTimeout(1500); await esc(); const two=page.getByRole('button',{name:'Two-month calendar'}); if (await two.count()) { await two.first().click(); await take('split-preview', page.locator('.calendar-panel:has(.calendar-preview)')); } else console.log('no two-month'); }
  await close();
  return { out, problems };
}
for (const device of sizes.split(',')) {
  const [b, a] = await Promise.all([shots(8452, device, 'before'), shots(8451, device, 'after')]);
  const list = Object.keys(b.out).map((k)=>[b.out[k], a.out[k]]);
  writeFileSync(`px/list-z${scheme}-${device}-${account}.json`, JSON.stringify(list));
  console.log(device, scheme, Object.keys(b.out).length, 'pictures; problems', b.problems.length, a.problems.length, a.problems.slice(0,3));
}
