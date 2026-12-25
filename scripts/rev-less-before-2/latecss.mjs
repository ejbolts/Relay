// latecss.mjs <port> <hold: css|all> : Home, bell, start menu and a toast's place while the late stylesheet (or every late file) does not arrive; styles of what is on screen
import fs from 'node:fs'; import { contextOptions, PASSWORD } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); const [port, hold, account = 'sample-regular'] = process.argv.slice(2); const base = `http://127.0.0.1:${port}`;
const src = fs.readFileSync(new URL('./styles.mjs', import.meta.url), 'utf8'); const measure = eval(`(${src.match(/const measure = (\(\) => \{[\s\S]*?\n\});/)[1]})`);
const browser = await chromium.launch(); const states = {};
for (const scheme of ['light', 'dark']) for (const notices of [true, false]) {
  const context = await browser.newContext({ ...contextOptions('390x844'), colorScheme: scheme, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.request.post(`${base}/api/auth/login`, { data: { username: account, password: PASSWORD } });
  await context.request.put(`${base}/api/app-notices`, { data: notices ? { release_seen: '99.0.0', weekly_review_seen: new Date().toISOString().slice(0, 10) } : { release_seen: null, weekly_review_seen: null } }).catch(() => {});
  const page = await context.newPage(); const held = [];
  await page.route(hold === 'css' ? /assets\/.*\.css/ : /assets\/(?!index-|App-|ProfileAvatar-).*\.(css|js)/, (r) => { held.push(r.request().url().split('/').pop()); });
  await page.goto(base); await page.locator('.app-tab').first().waitFor(); await page.waitForTimeout(4500);
  const name = `${scheme}${notices ? '' : '-first'}`;
  const take = async (what) => { states[`${name}/${what}`] = await page.evaluate(measure); await page.screenshot({ path: `late-${hold}-${port}-${name}-${what}.png` }); };
  await take('home');
  for (const [what, sel] of [['bell', 'button[aria-label^="Notifications"], button[aria-label*="otification"]'], ['start', '.app-tab-start']]) {
    const b = page.locator(sel).first(); if (!(await b.count())) { console.log('no', what); continue; }
    await b.evaluate((el) => el.click()); await page.waitForTimeout(1500); await take(what); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  }
  if (scheme === 'light' && notices) console.log(port, 'held back:', held.length, held.slice(0, 4).join(' ')); await context.close();
}
fs.writeFileSync(`late-${hold}-${port}.json`, JSON.stringify({ states, missed: [], errors: [] })); await browser.close();
