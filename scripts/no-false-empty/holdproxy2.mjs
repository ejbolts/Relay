// A real HTTP/1.1 server between the browser and Relay that takes API reads and never answers them
// while held, so they keep their connections as a hung server's do (a browser route would not).
// node holdproxy.mjs listenPort targetPort distDir ; GET /__hold?on=1|0 ; /__stats
import http from 'node:http'; import http2 from 'node:http2'; import fs from 'node:fs'; import path from 'node:path';
const [lp, tp, dist] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
let hold = false; let stuck = []; const seen = {};
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const H2 = process.argv[6] === 'h2';
const clean = (h) => Object.fromEntries(Object.entries(h).filter(([k]) => !k.startsWith(':') && !/^(connection|keep-alive|transfer-encoding|upgrade)$/i.test(k)));
(H2 ? (f) => http2.createSecureServer({ key: fs.readFileSync('/tmp/relay-review/no-false-empty/h2cert/k.pem'), cert: fs.readFileSync('/tmp/relay-review/no-false-empty/h2cert/c.pem'), allowHTTP1: true }, f) : http.createServer)((q, s) => {
  const u = new URL(q.url, 'http://x'); seen.v = q.httpVersion;
  if (u.pathname.startsWith('/api')) {
    if (hold && q.method === 'GET' && (process.argv[5] ? new RegExp(process.argv[5]).test(u.pathname) : !u.pathname.startsWith('/api/auth'))) { seen[u.pathname] = (seen[u.pathname] ?? 0) + 1; stuck.push(s); return; }
    const f = http.request({ port: tp, host: '127.0.0.1', path: q.url, method: q.method, headers: { ...clean(q.headers), host: `127.0.0.1:${tp}`, ...(q.headers.origin ? { origin: `http://127.0.0.1:${tp}` } : {}) } }, (r) => { s.writeHead(r.statusCode, clean(r.headers)); r.pipe(s); });
    f.on('error', () => s.destroy()); q.pipe(f); return;
  }
  let f = path.join(dist, u.pathname); if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html');
  s.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(lp, '127.0.0.1');

http.createServer((q, s) => { const u = new URL(q.url, 'http://x');
  if (u.pathname === '/__hold') { hold = u.searchParams.get('on') === '1'; const n = stuck.length; if (!hold && u.searchParams.get('keep') !== '1') { stuck.forEach((x) => x.destroy()); stuck = []; } s.end(String(n)); return; }
  if (u.pathname === '/__stats') { s.end(JSON.stringify({ open: stuck.filter((x) => !x.destroyed).length, seen })); return; }
s.end(); }).listen(lp + 100, '127.0.0.1');
