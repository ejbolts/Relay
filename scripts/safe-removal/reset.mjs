// Puts away the account's live workout. node reset.mjs <port> <account>
import { createRequire } from 'node:module';
const { request } = createRequire('/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs')('playwright');
const [port, account = 'sample-regular'] = process.argv.slice(2);
export async function reset(port, account) {
  const baseURL = `http://127.0.0.1:${port}`;
  const c = await request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL } });
  const l = await c.post('/api/auth/login', { data: { username: account, password: 'sample-data-only-1' } });
  if (!l.ok()) throw new Error(`login ${l.status()}`);
  const live = await (await c.get('/api/active-workout')).json();
  if (live.draft) { const r = await c.put('/api/active-workout', { data: { revision: live.revision, base: live.draft, draft: null } }); console.log('reset', r.status()); }
  // Workouts these scripts saved in the private copy: they would move the split on to its rest day.
  const today = new Date().toISOString().slice(0, 10);
  for (const w of await (await c.get('/api/workouts')).json()) if (w.created_at.startsWith(today)) console.log('deleted', w.name, (await c.delete(`/api/workouts/${w.id}`)).status());
  await c.dispose();
}
if (process.argv[1].endsWith('reset.mjs')) await reset(port, account);
