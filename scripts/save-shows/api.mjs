const port = process.argv[2], path = process.argv[3];
const l = await fetch(`http://127.0.0.1:${port}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: process.env.ACCOUNT ?? 'sample-regular', password: 'sample-data-only-1' }) });
const cookie = l.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
const r = await fetch(`http://127.0.0.1:${port}${path}`, { headers: { cookie } }); const d = await r.json();
console.log(eval(process.argv[4] ?? 'd'));
