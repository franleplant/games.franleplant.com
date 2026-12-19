// Run against a dedicated local Worker, or --live to open one private test room.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { Engine } from "./engine.ts";
import { advance, makeCode, newScore, protocol, tally, type RoomStatus } from "./match.ts";
import { BOMB, RIGHT } from "./types.ts";

const live = process.argv.includes("--live");
const origin = live ? "https://games.franleplant.com" : "http://127.0.0.1:4173";
const base = live ? "wss://games.franleplant.com" : "ws://127.0.0.1:8797";
const root = base + "/fusefall/room/" + makeCode() + "/";
const module = new WebAssembly.Module(readFileSync(new URL("./engine.wasm", import.meta.url)));
async function until(label: string, ok: () => boolean, limit = 9000) {
  const by = Date.now() + limit;
  while (!ok()) {
    assert(Date.now() < by, "Timeout waiting for " + label);
    await sleep(25);
  }
}
const open: WebSocket[] = [];
function connect(host = false) {
  const ws = new WebSocket(root + (host ? "create" : "join"), {
    protocols: [protocol],
    headers: { Origin: origin },
  } as unknown as string[]);
  open.push(ws);
  ws.binaryType = "arraybuffer";
  const messages: RoomStatus[] = [];
  const engine = new Engine(module);
  let score = newScore();
  const client = { ws, engine, messages, packets: 0, receivedMask: 0 };
  ws.addEventListener("message", ({ data }) => {
    if (typeof data === "string") {
      const m: RoomStatus = JSON.parse(data);
      messages.push(m);
      if (m.phase === "round") {
        if (m.round === 1) score = newScore();
        score.round = m.round;
        engine.reset(m.seed, m.bots, 1);
        client.packets = 0;
      }
      if (m.phase === "break") {
        assert.equal(engine.read().winner, m.winner);
        score = tally(engine, score);
        assert.deepEqual(score, m.score);
      }
    } else {
      assert.equal(data.byteLength, 9);
      const bytes = new Uint8Array(data);
      client.receivedMask = bytes[0] & 15;
      advance(engine, bytes);
      client.packets++;
    }
  });
  ws.addEventListener("error", () => console.error("WebSocket handshake failed"));
  return client;
}

try {
  const clients = [connect(true)];
  await until("creation", () => clients[0].messages[0]?.phase === "lobby");
  for (let i = 1; i < 4; i++) {
    clients.push(connect());
    await until("seat " + i, () => clients[i].messages.length > 0);
    const m = clients[i].messages[0];
    assert(m.phase === "lobby" && m.seat === i);
  }
  const extra = connect();
  await until("full room", () => extra.messages[0]?.phase === "error");
  assert.deepEqual(extra.messages[0], { phase: "error", reason: "full" });
  for (const c of clients) c.ws.send("ready");
  for (let round = 1; round <= 2; round++) {
    await until("countdown", () =>
      clients.every((c) => c.messages.some((m) => m.phase === "round" && m.round === round)),
    );
    await until("start", () => clients.every((c) => c.packets > 0));
    clients.forEach((c, i) => c.ws.send(new Uint8Array([i === 0 ? RIGHT : BOMB, round])));
    await until("round end", () =>
      clients.every((c) => c.messages.some((m) => m.phase === "break" && m.score.round === round)),
    );
    const first = clients[0].engine;
    assert.equal(first.read().winner, 0);
    assert(first.read().players[0].x > 0);
    for (const c of clients.slice(1)) assert.deepEqual(c.engine.snapshot(), first.snapshot());
    console.log("Round", round, "winner, movement and snapshots agree on all four clients.");
  }
  await until("results", () => clients.every((c) => c.messages.at(-1)?.phase === "results"));
  for (const c of clients) {
    const m = c.messages.at(-1);
    assert(m?.phase === "results" && m.score.wins[0] === 2);
    c.ws.send("ready");
  }
  await until("rematch", () => clients.every((c) => c.messages.at(-1)?.phase === "round"));
  clients[1].ws.close(1000);
  await until("bot replacement", () => clients[0].receivedMask === 2);
  console.log("Rematch and handoff to a bot verified.");
} finally {
  for (const ws of open) if (ws.readyState === 1) ws.close(1000);
}
