// `node --test measure/web/`: the simulated link must be right before any number from it is.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import net from "node:net";
import { test } from "node:test";
import { LINKS, listen, random, shaper } from "./edge.mjs";

async function exchange(link, size) {
  const body = randomBytes(size);
  const target = net.createServer((socket) =>
    socket.once("data", () => socket.end(body)),
  );
  const shaped = shaper(link, await listen(target));
  const port = await listen(shaped);
  const started = performance.now();
  const chunks = [];
  let first;
  await new Promise((resolve, reject) => {
    const socket = net.connect(port, "127.0.0.1", () => socket.write("go"));
    socket.on("data", (chunk) => {
      first ??= performance.now() - started;
      chunks.push(chunk);
    });
    socket.on("end", resolve);
    socket.on("error", reject);
  });
  const total = performance.now() - started;
  shaped.close();
  target.close();
  const hash = (data) => createHash("sha1").update(data).digest("hex");
  assert.equal(
    hash(Buffer.concat(chunks)),
    hash(body),
    "bytes arrive whole and in order",
  );
  return { first, total };
}

for (const [name, size] of [
  ["poor", 100_000],
  ["4g", 1_500_000],
])
  test(`${name}: delay and bandwidth`, async () => {
    const link = LINKS[name];
    const { first, total } = await exchange(link, size);
    // One round trip to connect and one for the first byte.
    assert.ok(
      Math.abs(first - 2 * link.rtt) < 60,
      `first byte after ${first} ms`,
    );
    const expected = 2 * link.rtt + size / (link.kbps / 8);
    assert.ok(
      Math.abs(total - expected) / expected < 0.08,
      `${total} ms, expected ${expected}`,
    );
  });

test("faults repeat with their seed", () => {
  const [a, b] = [random(7), random(7)];
  for (let i = 0; i < 50; i += 1) assert.equal(a(), b());
});
