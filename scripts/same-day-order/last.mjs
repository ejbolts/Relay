import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const out = '/tmp/relay-review/media/same-day-order';
for (const device of (process.argv[2] ?? '390x844').split(',')) for (const [port, tag] of [[8412, 'before'], [8411, 'after']]) {
  const { page, close, problems } = await open({ port, device });
  page.setDefaultTimeout(8000);
  const api = `http://127.0.0.1:${port}/api/active-workout`;
  const now = await (await page.request.get(api)).json();
  if (now.draft) { const r = await page.request.put(api, { data: { revision: now.revision, base: now.draft, draft: null }, headers: { Origin: `http://127.0.0.1:${port}` } }); console.log('cleared', r.status(), (await r.text()).slice(0, 120)); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.locator('.app-tab').first().waitFor(); await dismissPrompts(page); }
  try {
    // The calendar day with both, on Home.
    await page.locator('.app-tab', { hasText: 'Training' }).first().click(); await page.waitForTimeout(1000);
    const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    console.log(device, tag, 'sessions:', [...body.matchAll(/(Morning|Evening) curls/g)].map((m) => m[1]).slice(0, 6).join(' '));
    await page.locator('.app-tab-start:visible').first().click(); await page.waitForTimeout(500);
    await page.locator('.start-menu-option[aria-label="Empty workout"]').click();
    await page.locator('.live-workout-sheet').waitFor(); await page.waitForTimeout(1000); await dismissPrompts(page, 600);
    const search = page.locator('.live-workout-sheet input[type="search"]:visible, .live-workout-sheet input[placeholder*="earch"]:visible, dialog[open] input[placeholder*="earch"]:visible').first();
    if (!(await search.count())) await page.getByRole('button', { name: /add exercise/i }).first().click(), await page.waitForTimeout(700);
    await page.locator('input[placeholder*="earch"]:visible').last().fill('Zottman'); await page.waitForTimeout(700);
    await page.locator('button:visible', { hasText: 'Zottman Curl test' }).last().click(); await page.waitForTimeout(900);
    const add = page.getByRole('button', { name: /^Add (1|selected|exercise)/i }); if (await add.count()) { await add.last().click(); await page.waitForTimeout(1000); }
    await page.screenshot({ path: `${out}/last-time-${tag}-${device}.png` });
    const inputs = await page.locator('.live-workout-sheet input:visible').evaluateAll((els) => els.map((e) => `${e.getAttribute('aria-label')}=${e.value || e.placeholder}`));
    console.log('  ', inputs.slice(0, 8).join(' | '), 'problems', problems.length ? problems : 0);
  } catch (e) { console.log(tag, e.message.slice(0, 300)); await page.screenshot({ path: `${out}/../../same-day-order/fail-${tag}.png` }); }
  await close();
}
