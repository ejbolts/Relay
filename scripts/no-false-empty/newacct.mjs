// A brand new account through the real sign-up: text of each tab, sampled as Home opens, and after settling.
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import fs from 'node:fs';
const [port, user, cpu = '1'] = process.argv.slice(2);
const o = await open({ port: Number(port), account: null, device: '390x844' });
const { page, context } = o;
await context.addInitScript(() => { window.__seen = []; const look = () => { const e = document.querySelector('.tracker-content'); const t = e && [...e.querySelectorAll('.today-loading-skeleton')].some((x) => x.checkVisibility()) ? 'SKELETON' : e?.innerText.replace(/\s*\n\s*/g, ' | ').slice(0, 900); if (t && t !== window.__seen.at(-1)) window.__seen.push(t); requestAnimationFrame(look); }; requestAnimationFrame(look); });
await page.goto(`http://127.0.0.1:${port}/`);
await page.getByRole('tab', { name: 'Create account' }).click();
await page.waitForTimeout(500);
await page.getByLabel('Name', { exact: true }).fill('Sample ' + user.slice(-4));
await page.getByLabel('Username', { exact: true }).fill(user);
await page.getByLabel('Password', { exact: true }).fill('sample-data-only-1');
await page.getByLabel('Invite code').fill('RELAY-SAMPLE');
await page.evaluate(() => { window.__seen.length = 0; });
await page.locator('.auth-submit').click();
await page.locator('.tracker-content').waitFor({ timeout: 30000 });
await page.waitForTimeout(14000);
const out = { opening: await page.evaluate(() => window.__seen) };
out.dialogs = await page.evaluate(() => [...document.querySelectorAll('dialog[open],[role=dialog]')].filter((e) => e.checkVisibility()).map((e) => e.innerText.replace(/\s*\n\s*/g, ' | ').slice(0, 300)));
await page.screenshot({ path: `shots/new-${port}-first.png` });
for (let i = 0; i < 6; i++) { const b = page.locator('dialog[open], [role=dialog]').getByRole('button', { name: /^(Skip|Not now|Close|Maybe later|Skip tour|Done|Got it|Skip for now|Skip guide)/ }).first(); if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await page.waitForTimeout(700); } }
out.dialogsLeft = await page.evaluate(() => [...document.querySelectorAll('dialog[open],[role=dialog]')].filter((e) => e.checkVisibility()).map((e) => e.innerText.replace(/\s*\n\s*/g, ' | ').slice(0, 300)));
for (const [name, hash] of [['Home', 'dashboard'], ['Training', 'history'], ['Exercises', 'progress'], ['Body', 'body'], ['Social', 'social']]) {
  await page.evaluate((h) => { window.__seen.length = 0; location.hash = h; }, hash); await page.waitForTimeout(6000);
  out[name] = await page.evaluate(() => document.querySelector('.tracker-content').innerText.replace(/\s*\n\s*/g, '\n')); out[`${name} on the way`] = await page.evaluate(() => window.__seen.length);
  await page.screenshot({ path: `shots/new-${port}-${name}.png`, fullPage: false });
}
await page.evaluate(() => { location.hash = 'dashboard'; }); await page.reload(); await page.waitForTimeout(12000);
out.reopen = await page.evaluate(() => window.__seen);
out.errors = o.problems; fs.writeFileSync(`new-${port}.json`, JSON.stringify(out, null, 1)); console.log(port, 'opening', out.opening.length, 'dialogs', out.dialogs, out.dialogsLeft, 'errors', out.errors.length); out.opening.forEach((t) => console.log('  >', t.slice(0, 260)));
await o.close();
