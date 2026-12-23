import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { calm } from './calm.mjs';
const { page, close, problems, context, base } = await open({ port: 8271, account: 'sample-regular', device: '390x844' });
page.setDefaultTimeout(90000);
await page.addLocatorHandler(page.locator('dialog[open]').first(), () => calm(page, 2));
const friends = (await (await context.request.get(`${base}/api/sharing/friends`)).json()).friends;
for (const f of friends) { const p = await (await context.request.get(`${base}/api/sharing/profiles/${f.id ?? f.user_id}`)).json(); console.log(p.display_name, JSON.stringify(p.consistency?.week_streak), 'days', p.consistency?.current_streak); }
await page.locator('.app-tab', { hasText: 'Social' }).click(); await calm(page, 3);
await page.getByRole('button', { name: /^Friends/ }).first().click().catch(() => {}); await page.waitForTimeout(1500);
const who = page.locator(`:text("${friends[0].display_name}"):visible`).first(); if (!(await who.count())) { await page.screenshot({ path: 'friend-debug.png' }); console.log('no visible friend'); process.exit(3); } await who.click(); const card = page.locator('.calendar-panel:has(.consistency-header-actions):visible'); await card.waitFor({ timeout: 40000 }).catch(() => {});
await calm(page, 2); if (await card.count()) { console.log('screen:', (await card.locator('.consistency-stats').innerText()).replace(/\n/g, ' ')); await card.evaluate((e) => { e.scrollIntoView({ block: 'start' }); scrollBy(0, -200); }); await page.waitForTimeout(500); }
await page.screenshot({ path: '/tmp/relay-review/media/weekly-streak/features-friend-profile-after-390x844.png' }); console.log(problems); await close();
