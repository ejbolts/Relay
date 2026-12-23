import { open,snap,inter,state,wait } from './lib.mjs';
const { page, close, problems } = await open({ port: 8111, account: 'sample-regular', device: '390x844' });
await page.locator('.next-session .primary, .pulse-button.primary').filter({hasText:'Start workout'}).first().click();
await wait(page,1800);
await snap(page,'a-live-start-390x844');
console.log(await state(page));
console.log((await inter(page)).join('\n'));
console.log(problems);
await close();
