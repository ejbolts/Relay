import { go } from './lib.mjs';
const r = await go({ port: 8277, account: 'sample-edge' }); r.page.on('response', (q) => q.status() === 404 && console.log('404', new URL(q.url()).pathname));
await r.page.waitForTimeout(2500); console.log('base problems', r.problems); await r.close();
