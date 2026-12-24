// Puts away an account's live workout: node clear.mjs port account
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, account] = process.argv.slice(2); const p = await open({ port, account, device: '390x844' }); await p.page.goto('about:blank');
const api = p.context.request, base = `http://127.0.0.1:${port}`; const live = await (await api.get(`${base}/api/active-workout`)).json();
if (live.draft) console.log(port, (await api.put(`${base}/api/active-workout`, { data: { revision: live.revision, base: live.draft, draft: null }, headers: { origin: base } })).status()); await p.close();
