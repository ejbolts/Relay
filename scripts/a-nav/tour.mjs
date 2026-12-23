import { open,snap,inter,state,wait,settle } from './lib.mjs';
import { SCREENS } from './screens.mjs';
const names=process.argv[2].split(',');const dev=process.argv[3]??'390x844';
const { page, close, problems,base } = await open({ port: 8112, account: 'sample-regular', device: dev });
for(const n of names){
  try{await SCREENS[n](page);await snap(page,`a-${n}-${dev}`);console.log('=== '+n,JSON.stringify(await state(page)));console.log((await inter(page)).join('\n'));}
  catch(e){console.log('!!! '+n+' '+e.message.split('\n')[0]);await snap(page,`x-${n}`);}
  await page.goto(base+'/#dashboard');await page.reload();await page.locator('.app-tab').first().waitFor();await settle(page);
}
console.log(problems);await close();
