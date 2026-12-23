// node dialogs.mjs port account widths out [text%] [dark]
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,, port, account, widths, out, text, dark] = process.argv;
const s = await open({ port:+port, account, device:'390x844', context:{deviceScaleFactor:2, ...(dark?{colorScheme:'dark'}:{})} }); const { page } = s;
await page.reload(); await page.locator('.app-tab').first().waitFor(); await dismissPrompts(page, 2500); await clearDialogs(page, 900); await clearDialogs(page, 700);
if (text && text!=='-') await page.addStyleTag({ content: `html{font-size:${text}%!important}` });
const each = async (name, sel) => { for (const w of widths.split(',')) { const [ww,hh]=w.split('x'); await page.setViewportSize({width:+ww,height:+(hh??780)}); await page.waitForTimeout(450);
  await page.screenshot({path:`${out}-${name}-${ww}.png`});
  console.log(name, ww, JSON.stringify(await page.evaluate((sel)=>{const d=[...document.querySelectorAll('dialog[open]')].at(-1); const h=d?.querySelector('.popup-dialog-heading h2, h2'); return {title:h?.textContent, lines:h&&Math.round(h.getBoundingClientRect().height/parseFloat(getComputedStyle(h).lineHeight)*10)/10, starts:[...(d?.querySelectorAll(sel)??[])].map(b=>`${b.innerText.replace(/\n/g,'/')} ${Math.round(b.offsetWidth)}x${Math.round(b.offsetHeight)}`)}},sel))); } };
await page.locator('.training-block-home, .home-training-block-offer button').first().evaluate(e=>e.click()); await page.waitForTimeout(1200);
await each('blocks','.training-block-starts button');
const nw = page.locator('dialog[open] button').filter({hasText:/New/}); if (await nw.count()) { await nw.first().evaluate(e=>e.click()); await page.waitForTimeout(900); await each('new','.training-block-form fieldset button, .training-block-starts button, .training-block-form [role=radio], .training-block-form label'); }
console.log(s.problems.slice(0,3)); await s.close();
