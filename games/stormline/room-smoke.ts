// Node 24 smoke test against a running Worker. Use --rematch to wait for
// a complete run and --live to explicitly use the deployed arcade.
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { connect, createCode, type RoomInfo, type Session } from "./network.ts";
import { readState } from "./sim.ts";

const origin = process.argv.includes("--live")
  ? "https://games.franleplant.com"
  : "http://127.0.0.1:4173";
const code = createCode(2);

// Use the real browser client. Node accepts an options object to provide
// the Origin header a browser adds automatically during the upgrade.
const sockets: BrowserSocket[] = [];
class BrowserSocket extends WebSocket {
  frames: ArrayBuffer[] = [];
  constructor(url: string, protocol: string) {
    super(url, { protocols: [protocol], headers: { Origin: origin } } as unknown as string[]);
    sockets.push(this);
    this.addEventListener("error", (event) => {
      console.error("Room transport failed", (event as ErrorEvent).message);
    });
    this.addEventListener("message", ({ data }) => {
      if (data instanceof ArrayBuffer) this.frames.push(data);
    });
  }
}
Object.assign(globalThis, {
  WebSocket: BrowserSocket,
  location: new URL(origin),
  window: globalThis,
});

async function until(description: string, ready: () => boolean, timeout = 8000) {
  const end = Date.now() + timeout;
  while (!ready()) {
    assert(Date.now() < end, "Timed out waiting for " + description);
    await sleep(25);
  }
}

const infos: RoomInfo[] = [];
const sessions: Session[] = [];
function add(host = false) {
  const slot = sessions.length;
  const session = connect(code, host, (info) => (infos[slot] = info));
  sessions.push(session);
  return session;
}

try {
  const a = add(true);
  await until("host lobby", () => !!infos[0]);
  assert.equal(infos[0].status, "lobby", infos[0].message);
  assert.equal(infos[0].side, 0);
  a.ready();
  await until("first ready", () => infos[0].ready[0]);
  const b = add();
  await until("guest lobby", () => !!infos[1]);
  assert.equal(infos[1].status, "lobby", infos[1].message);
  assert.equal(infos[1].side, 1);
  assert.deepEqual(infos[1].connected, [true, true]);
  assert.deepEqual(infos[1].ready, [true, false]);
  add();
  await until("third pilot rejection", () => !!infos[2]);
  assert.match(infos[2].message, /full/i);
  b.ready();
  await until("starting signal", () => [0, 1].every((i) => infos[i].status === "playing"));
  // Clients render on independent clocks. Compare matching wire frames,
  // then wait for movement on both screens before checking controls.
  const start = readState(sockets[0].frames[0]);
  assert.deepEqual(sockets[0].frames[0], sockets[1].frames[0]);
  assert.equal(start.time, 0);
  a.input({ x: -1, y: 0, dash: true, overload: false });
  b.input({ x: 1, y: 0, dash: false, overload: false });
  if (!process.argv.includes("--live")) sockets[0].send('{"score":99999}');
  await until("moving ships", () =>
    [a.sample(), b.sample()].every(
      (state) =>
        state &&
        state.time > 0.25 &&
        state.pilots[0].x < start.pilots[0].x &&
        state.pilots[1].x > start.pilots[1].x,
    ),
  );
  const received = Math.min(sockets[0].frames.length, sockets[1].frames.length);
  assert(received >= 5);
  for (let i = 0; i < received; i++) assert.deepEqual(sockets[0].frames[i], sockets[1].frames[i]);
  const run = sockets[0].frames.slice(0, received).map(readState);
  assert(run.some((state) => state.pilots[0].cooldown > 0));
  assert(run.every((state) => state.pilots[1].cooldown === 0 && state.score !== 99999));
  console.log("Both pilots received identical snapshots and independent control.");
  if (process.argv.includes("--rematch")) {
    const neutral = { x: 0, y: 0, dash: false, overload: false };
    await until(
      "end of run",
      () => {
        a.input(neutral);
        b.input(neutral);
        return infos[0].status === "ended" && infos[1].status === "ended";
      },
      180000,
    );
    assert.deepEqual(a.sample(), b.sample());
    assert.notEqual(a.sample()!.status, "playing");
    console.log("Both pilots finished after", a.sample()!.time.toFixed(2), "s.");
    b.ready();
    await until("one rematch vote", () => infos[0].ready[1]);
    assert.equal(infos[0].status, "ended");
    const previousLength = sockets[0].frames.length;
    a.ready();
    await until("rematch", () => [0, 1].every((i) => infos[i].status === "playing"));
    const next = readState(sockets[0].frames[previousLength]);
    assert.equal(next.score, 0);
    assert.equal(next.time, 0);
    console.log("Both rematch votes started a fresh run.");
  }
  a.close();
  await until("wingmate departure", () => infos[1].status === "error");
  assert.match(infos[1].message, /disconnected/i);
  console.log("Clean room shutdown.");
} finally {
  for (const session of sessions) session.close();
}
