import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, account] = process.argv.slice(2);
const o = await open({ port: Number(port), account, device: '390x844' }); const { page } = o;
for (const h of ['history', 'body']) { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(6000);
  console.log(h, JSON.stringify(await page.evaluate(() => ['.page-header', '.page-header h1', '.history-section-tabs', '.history-screen [role=tablist]', '.cardio-week-strip', '.calendar-panel', '.body-reference-stats', '.body-reference-actions', '.body-trend-panel'].map((s) => { const e = [...document.querySelectorAll(s)].find((x) => x.checkVisibility()); const r = e?.getBoundingClientRect(); return r && [s, Math.round(r.y), Math.round(r.height)]; }).filter(Boolean)))); }
await o.close();
