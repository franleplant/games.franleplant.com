// Node 24 smoke test against a running Worker. Use --rematch to wait for
// a complete run, --campaign to play chapter one and vote for chapter two,
// --storm to do the same on the remix, --legacy to also check V1 rooms,
// or --live to test the deployed arcade.
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import {
  connect,
  createCode,
  legacyProtocol,
  protocol,
  type RoomInfo,
  type Session,
} from "./network.ts";
import { readState, type Input, type State } from "./sim.ts";

const live = process.argv.includes("--live");
const port = Number(process.argv.find((arg) => arg.startsWith("--port="))?.slice(7) ?? 8796);
assert(Number.isInteger(port) && port > 0 && port <= 65535);
const origin = live ? "https://games.franleplant.com" : "http://127.0.0.1:4173";
const storm = process.argv.includes("--storm");
const campaign = storm || process.argv.includes("--campaign");
const mission = storm ? 15 : campaign ? 3 : 2;
const hostKit = storm ? 4 : 1;
const code = createCode(mission);

// Use the real browser client. Node accepts an options object to provide
// the Origin header a browser adds automatically during the upgrade.
const sockets: BrowserSocket[] = [];
class BrowserSocket extends WebSocket {
  frames: ArrayBuffer[] = [];
  constructor(url: string, protocol: string) {
    super(live ? url : url.replace(":8796/", ":" + port + "/"), {
      protocols: [protocol],
      headers: { Origin: origin },
    } as unknown as string[]);
    if (sockets.at(-1)?.readyState === WebSocket.CLOSED && !sockets.at(-1)!.frames.length)
      sockets.pop();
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

// Older clients send no kit and expect the original packed binary lengths.
// A V2 join must receive a useful error without taking the available seat.
if (process.argv.includes("--legacy")) {
  const host = live ? "wss://games.franleplant.com" : "ws://127.0.0.1:8796";
  const room = host + "/stormline/room/X" + createCode().slice(1) + "/";
  function old(role: string, version = legacyProtocol) {
    const ws = new BrowserSocket(room + role, version);
    ws.binaryType = "arraybuffer";
    const info: RoomInfo[] = [];
    ws.onmessage = ({ data }) => {
      if (typeof data === "string") info.push(JSON.parse(data));
    };
    return { ws, info };
  }
  try {
    const a = old("create");
    await until("legacy lobby", () => !!a.info.length);
    assert.equal(a.info[0].mission, 2);
    const other = old("join", protocol);
    await until("version mismatch", () => !!other.info.length);
    assert.match(other.info[0].message, /versions/i);
    const b = old("join");
    await until("legacy guest", () => !!b.info.length);
    a.ws.send("ready");
    b.ws.send("ready");
    await until("legacy frames", () => a.ws.frames.length > 5 && b.ws.frames.length > 5);
    for (let i = 0; i < 6; i++) {
      assert.deepEqual(a.ws.frames[i], b.ws.frames[i]);
      const f = new Float32Array(a.ws.frames[i]);
      assert.equal(f.length, 31 + f[9] * 10 + f[10] * 6);
    }
    a.ws.send("leave");
    console.log("V1 pilots kept their original mission and snapshot format.");
  } finally {
    for (const socket of sockets.splice(0)) socket.close();
  }
}

const infos: RoomInfo[] = [];
const sessions: Session[] = [];
function add(host = false) {
  const slot = sessions.length;
  const session = connect(code, host, (info) => (infos[slot] = info), host ? hostKit : 5);
  sessions.push(session);
  return session;
}

// Fly opposite sides of each objective using only public snapshots. Orbit the
// survival arena and the boss to keep the tether across incoming fire.
function steer(s: State, side: 0 | 1): Input {
  const p = s.pilots[side];
  const boss = s.enemies.find((e) => e.kind === 4);
  const target = s.beacon ?? boss ?? { x: 640, y: 360 };
  const angle = s.beacon && !storm ? 0 : s.waveTime * 1.1;
  const radius = (side ? 1 : -1) * (s.beacon ? 145 : boss ? 185 : 270);
  const dx = target.x + Math.cos(angle) * radius - p.x;
  const dy = target.y + Math.sin(angle) * radius - p.y;
  const length = Math.max(90, Math.hypot(dx, dy));
  return {
    x: dx / length,
    y: dy / length,
    dash: storm
      ? s.pilots.every((other) => !other.cooldown) && (!s.beacon || length > 260)
      : !s.beacon && !p.cooldown,
    overload: s.charge >= 100,
  };
}

try {
  const a = add(true);
  await until("host lobby", () => !!infos[0]);
  assert.equal(infos[0].status, "lobby", infos[0].message);
  assert.equal(infos[0].side, 0);
  assert.equal(infos[0].mission, mission);
  assert.equal(infos[0].kits[0], hostKit);
  a.ready();
  await until("first ready", () => infos[0].ready[0]);
  const b = add();
  await until("guest lobby", () => !!infos[1]);
  assert.equal(infos[1].status, "lobby", infos[1].message);
  assert.equal(infos[1].side, 1);
  assert.deepEqual(infos[1].connected, [true, true]);
  assert.deepEqual(infos[1].ready, [true, false]);
  assert.deepEqual(infos[1].kits, [hostKit, 5]);
  b.kit(2);
  await until("guest loadout", () => infos[0].kits[1] === 2);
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
  assert.equal(start.mission, mission);
  assert.deepEqual(
    start.pilots.map((p) => p.kit),
    [hostKit, 2],
  );
  a.input({ x: -1, y: 0, dash: true, overload: false });
  b.input({ x: 1, y: 0, dash: false, overload: false });
  if (!live) sockets[0].send('{"score":99999}');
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
  if (campaign || process.argv.includes("--rematch")) {
    const neutral = { x: 0, y: 0, dash: false, overload: false };
    await until(
      "end of run",
      () => {
        const s = a.sample()!;
        a.input(campaign ? steer(s, 0) : neutral);
        b.input(campaign ? steer(s, 1) : neutral);
        return infos[0].status === "ended" && infos[1].status === "ended";
      },
      180000,
    );
    assert.deepEqual(a.sample(), b.sample());
    assert.notEqual(a.sample()!.status, "playing");
    if (storm) {
      const pairedFrame = sockets[0].frames.findIndex((bytes) => readState(bytes).paired > 0);
      assert(pairedFrame >= 0, "Expected a paired dash in the Storm run");
      const pair = readState(sockets[0].frames[pairedFrame]);
      assert.equal(pair.mission, 15);
      assert(pair.paired <= Math.fround(0.6));
      assert.deepEqual(sockets[0].frames[pairedFrame], sockets[1].frames[pairedFrame]);
      console.log("Both pilots received the paired dash timer.");
    }
    console.log("Both pilots finished after", a.sample()!.time.toFixed(2), "s.");
    if (campaign) assert.equal(a.sample()!.status, "won");
    b.ready(campaign);
    await until("one rematch vote", () => infos[0].ready[1]);
    assert.equal(infos[0].status, "ended");
    assert.equal(infos[0].next[1], campaign);
    const previousLength = sockets[0].frames.length;
    a.ready();
    if (campaign) {
      await until("split vote", () => infos[1].ready[0]);
      assert.equal(infos[1].status, "ended");
      assert.deepEqual(infos[1].next, [false, true]);
      a.ready(true);
    }
    await until("rematch", () => [0, 1].every((i) => infos[i].status === "playing"));
    const next = readState(sockets[0].frames[previousLength]);
    assert.equal(next.score, 0);
    assert.equal(next.time, 0);
    assert.equal(next.mission, mission + Number(campaign));
    assert.deepEqual(
      next.pilots.map((p) => p.kit),
      [hostKit, 2],
    );
    console.log(
      storm
        ? "Both pilots advanced to Storm chapter two."
        : campaign
          ? "Both pilots advanced to chapter two."
          : "Both rematch votes started a fresh run.",
    );
  }
  a.close();
  await until("wingmate departure", () => infos[1].status === "error");
  assert.match(infos[1].message, /disconnected/i);
  console.log("Clean room shutdown.");
} finally {
  for (const session of sessions) session.close();
}
