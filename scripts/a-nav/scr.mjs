import { open,wait,snap,state } from './lib.mjs';
const {page:p,close,context}=await open({port:8112,account:'sample-regular',device:'390x844'});
const c=await context.newCDPSession(p);
await p.locator('.week-strip-day').first().click();await wait(p,900);const b=await p.locator('dialog[open]').boundingBox();console.log(b,await state(p));await snap(p,'a-create-dialog');
const x=195,y=b.y+b.height/2;await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=12;i++){await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-i*20}]});await wait(p,16);}await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(p,700);console.log('page scroll after dragging on a short dialog',await p.evaluate(()=>scrollY));await close();
