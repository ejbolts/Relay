import { start } from './lib.mjs';
const [port, device = '390x844'] = process.argv.slice(2);
const h = await start({ port, account: 'sample-regular', device }); const { wait, editor } = h; const t = editor.locator('.split-new-type input'); const arrow = async () => { await editor.locator('.popup-dialog-back').click(); await wait(600); };
try {
  await h.openEditor(); await editor.locator('.split-new-type summary').click(); await t.fill('Full body A'); await arrow(); await h.st('typed type, arrow');
  if (await h.q.count()) { await h.keep(); console.log('kept:', await t.inputValue()); await t.fill(''); await arrow(); await h.st('emptied, arrow'); }
} catch (e) { console.log('FAILED', e.message.split('\n')[0]); }
console.log('problems', JSON.stringify(h.s.problems)); await h.s.close();
