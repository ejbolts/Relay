// before/after pictures. node media.mjs port before|after device scheme out state...
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, tag, device, scheme, out, ...states] = process.argv.slice(2);
const TAB = { home: 'dashboard', training: 'history', exercises: 'progress', body: 'body' };
const RE = { all: /\/api\/(?!auth|sharing|profile|app-notices|notifications|user)/, workouts: /\/api\/workouts\/snapshot/, records: /personal-records/, checkins: /body-measurements/, exercises: /\/api\/exercises(\?|$)/, dashboard: /\/api\/dashboard/ };
let first;
for (const st of states) { const [screen, what, which] = st.split(':');
  const o = await open({ port: Number(port), device, browser: first?.browser, context: { serviceWorkers: 'block', colorScheme: scheme } }); first ??= o; const { page, context } = o; o.problems.length = 0;
  await page.goto('about:blank'); const cdp = await context.newCDPSession(page); await cdp.send('Storage.clearDataForOrigin', { origin: `http://127.0.0.1:${port}`, storageTypes: 'indexeddb,local_storage,cache_storage' });
  let busy = 0; page.on('request', () => busy++); page.on('requestfinished', () => busy--); page.on('requestfailed', () => busy--);
  await context.route('**/api/**', (r) => { if (r.request().method() !== 'GET' || !RE[which].test(r.request().url())) return r.continue().catch(() => {}); if (what === 'slow') return; return r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }); });
  await page.goto(`http://127.0.0.1:${port}/#${TAB[screen]}`, { waitUntil: 'commit' });
  if (what === 'slow') await page.waitForTimeout(13500); else { await page.locator('.app-tab').first().waitFor(); for (let q = 0, n = 0; q < 14 && n < 250; n++) { await page.waitForTimeout(100); q = busy > 0 ? 0 : q + 1; } }
  // Any popup out of the way, and the base's error toast gone, so the screen itself is seen.
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.querySelector('button[aria-label^="Close"]')?.click())); await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/loading-${screen}-${what === 'slow' ? 'still-loading' : 'could-not-load'}-${which}-${tag}-${device}${scheme === 'dark' ? '-dark' : ''}.png` });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  const bad = o.problems.filter((p) => !/Failed to load resource|ERR_/.test(p)); if (wide || bad.length) console.log(st, device, scheme, 'WIDE', wide, bad.join(' | ')); await context.close(); }
await first.browser.close(); console.log('ok', port, device, scheme);
