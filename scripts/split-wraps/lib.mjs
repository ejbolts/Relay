// node lib.mjs <port> <tag> <account> <widths> : the split library
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { ready } from '../unsaved/ready.mjs';
const [port, tag, account, widths, text = '100'] = process.argv.slice(2);
const s = await open({ port, account, device: '390x844' });
const { page } = s;
await ready(page);
if (text !== '100') await page.addStyleTag({ content: `:root{font-size:${text}%!important}` });
await page.locator('.app-tab').first().click();
await page.getByRole('button', { name: /^Edit split$/ }).first().click();
await page.locator('dialog.routine-editor-screen .split-editor-all').click();
await page.locator('.split-library-templates').waitFor(); await page.waitForTimeout(600);
for (const w of widths.split(',')) {
  await page.setViewportSize({ width: Number(w), height: 1100 }); await page.waitForTimeout(300);
  await page.screenshot({ path: `lib-${tag}-${account.slice(7)}-${text}-${w}.png` });
}
await s.close();
