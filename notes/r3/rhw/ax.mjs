import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,, port] = process.argv;
const s = await open({ port:+port, account:'sample-regular', device:'360x780', context:{deviceScaleFactor:1} }); const { page } = s;
await page.waitForTimeout(5000); await dismissPrompts(page,1500); await clearDialogs(page,900);
const cdp=await s.context.newCDPSession(page); await cdp.send('DOM.enable'); await cdp.send('Accessibility.enable');
async function ax(sel){ const {root}=await cdp.send('DOM.getDocument',{depth:0}); const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:sel}); if(!nodeId) return 'none'; const d=await cdp.send('DOM.describeNode',{nodeId}); const {nodes}=await cdp.send('Accessibility.queryAXTree',{backendNodeId:d.node.backendNodeId}); return nodes.filter(n=>!n.ignored&&n.role?.value!=='InlineTextBox').map(n=>`${n.role.value}"${n.name?.value??''}"`).join(' ').slice(0,420); }
for (const sel of ['.friend-card-meta','.today-profile-body > p','.training-block-home','.record-copy small','.page-eyebrow-row','.next-session-actions','.cardio-goal-card p, .zone2-card p','.category-legend']) console.log(sel,'=>',await ax(sel));
console.log('copy =>',JSON.stringify(await page.evaluate(()=>['.friend-card-meta','.today-profile-body > p','.record-copy'].map(q=>{const e=document.querySelector(q);if(!e)return null;const r=document.createRange();r.selectNodeContents(e);const g=getSelection();g.removeAllRanges();g.addRange(r);return g.toString()}))));
await page.locator('.friend-activity-session-row .friend-react-button').first().evaluate(e=>e.click()); await page.waitForTimeout(2500); console.log('dialog =>',(await ax('dialog[open] header')));
await s.close();
