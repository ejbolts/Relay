// close at step 2, reload at step 2, more than five, on sample-edge
import { start, sleep } from './lib.mjs';
const port = +process.argv[2], mode = process.argv[3];
const s = await start({ port });
console.log('unseen at start', (await s.unseen()).length, JSON.stringify(await s.unseen()));
const tidy = async () => { const x = s.page.getByRole('dialog', { name: 'Unfinished workout' }).locator('.popup-dialog-close'); await x.waitFor({ timeout: 45000 }).then(() => x.click()).catch(() => {}); };
void tidy();
await s.d.waitFor({ timeout: 60000 }).catch(async (e) => { await s.page.screenshot({ path: 'stuck.png' }); throw e; }); await sleep(1200);
console.log('1', JSON.stringify(await s.state()));
await s.d.getByRole('button', { name: 'Next' }).click(); await sleep(800);
console.log('2', JSON.stringify(await s.state()));
if (mode === 'close') {
  await s.d.locator('.popup-dialog-close').click(); await sleep(700);
  console.log('closed', JSON.stringify(await s.state())); await s.page.screenshot({ path: `f-${port}-closed.png` });
  if (await s.page.locator('.toast-action').count()) { await s.page.locator('.toast-action').click(); await sleep(1200); await s.page.screenshot({ path: `f-${port}-opened.png` }); console.log('opened', s.page.url(), await s.page.locator('dialog.border-picker[open]').count(), JSON.stringify(await s.state())); }
} else if (mode === 'reload') { await s.page.reload(); void tidy(); await s.d.waitFor({ timeout: 60000 }); await sleep(800); console.log('after reload', JSON.stringify(await s.state())); await s.page.screenshot({ path: `f-${port}-reloaded.png` }); }
if (mode === 'finish') { while (await s.d.getByRole('button', { name: 'Next' }).count()) { await s.d.getByRole('button', { name: 'Next' }).click(); await sleep(500); } console.log('last', JSON.stringify(await s.state())); await s.d.getByRole('button', { name: 'Done' }).click(); await sleep(700); console.log('done', JSON.stringify(await s.state())); }
await sleep(3500); console.log('later', JSON.stringify(await s.state()));
console.log('unseen', JSON.stringify(await s.unseen()));
void tidy(); await s.page.reload(); await sleep(20000); console.log('after a reload', JSON.stringify(await s.state()));
console.log('calls', JSON.stringify(s.calls, null, 1)); console.log('problems', s.problems);
await s.close();
