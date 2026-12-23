import { open,snap,inter,state,wait,settle } from './lib.mjs';
const { page, close, problems,base } = await open({ port: 8112, account: 'sample-regular', device: '390x844' });
await wait(page,3000);await settle(page);
await page.locator('.app-tab-navigation .app-tab',{hasText:'Training'}).click();await wait(page,1200);
console.log(await state(page));
await page.getByRole('tab',{name:'Exercises'}).click({timeout:4000}).catch(async e=>{console.log(e.message.slice(0,900));await snap(page,'x-ex1')});
await wait(page,1200);
console.log(await state(page));console.log((await inter(page)).slice(0,60).join('\n'));await snap(page,'a-exercises-390x844');
await close();
