// The link between a phone and the server, on loopback: a TCP shaper (round-trip time and shared
// bandwidth) in front of an HTTP/2 + TLS proxy that gzips like the production proxy and passes
// ready-made Brotli copies through. The browser's own throttling is not used, because it does
// not cover connection set-up or requests made by the offline worker.
import { execFileSync } from "node:child_process";
import { createHash, X509Certificate } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import http2 from "node:http2";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { createGzip } from "node:zlib";

export const LINKS = {
  poor: { rtt: 400, kbps: 400 },
  "4g": { rtt: 170, kbps: 9000 },
  none: { rtt: 0, kbps: 0 },
  /** Shaped, but too fast to notice: for a link that is slowed down part-way. */
  fast: { rtt: 0, kbps: 1_000_000 },
};

const COMPRESSIBLE = /json|javascript|css|html|svg|text|manifest/;
const HOP = new Set([
  "connection",
  "keep-alive",
  "transfer-encoding",
  "upgrade",
  "http2-settings",
]);
const SLICE = 1400;

/** Seeded, so a flaky run can be repeated. */
export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** `link` is read as bytes pass, so changing its numbers changes the speed from then on. */
function shaper(link, targetPort) {
  const bytesPerMs = () => link.kbps / 8;
  // Enough in flight to fill the link, and little more, so urgent answers are not stuck behind it.
  const window = () => Math.max(32 * 1024, bytesPerMs() * link.rtt * 1.5);
  const free = { up: 0, down: 0 };
  /** One queue and one timer per direction, so bytes always arrive in the order they were sent. */
  function pipe(from, to, direction, holdUntil) {
    const queue = [];
    let queued = 0;
    let last = holdUntil;
    let ended = false;
    let timer;
    const deliver = () => {
      timer = undefined;
      const now = performance.now();
      while (queue.length && queue[0].due <= now) {
        const { part } = queue.shift();
        queued -= part.length;
        if (!to.destroyed) to.write(part);
      }
      if (queued < window() / 2 && from.isPaused()) from.resume();
      if (queue.length)
        timer = setTimeout(deliver, Math.max(0, queue[0].due - now));
      else if (ended) to.end();
    };
    from.on("data", (chunk) => {
      for (let at = 0; at < chunk.length; at += SLICE) {
        const part = chunk.subarray(at, at + SLICE);
        free[direction] =
          Math.max(free[direction], performance.now()) +
          part.length / bytesPerMs();
        last = Math.max(last, free[direction] + link.rtt / 2);
        queue.push({ part, due: last });
        queued += part.length;
      }
      if (queued > window()) from.pause();
      if (!timer) deliver();
    });
    from.on("end", () => {
      ended = true;
      if (!queue.length) to.end();
    });
    from.on("error", () => to.destroy());
    from.on("close", () => {
      if (!queue.length) to.destroy();
    });
  }
  const listener = net.createServer((client) => {
    client.setNoDelay(true);
    const server = net.connect(targetPort, "127.0.0.1");
    server.setNoDelay(true);
    // The TCP handshake on loopback is instant: charge its round trip to the first bytes.
    const open = performance.now() + link.rtt * 1.5;
    pipe(client, server, "up", open);
    pipe(server, client, "down", 0);
  });
  /** Bytes on their way to the phone that the link has not carried yet. */
  listener.backlog = () =>
    Math.max(0, free.down - performance.now()) * bytesPerMs();
  return listener;
}

const PIECE = 4 * 1024;
/** About what a server's kernel holds for a slow connection. */
const SEND_BUFFER = 32 * 1024;

/**
 * Sends answers through the link a piece of each in turn, as the production proxy does, and only
 * as fast as the link takes them. Loopback TCP would otherwise swallow whole files, and a
 * 300-byte answer would wait behind seconds of a download that was asked for just before it.
 */
function inTurns(backlog) {
  const waiting = [];
  let timer;
  const pump = () => {
    timer = undefined;
    let room = SEND_BUFFER - backlog();
    while (room > 0 && waiting.length) {
      const answer = waiting.shift();
      const piece = answer.body.read(PIECE) ?? answer.body.read();
      if (!piece) {
        // Nothing to send yet: back in line when there is.
        answer.waiting = false;
        continue;
      }
      room -= piece.length;
      if (!answer.response.destroyed) answer.response.write(piece);
      waiting.push(answer);
    }
    if (waiting.length) timer = setTimeout(pump, 4);
  };
  return (body, response) => {
    const answer = { body, response, waiting: false };
    body.on("readable", () => {
      if (!answer.waiting) waiting.push(answer);
      answer.waiting = true;
      if (!timer) pump();
    });
    body.on("end", () => response.end());
  };
}

const listen = (server) =>
  new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve(server.address().port)),
  );

/** The shaper alone, so its delay and bandwidth can be checked (see edge.test.mjs). */
export { listen, shaper };

/** One certificate for every link of a run. */
function makeCertificate() {
  const folder = mkdtempSync(join(tmpdir(), "relay-edge-"));
  const files = {
    key: join(folder, "key.pem"),
    cert: join(folder, "cert.pem"),
  };
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      files.key,
      "-out",
      files.cert,
    ].concat(["-days", "2", "-subj", "/CN=localhost"]),
    { stdio: "ignore" },
  );
  const made = { key: readFileSync(files.key), cert: readFileSync(files.cert) };
  rmSync(folder, { recursive: true });
  return made;
}
const { key, cert } = makeCertificate();

