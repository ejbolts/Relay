// The three places that read awards, base or mine: node check.mjs <port> <before|after> <device> [dark]
import fs from 'node:fs';
import { start, sleep } from './lib.mjs';
const [port, state, device = '390x844', scheme] = process.argv.slice(2);
const media = '/tmp/relay-review/media/faster-awards', text = {}, name = (what) => `${media}/${what}-${state}${scheme ? '-' + scheme : ''}-${device}.png`;
const s = await start({ port: +port, account: 'sample-heavy', device, goto: false, context: scheme ? { colorScheme: scheme } : {} });
const { page, context, base } = s, tidy = (x) => x.replace(/\s+/g, ' ').trim();
// Today: a lift no border held yet, so there is something to celebrate and something to lose.
const lifts = await (await context.request.get(`${base}/api/exercises`)).json();
const id = (n) => lifts.find((e) => e.name === n).id;
const today = new Date().toISOString().slice(0, 10);
const made = await context.request.post(`${base}/api/workouts`, { data: { name: 'Heavy day', workout_date: today, category: 'pull', movements: [{ exercise_id: id('Deadlift'), sets: [{ weight_kg: 262.5, reps: 1 }] }, { exercise_id: id('Pull-up'), sets: [{ weight_kg: 0, reps: 31 }] }] } });
if (made.status() !== 201) throw new Error(await made.text());
const workout = (await made.json()).id;
await page.goto(base + '/');
// 1. The unlock popup.
await s.d.waitFor({ timeout: 90000 }).catch(async (e) => { await page.screenshot({ path: `stuck-${state}-${device}.png` }); console.log('stuck', JSON.stringify(s.calls), JSON.stringify(await s.unseen()), s.problems); throw e; }); await sleep(2500); await page.screenshot({ path: name('home-unlock-popup') });
text.popup = [tidy(await s.d.innerText())];
while (await s.d.getByRole('button', { name: 'Next' }).count()) { await s.d.getByRole('button', { name: 'Next' }).click(); await sleep(900); text.popup.push(tidy(await s.d.innerText())); }
await s.d.getByRole('button', { name: 'Done' }).click(); await sleep(900);
// 2. The collection, borders and badges.
await page.locator('button[aria-label^="Profile"]:visible').first().click(); await page.locator('.profile-collection-button:visible').first().click();
const picker = page.locator('dialog.border-picker[open]'); await picker.locator('.border-tile').first().waitFor({ timeout: 60000 }); await sleep(1500);
text.borders = tidy(await picker.innerText()); await page.screenshot({ path: name('profile-collection-borders') });
await picker.getByRole('tab', { name: /Badges/ }).click(); await sleep(1200); text.badges = tidy(await picker.innerText()); await page.screenshot({ path: name('profile-collection-badges') });
// 3. The delete warning, and what deleting really takes away.
await page.goto('about:blank'); await page.goto(base + '/#training'); await page.locator('.app-tab').first().waitFor(); await page.locator('.app-tab', { hasText: 'Training' }).first().click();
const card = page.locator('.history-card-summary:visible', { hasText: 'Heavy day' }).first(); await card.waitFor({ timeout: 60000 }); await card.click(); await sleep(600);
const button = page.locator('button.delete-workout:visible').first(); await button.scrollIntoViewIfNeeded(); await button.click();
await sleep(60); text.checking = tidy(await page.locator('.workout-actions:visible').first().innerText()); await page.screenshot({ path: name('training-delete-checking') });
const loss = page.locator('dialog.border-loss-dialog[open]'); await loss.waitFor({ timeout: 60000 }); await sleep(900); text.warning = tidy(await loss.innerText()); await page.screenshot({ path: name('training-delete-warning') });
const collection = async () => { const c = await (await context.request.get(`${base}/api/profile/collection`)).json(); return JSON.stringify([c.borders, c.badges]).replaceAll(workout, 'HEAVY DAY'); };
text.collection = await collection(); await loss.locator('.delete-workout-button').click(); for (let i = 0; i < 40 && (await context.request.get(`${base}/api/workouts/${workout}/border-impact`)).status() !== 404; i++) await sleep(500); text.afterDelete = await collection();
fs.writeFileSync(`check-${state}${scheme ? '-' + scheme : ''}-${device}.json`, JSON.stringify(text, null, 1));
console.log(state, device, scheme ?? 'light', JSON.stringify({ popup: text.popup.length, checking: text.checking, warning: text.warning }).slice(0, 900), 'problems', JSON.stringify(s.problems));
await s.close();
