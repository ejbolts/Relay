import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { createRequire } from 'node:module';
const [port, ...steps] = process.argv.slice(2);
const base = `http://127.0.0.1:${port}`;
const { request } = createRequire('/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs')('playwright');
const c = await request.newContext(); await c.post(`${base}/api/auth/login`, { data: { username: 'sample-regular', password: 'sample-data-only-1' } });
const rec = async () => { const d = await (await c.get(`${base}/api/dashboard?on_date=2026-12-24&calendar_start=2026-10-01`)).json(); return d.recommendation?.session_name + '/' + d.recommendation?.category; };
console.log('now', await rec());
for (const s of steps) { const r = await c.put(`${base}/api/training-split/position?on_date=2026-12-24`, { data: { step: Number(s), rest_saved: false } }); console.log('step', s, r.status(), await rec()); }
