import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
for (const port of [8281,8282]) { const s = await open({port, account:'sample-edge', device:'390x844'}); s.page.on('response', r=>{ if(r.status()>=400) console.log(port, r.status(), new URL(r.url()).pathname); }); await s.page.reload(); await s.page.waitForTimeout(9000); await s.close(); }
