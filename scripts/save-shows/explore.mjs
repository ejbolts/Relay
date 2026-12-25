import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const a = await open({ port: 8422, account: 'sample-regular', device: '390x844', hash: process.argv[2] ?? '#history', context: { serviceWorkers: 'block' } });
const { page } = a;
await page.waitForTimeout(1500);
for (const step of process.argv.slice(3)) {
  const [kind, ...rest] = step.split(':'); const v = rest.join(':');
  if (kind === 'click') await page.locator(v).first().click();
  if (kind === 'text') await page.getByText(v).first().click();
  if (kind === 'btn') await page.getByRole('button', { name: new RegExp(v) }).first().click();
  if (kind === 'wait') await page.waitForTimeout(+v);
  await page.waitForTimeout(700);
}
console.log((await page.locator('body').ariaSnapshot()).split('\n').slice(+(process.env.FROM ?? 0), 400).join('\n').slice(0, 5000));
await page.screenshot({ path: 'explore.png' });
await a.close();
