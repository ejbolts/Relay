import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const { page, close, problems } = await open({ port: 8111, account: 'sample-regular', device: '390x844' });
const S='shots/';
const snap=async(n,full=false)=>{await page.waitForTimeout(700);await page.screenshot({path:`${S}${n}-390x844.png`,fullPage:full,scale:'css'});};
const list=async(n)=>{const t=await page.evaluate(()=>[...document.querySelectorAll('button,a,input,select,[role=button],summary')].filter(e=>e.checkVisibility()&&e.getBoundingClientRect().width).map(e=>{const r=e.getBoundingClientRect();return `${e.tagName.toLowerCase()} "${(e.getAttribute('aria-label')||e.textContent||'').trim().replace(/\s+/g,' ').slice(0,60)}" ${Math.round(r.x)},${Math.round(r.y+scrollY)} ${Math.round(r.width)}x${Math.round(r.height)} .${(e.className?.baseVal??e.className??'').toString().split(' ').slice(0,3).join('.')}`}));console.log('=='+n+' h='+await page.evaluate(()=>document.documentElement.scrollHeight));console.log(t.join('\n'));};
await snap('a-home-first');await snap('a-home-full',true);await list('home');
for(const h of ['training','social','body','profile','settings','split','videos','progress','cardio']){await page.goto(page.url().split('#')[0]+'#'+h);await page.reload();await page.locator('.app-tab').first().waitFor();await page.waitForTimeout(1200);await snap(`a-${h}-first`);await snap(`a-${h}-full`,true);await list(h);}
console.log(problems);
await close();
