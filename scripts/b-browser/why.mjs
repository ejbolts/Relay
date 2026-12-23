// Which state made AppContent render again, commit by commit. node why.mjs <account> <step>
import { launch, phone, clearPrompts, settle, tap } from './lib.mjs';
const [account='sample-regular']=process.argv.slice(2);
const probe=()=>{
  const log=window.__y=[];
  const name=(f)=>{const t=f.type;return typeof t==='function'?t.name:t&&typeof t==='object'?(t.type?.name||t.render?.name||''):'';};
  const brief=(v)=>{try{ if(typeof v==='function')return 'fn'; if(v instanceof Set||v instanceof Map) return v.constructor.name+v.size; const s=JSON.stringify(v); return (s??String(v)).slice(0,110);}catch{return typeof v;}};
  const watch=new Set(['AppContent','WorkoutLogger','TodayScreen','TipsProvider','ToastProvider','TrainingBlocksProvider','AuthGate','App','SocialFeed','FindPanel','FriendsRail','MovementCard','TrainTogetherProvider','WorkoutBrowser','LiveWorkoutSheet','AppTabBar','CardioScreen','SocialScreen','FriendsActivityCard']);
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__={supportsFiber:true,renderers:new Map(),inject(){return 1},onScheduleFiberRoot(){},onCommitFiberUnmount(){},onPostCommitFiberRoot(){},checkDCE(){},onCommitFiberRoot(_,root){
    const out=[]; const walk=(f)=>{for(;f;f=f.sibling){const a=f.alternate;const n=name(f);
      if(a&&watch.has(n)&&(f.flags&1)){let h=f.memoizedState,p=a.memoizedState,i=0;const ch=[];while(h&&p){if(h.queue&&h.queue!==null&&typeof h.queue==='object'&&'lastRenderedReducer' in h.queue&&!Object.is(h.memoizedState,p.memoizedState))ch.push('#'+i+' '+brief(p.memoizedState)+' -> '+brief(h.memoizedState));h=h.next;p=p.next;i++;}
        const props=[];if(f.memoizedProps!==a.memoizedProps)for(const k of Object.keys(f.memoizedProps||{}))if(!Object.is(f.memoizedProps[k],a.memoizedProps?.[k]))props.push(k);
        const ctx=[];for(let d=f.dependencies?.firstContext,q=a.dependencies?.firstContext;d&&q;d=d.next,q=q.next)if(!Object.is(d.memoizedValue,q.memoizedValue))ctx.push(brief(d.memoizedValue).slice(0,60));
        if(ch.length||props.length||ctx.length)out.push(n+(ch.length?' STATE '+ch.join(' ; '):'')+(ctx.length?' CTX '+ctx.join(' ; '):'')+(props.length?' PROPS '+props.length+' '+props.slice(0,8).join(','):''));}
      if(!a||f.child!==a.child)walk(f.child);}};
    walk(root.current.child); log.push([Math.round(performance.now()),out]);}};
};
export const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && (text === undefined || (e.getAttribute('aria-label') ?? '').includes(text) || e.textContent.includes(text)));
const browser=await launch(); const p=await phone(browser,8122,account,{init:probe}); const {page,cdp}=p; await page.goto(p.base+'/'); await page.waitForSelector('.next-session h2, .live-session'); await clearPrompts(page,5000); await settle(page,1500);
const step=async(n,act)=>{await page.evaluate(()=>{window.__y.length=0});await act();await page.waitForTimeout(1800);console.log('\n=== '+n);for(const [t,o] of await page.evaluate(()=>window.__y)){console.log(t);for(const l of o)console.log('    '+l.slice(0,900));}};
const T=(sel,text)=>()=>tap(page,cdp,byText,()=>true,{arg:[sel,text],after:300});
if(process.argv[3]==='tabs'){ for(const n of ['Training','Social','Body','Home']) await T('.app-tab',n)(); await page.waitForTimeout(1500); await step('tab Social',T('.app-tab','Social')); await step('tab Home',T('.app-tab','Home')); await step('idle 60s',()=>page.waitForTimeout(60000)); }
else { if(await page.evaluate(()=>!!document.querySelector('.live-session'))) await T('.live-session button','Resume')(); else await T('.next-session-actions .primary','Start workout')(); await clearPrompts(page,1500); await page.waitForTimeout(2500);
await step('tick',T('.workout-browser .row-complete-button:not(.done)','Complete set'));
await T('.workout-browser .completed-set-weight','Edit weight')(); await page.waitForTimeout(1500);
await step('key',()=>page.keyboard.press('8')); await step('key2',()=>page.keyboard.press('7'));}
await browser.close();
