// A line between the phone and the server that can be slow, lose answers, hang or be cut. Real browser cache and sockets.
import http from 'node:http';
import net from 'node:net';
export function line(target, port) {
  const L = { delay: () => 0, lose: () => false, cut: false, hang: false, log: [], t0: Date.now() };
  const server = http.createServer((req, res) => {
    if (L.cut) return req.socket.destroy();
    const at = Date.now();
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      if (L.hang || L.hangOn?.(req)) return;
      if (L.refuse?.(req)) { const c = L.refuse(req); return setTimeout(() => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { code: 'refused', message: 'The server said no.' } })); }, L.delay(req)); }
      const up = http.request({ host: '127.0.0.1', port: target, path: req.url, method: req.method, headers: req.headers }, (r) => {
        const body = [];
        r.on('data', (c) => body.push(c));
        r.on('end', async () => {
          const b = Buffer.concat(body);
          const wait = req.url.startsWith('/api') ? L.delay(req) : 0;
          if (wait) await new Promise((ok) => setTimeout(ok, wait));
          if (L.cut || L.hang) return req.socket.destroy();
          if (L.lose(req)) { L.log.push({ s: (at - L.t0) / 1000, m: req.method, u: req.url, lost: true }); return req.socket.destroy(); }
          if (req.url.startsWith('/api')) L.log.push({ s: (at - L.t0) / 1000, e: (Date.now() - L.t0) / 1000, m: req.method, u: req.url, c: r.statusCode, b: b.length });
          const refused = L.refuse?.(req);
          if (refused) { res.writeHead(refused, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: { code: 'refused', message: 'The server said no.' } })); }
          if (L.old && /workouts\/revision/.test(req.url)) { res.writeHead(404, { 'content-type': 'application/json' }); return res.end('{"detail":"Not Found"}'); }
          const headers = { ...r.headers }; if (L.old) for (const k of Object.keys(headers)) if (/^etag$|revision/i.test(k)) delete headers[k]; delete headers['transfer-encoding']; headers['content-length'] = r.statusCode === 304 || r.statusCode === 204 ? undefined : b.length;
          for (const k in headers) if (headers[k] === undefined) delete headers[k];
          res.writeHead(r.statusCode, headers); res.end(b);
        });
      });
      up.on('error', () => req.socket.destroy());
      up.end(Buffer.concat(chunks));
    });
  });
  server.on('upgrade', (req, socket, head) => {
    if (L.cut || L.noPush) return socket.destroy();
    const up = net.connect(target, '127.0.0.1', () => {
      up.write(`${req.method} ${req.url} HTTP/1.1\r\n` + Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n');
      up.write(head); up.pipe(socket); socket.pipe(up);
    });
    const end = () => { up.destroy(); socket.destroy(); };
    up.on('error', end); socket.on('error', end);
    (L.sockets ??= []).push(end);
  });
  L.start = () => new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(L)));
  L.stop = () => { server.closeAllConnections(); server.close(); };
  L.cutNow = () => { L.cut = true; server.closeAllConnections(); (L.sockets ?? []).forEach((e) => e()); };
  L.reads = (ms, match = /./) => { L.delay = (req) => (req.method === 'GET' && !/health/.test(req.url) && match.test(req.url) ? ms : 0); };
  return L;
}
