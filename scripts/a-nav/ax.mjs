import { open,wait,settle } from './lib.mjs';
import { SCREENS } from './screens.mjs';
const [names,port='8112',verbose]=process.argv.slice(2);
const {page,close,base,context}=await open({port:+port,account:'sample-regular',device:'390x844'});
const c=await context.newCDPSession(page);await c.send('Accessibility.enable');
for(const n of names.split(',')){
 try{await SCREENS[n](page);await wait(page,800);
 const {nodes}=await c.send('Accessibility.getFullAXTree');
 const by=new Map(nodes.map(n=>[n.nodeId,n]));
 const v=nodes.filter(n=>!n.ignored&&n.role);
 const nm=n=>(n.name?.value??'').replace(/\s+/g,' ').slice(0,70);
 const pr=(n,k)=>n.properties?.find(p=>p.name===k)?.value?.value;
 const L=new Set(['main','navigation','banner','contentinfo','region','complementary','search','form','dialog','alertdialog']);
 console.log(`=== ${n} nodes=${v.length}`);
 console.log('landmarks:',v.filter(n=>L.has(n.role.value)).map(n=>n.role.value+(nm(n)?`"${nm(n)}"`:'')).join(', '));
 console.log('headings:',v.filter(n=>n.role.value==='heading').map(n=>`h${pr(n,'level')} "${nm(n)}"`).join(' | '));
 const I=new Set(['button','link','textbox','searchbox','combobox','checkbox','radio','switch','tab','menuitem','slider','spinbutton','DisclosureTriangle','listbox','MenuListPopup','popUpButton']);
 const un=v.filter(n=>I.has(n.role.value)&&!nm(n));console.log('unnamed controls:',un.length,un.slice(0,5).map(n=>n.role.value).join());
 const names={};for(const x of v.filter(n=>I.has(n.role.value)))names[nm(x)]=(names[nm(x)]||0)+1;
 console.log('repeated names:',Object.entries(names).filter(([k,c])=>c>1&&k).map(([k,c])=>`${k} x${c}`).slice(0,14).join(' | '));
 console.log('states:',v.filter(n=>I.has(n.role.value)&&(pr(n,'selected')||pr(n,'pressed')||pr(n,'expanded')!==undefined||pr(n,'checked')||n.properties?.some(p=>p.name==='current'))).slice(0,14).map(n=>`${n.role.value} "${nm(n).slice(0,30)}" ${['selected','pressed','expanded','checked'].filter(k=>pr(n,k)!==undefined).map(k=>k+'='+pr(n,k)).join(',')}`).join(' | '));
 console.log('images:',v.filter(n=>['image','img','graphics-document','figure','SvgRoot'].includes(n.role.value)).map(n=>`${n.role.value} "${nm(n)}"`).slice(0,16).join(' | '));
 if(verbose){const root=nodes[0];const pr2=(id,d)=>{const x=by.get(id);if(!x)return;let dd=d;if(!x.ignored&&!['InlineTextBox','none','generic','RootWebArea'].includes(x.role.value)){console.log(' '.repeat(d)+x.role.value+' "'+nm(x)+'"'+(x.properties||[]).filter(p=>['checked','selected','pressed','expanded','disabled','live','level'].includes(p.name)).map(p=>` ${p.name}=${p.value.value}`).join(''));dd=d+1;}for(const k of x.childIds||[])pr2(k,dd);};pr2(root.nodeId,0);}
 }catch(e){console.log('!!! '+n+' '+e.message.split('\n')[0]);}
 await page.goto(base+'/#dashboard');await page.reload();await page.locator('.app-tab').first().waitFor();await settle(page);
}
await close();
