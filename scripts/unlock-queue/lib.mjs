import { createRequire } from 'node:module';
import { contextOptions, PASSWORD } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const { chromium } = createRequire('/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs')('playwright');
export async function start({ port, account = 'sample-edge', device = '390x844', context: extra = {}, browser: shared, goto = true, args } = {}) {
  const browser = shared ?? (await chromium.launch({ args }));
  const context = await browser.newContext(contextOptions(device, { deviceScaleFactor: 3, ...extra }));
  const base = `http://127.0.0.1:${port}`;
  const post = async (name) => {
    const a = await context.request.post(`${base}/api/auth/login`, { data: { username: name, password: PASSWORD } });
    if (!a.ok()) throw new Error('login ' + a.status() + (await a.text()));
    await context.request.put(`${base}/api/app-notices`, { data: { release_seen: '99.0.0', weekly_review_seen: name === 'sample-edge' ? '2026-12-20' : '2026-12-21' } });
  };
  await post(account);
  await context.addInitScript((WEEK) => { const o = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { return k.includes('gym-logger-weekly-review') ? WEEK : o.call(this, k); }; }, account === 'sample-edge' ? '2026-12-20' : '2026-12-21');
  const page = await context.newPage();
  const problems = [], calls = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text().slice(0, 200)));
  page.on('pageerror', (e) => problems.push('page error: ' + e.message));
  const t0 = Date.now();
  page.on('request', (r) => { if (r.url().includes('/unlocks')) calls.push(`${r.method()} ${new URL(r.url()).pathname.replace('/api/profile', '')} ${r.postData() ?? ''} @${Date.now() - t0}`); });
  if (goto) await page.goto(base + '/');
  const d = page.locator('dialog.unlock-spotlight[open]');
  const state = async () => ({
    reward: (await d.count()) ? `${await d.locator('.unlock-name').innerText()} [${(await d.getAttribute('class')).match(/grade-\d/)[0]}] ${(await d.locator('.unlock-count').count()) ? await d.locator('.unlock-count').innerText() : ''}` : null,
    toast: (await page.locator('.toast').count()) ? (await page.locator('.toast').first().innerText()).replace(/\s+/g, ' ') : null,
    list: await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith('relay:shown-unlocks')).map(([k, v]) => [k.slice(-6), JSON.parse(v).map((x) => x.key)]))),
  });
  const unseen = async () => (await (await context.request.get(`${base}/api/profile/unlocks`)).json()).unlocks.map((u) => u.key);
  return { browser, context, page, problems, calls, base, d, state, unseen, login: post, close: () => (shared ? context.close() : browser.close()) };
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
