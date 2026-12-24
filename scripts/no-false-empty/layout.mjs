// Puts Home's cards on 8269 back as they are on 8270 (five.mjs turns every card on).
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const a = await open({ port: 8270, device: '390x844' }); const l = await (await a.context.request.get(`${a.base}/api/home-layout`)).json(); await a.context.close();
const b = await open({ port: 8269, device: '390x844', browser: a.browser }); const n = { ...l }; delete n.updated_at; const r = await b.context.request.put(`${b.base}/api/home-layout`, { data: n }); console.log(r.status(), JSON.stringify(l.hidden)); await a.browser.close();
