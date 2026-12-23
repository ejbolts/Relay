// One account in one browser: Home's week card, its calendar and the own profile at every width.
// node sweep.mjs <port> <tag> <account> [dark] [big] [only=360,390,440] [shots=all|core]
import { open, DEVICES } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { calm } from './calm.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const [port, tag, account, ...flags] = process.argv.slice(2);
const dark = flags.includes('dark'), big = flags.includes('big');
const only = flags.find((f) => f.startsWith('only='))?.slice(5).split(',').map(Number);
const heights = Object.fromEntries(Object.keys(DEVICES).map((d) => d.split('x').map(Number)));
let widths = [...new Set([...Array.from({ length: 13 }, (_, i) => 320 + i * 10), ...Object.keys(heights).map(Number)])].sort((a, b) => a - b);
if (only) widths = only;
const shot = new Set([320, 360, 390, 440, 690, 1440]);
const dir = `shots/${tag}-${account}${dark ? '-dark' : ''}${big ? '-t2' : ''}`; mkdirSync(dir, { recursive: true });
const { page, close, problems } = await open({ port, account, device: '390x844', context: dark ? { colorScheme: 'dark' } : {} });
page.setDefaultTimeout(90000);
const shut = () => page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) ([...d.querySelectorAll('button')].find((b) => /^(Close|Dismiss)/.test(b.getAttribute('aria-label') ?? '')) ?? [...d.querySelectorAll('button')].find((b) => /^(Got it|Done|Not now|Skip|Close)/.test(b.textContent.trim())))?.click(); });
await page.addLocatorHandler(page.locator('dialog[open]').first(), shut);
if (big) await page.addStyleTag({ content: 'html{-webkit-text-size-adjust:200% !important;text-size-adjust:200% !important}' });
const rows = [];
const look = (selector) => page.evaluate((selector) => {
  const lines = (el) => { const s = getComputedStyle(el); return Math.max(1, Math.round(el.getBoundingClientRect().height / (parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.25))); };
  const card = document.querySelector(selector); const c = card.getBoundingClientRect(); const h = card.querySelector('header'); const h2 = h.querySelector('h2');
  const note = h.querySelector('.week-card-note') ?? h.querySelector('.week-card-actions > span'); const parts = note ? (note.children.length ? [...note.children] : [note]) : [];
  const button = h.querySelector('.week-card-switch')?.getBoundingClientRect(); const t = h2.getBoundingClientRect();
  const bad = [];
  if (lines(h2) > 1) bad.push('title wraps');
  for (const p of parts) { const r = p.getBoundingClientRect(); const range = document.createRange(); range.selectNodeContents(p); const text = range.getBoundingClientRect(); if (lines(p) > 1) bad.push(`"${p.textContent}" on ${lines(p)} lines`); if (button && text.right > button.left + 1 && text.bottom > button.top && text.top < button.bottom) bad.push('over the button'); if (text.left < t.right && text.top < t.bottom && text.bottom > t.top) bad.push('over the title'); if (text.right > c.right || text.left < c.left) bad.push('outside the card'); }
  const stats = [...card.querySelectorAll('.consistency-stats > div')].filter((d) => d.checkVisibility() && d.getBoundingClientRect().height);
  if (new Set(stats.map((d) => Math.round(d.getBoundingClientRect().top))).size > 1) bad.push('stats on two rows');
  for (const d of stats) for (const e of [d.querySelector('span'), d.querySelector('b')]) if (lines(e) > 1) bad.push(`${e.textContent} on ${lines(e)} lines`);
  if (stats.some((d) => d.getBoundingClientRect().right > c.right)) bad.push('stats outside');
  if (document.documentElement.scrollWidth > innerWidth) bad.push('sideways scroll');
  return { head: Math.round(h.getBoundingClientRect().height), text: [...parts.map((p) => p.textContent), ...stats.map((d) => d.innerText.replace(/\n/g, ' '))], bad };
}, selector);
const picture = async (selector, name) => { if (await page.locator('dialog[open]').count()) await calm(page, 3); const el = page.locator(selector).first(); await el.evaluate((e) => e.scrollIntoView({ block: e.offsetHeight > innerHeight - 200 ? 'start' : 'center' })); await page.waitForTimeout(350); await el.screenshot({ path: `${dir}/${name}.png` }); };
const size = (w) => page.setViewportSize({ width: w, height: heights[w] ?? 844 });
await page.locator('.week-card').waitFor();
await page.waitForFunction(() => /workout|cardio/.test(document.querySelector('.week-card header')?.textContent ?? ''), null, { timeout: 90000 }).catch(() => console.log('no counts'));
await calm(page);
for (const view of ['week', 'calendar', 'profile']) {
  if (view === 'calendar') { await page.locator('.week-card-switch').click(); await page.waitForTimeout(1200); }
  if (view === 'profile') { await size(390); await page.locator('.week-card-switch').click(); await page.locator('[aria-label*="profile" i]:visible').first().click(); await page.locator('.calendar-panel:has(.consistency-header-actions)').waitFor(); await calm(page, 3); }
  const selector = view === 'profile' ? '.calendar-panel:has(.consistency-header-actions)' : '.week-card';
  for (const w of widths) {
    await size(w); await page.waitForTimeout(250);
    const row = { view, w, ...(await look(selector)) }; rows.push(row);
    if (shot.has(w)) await picture(selector, `${view}-${w}`);
  }
}
const same = {}; for (const r of rows) { const k = `${r.view} | head ${r.head} | ${r.text.join(' / ')} | ${r.bad.join('; ') || 'ok'}`; (same[k] ??= []).push(r.w); }
console.log(`== ${tag} ${account}${dark ? ' dark' : ''}${big ? ' 200%' : ''}`); for (const [k, w] of Object.entries(same)) console.log(`  ${k}  @ ${w.join(',')}`);
console.log('  console problems:', problems.length ? problems : 'none');
writeFileSync(`${dir}/rows.json`, JSON.stringify({ rows, problems }, null, 1));
await close();