/**
 * The certificate's key, for a browser to trust. Ignoring every certificate error instead would
 * switch its cache off: Chromium keeps no file from such a connection, so each one is downloaded
 * twice, by the page and by the offline worker.
 */
export const CERTIFICATE_KEY = createHash("sha256")
  .update(
    new X509Certificate(cert).publicKey.export({ type: "spki", format: "der" }),
  )
  .digest("base64");

/**
 * `fault(request)` may answer 'reset', 'lost' (the server gets the request and the
 * connection drops before its answer), 'unanswered' (the same, but left hanging) or a stall in milliseconds for an API request. `state.offline` resets everything.
 * `requests` collects what passed through: { at, method, path, status, bytes, ms, encoding }.
 */
export async function startEdge({ appPort, link, fault = () => undefined }) {
  const requests = [];
  let send = (body, response) => body.pipe(response);
  const sockets = new Set();
  const agent = new http.Agent({ keepAlive: true });
  const state = { fault, offline: false };
  const tls = http2.createSecureServer({ key, cert, allowHTTP1: true });

  tls.on("request", async (request, response) => {
    const entry = {
      at: performance.now(),
      method: request.method,
      path: request.url,
      bytes: 0,
    };
    requests.push(entry);
    response.on("error", () => {});
    request.on("error", () => {});
    const verdict = state.offline
      ? "reset"
      : request.url.startsWith("/api/")
        ? state.fault(request)
        : undefined;
    const reset = () =>
      response.stream ? response.stream.close(2) : request.socket.destroy();
    if (verdict === "reset") {
      entry.status = "reset";
      request.resume();
      return reset();
    }
    const lost = verdict === "lost" || verdict === "unanswered";
    if (verdict && !lost)
      await new Promise((resolve) => setTimeout(resolve, verdict));
    const headers = {};
    for (const [name, value] of Object.entries(request.headers))
      if (!name.startsWith(":") && !HOP.has(name)) headers[name] = value;
    headers.host = request.headers[":authority"] ?? request.headers.host;
    headers["x-forwarded-proto"] = "https";
    const upstream = http.request(
      {
        port: appPort,
        host: "127.0.0.1",
        method: request.method,
        path: request.url,
        headers,
        agent,
      },
      (answer) => {
        if (lost) {
          entry.status = verdict;
          answer.resume();
          return verdict === "lost" ? reset() : undefined;
        }
        const out = {};
        for (const [name, value] of Object.entries(answer.headers))
          if (!HOP.has(name)) out[name] = value;
        const compress =
          !out["content-encoding"] &&
          COMPRESSIBLE.test(out["content-type"] ?? "") &&
          !/no-transform/.test(out["cache-control"] ?? "") &&
          Number(out["content-length"] ?? 1024) >= 512 &&
          answer.statusCode === 200 &&
          /gzip/.test(request.headers["accept-encoding"] ?? "");
        if (compress) {
          delete out["content-length"];
          out["content-encoding"] = "gzip";
          if (out.etag && !out.etag.startsWith("W/"))
            out.etag = `W/${out.etag}`;
        }
        entry.status = answer.statusCode;
        entry.encoding = out["content-encoding"];
        response.writeHead(answer.statusCode, out);
        const body = compress ? answer.pipe(createGzip({ level: 5 })) : answer;
        body.on("data", (chunk) => (entry.bytes += chunk.length));
        body.on("end", () => (entry.ms = performance.now() - entry.at));
        send(body.pipe(new PassThrough()), response);
      },
    );
    upstream.on("error", reset);
    request.pipe(upstream);
  });

  // WebSockets arrive on their own HTTP/1.1 connection.
  tls.on("upgrade", (request, socket, head) => {
    const upstream = net.connect(appPort, "127.0.0.1", () => {
      const lines = [`${request.method} ${request.url} HTTP/1.1`];
      for (let i = 0; i < request.rawHeaders.length; i += 2)
        lines.push(`${request.rawHeaders[i]}: ${request.rawHeaders[i + 1]}`);
      upstream.write(`${lines.join("\r\n")}\r\n\r\n`);
      if (head.length) upstream.write(head);
      socket.pipe(upstream).pipe(socket);
    });
    upstream.on("error", () => socket.destroy());
    socket.on("error", () => upstream.destroy());
    socket.on("close", () => upstream.destroy());
  });
  for (const name of ["sessionError", "tlsClientError", "error"])
    tls.on(name, () => {});

  let port = await listen(tls);
  const servers = [tls];
  if (link.kbps) {
    const shaped = shaper(link, port);
    send = inTurns(shaped.backlog);
    port = await listen(shaped);
    servers.push(shaped);
  }
  for (const server of servers)
    server.on("connection", (socket) => {
      sockets.add(socket);
      socket.on("close", () => sockets.delete(socket));
    });
  return {
    url: `https://localhost:${port}`,
    requests,
    state,
    async close() {
      for (const socket of sockets) socket.destroy();
      agent.destroy();
      await Promise.all(
        servers.map((server) => new Promise((done) => server.close(done))),
      );
    },
  };
}
