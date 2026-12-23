// Home's week card and calendar stats, and the profile card, at given sizes.
// node home.mjs <port> <tag> <account,...> <size,...> [dark] [big]
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { calm } from './calm.mjs';
import { writeFileSync } from 'node:fs';
const [port, tag, accounts, sizes, ...flags] = process.argv.slice(2);
const dark = flags.includes('dark');
const text = flags.includes('big') ? 2 : 1;
const profile = !flags.includes('noprofile');
const out = [];
const centre = (locator) => locator.evaluate((el) => el.scrollIntoView({ block: el.offsetHeight > innerHeight - 180 ? 'start' : 'center' })).then(() => new Promise((done) => setTimeout(done, 400)));
for (const account of accounts.split(',')) {
  for (const device of sizes.split(',')) {
    const { page, close, problems } = await open({ port, account, device, context: dark ? { colorScheme: 'dark' } : {} });
    const name = `${tag}-${account}-${device}${dark ? '-dark' : ''}${text > 1 ? '-t2' : ''}`;
    const row = { account, device };
    try {
      if (text > 1) await page.addStyleTag({ content: 'html{-webkit-text-size-adjust:200% !important;text-size-adjust:200% !important}' });
      const card = page.locator('.week-card');
      await card.waitFor({ timeout: 60000 });
      // Wait for the history (the counts), then put away anything that opened over Home.
      await page.waitForFunction(() => /workout|cardio/.test(document.querySelector('.week-card header')?.textContent ?? ''), null, { timeout: 60000 }).catch(() => { row.noCounts = true; });
      await calm(page);
      const measure = () => page.evaluate(() => {
        const box = (el) => el && el.getBoundingClientRect();
        const lines = (el) => Math.max(1, Math.round((el.offsetHeight || el.getBoundingClientRect().height) / (parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.35)));
        const card = document.querySelector('.week-card'); const c = box(card);
        const h = card.querySelector('header'); const h2 = h.querySelector('h2'); const b = box(h.querySelector('button'));
        const note = h.querySelector('.week-card-note') ?? h.querySelector('.week-card-actions > span');
        const parts = note ? (note.children.length ? [...note.children] : [note]) : [];
        return { title: lines(h2), head: Math.round(box(h).height), note: parts.map((p) => [p.textContent, lines(p)]),
          inside: parts.every((p) => box(p).right <= b.left + 1 && box(p).left >= box(h2).right - 0.5 || box(p).top >= box(h2).bottom) && b.right <= c.right,
          stats: [...card.querySelectorAll('.week-card-panel.is-open .consistency-stats > div')].map((d) => [d.innerText.replace(/\n/g, '|'), lines(d.querySelector('b')), lines(d.querySelector('span'))]),
          sideways: document.documentElement.scrollWidth - innerWidth };
      });
      row.week = await measure();
      await centre(card);
      await card.screenshot({ path: `${name}-week.png` });
      await page.locator('.week-card-switch').click(); await page.waitForTimeout(900); await centre(card);
      row.calendar = await measure();
      await card.screenshot({ path: `${name}-calendar.png` });
      await page.locator('.week-card-switch').click(); await page.waitForTimeout(500);
      if (profile) {
        await page.locator('[aria-label*="profile" i]').first().click();
        const own = page.locator('.calendar-panel:has(.consistency-header-actions)');
        await own.waitFor({ timeout: 30000 }); await page.waitForTimeout(800);
        row.profile = await own.evaluate((el) => { const lines = (el) => Math.max(1, Math.round((el.offsetHeight || el.getBoundingClientRect().height) / (parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.35))); return [...el.querySelectorAll('.consistency-stats > div')].map((d) => [d.innerText.replace(/\n/g, '|'), lines(d.querySelector('b'))]); });
        await calm(page, 2); await centre(own); await own.screenshot({ path: `${name}-profile.png` });
        row.profileSideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      }
    } catch (error) { row.error = String(error).slice(0, 300); await page.screenshot({ path: `${name}-error.png` }); }
    row.problems = problems;
    out.push(row); console.log(JSON.stringify(row));
    await close();
  }
}
writeFileSync(`${tag}-${accounts}-${sizes.length > 40 ? 'many' : sizes}${dark ? '-dark' : ''}${text > 1 ? '-t2' : ''}.json`, JSON.stringify(out, null, 1));
