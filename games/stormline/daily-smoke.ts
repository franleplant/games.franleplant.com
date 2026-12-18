// Node 24 integration check for an isolated local Worker. Public queues must
// remain available to real players. Never connect this script to production.
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { dailyMission, findMatch, type QueueInfo, type RoomInfo, type Session } from "./network.ts";

const port = Number(process.argv.find((arg) => arg.startsWith("--port="))?.slice(7) ?? 8796);
assert(!process.argv.includes("--live"), "Daily queue tests are local only");
assert(Number.isInteger(port) && port > 0 && port <= 65535);
const location = new URL("http://127.0.0.1:4173/stormline/");

class LoopbackSocket extends WebSocket {
  constructor(url: string | URL, protocols: string | string[] = []) {
    const local = new URL(url);
    assert.equal(local.protocol, "ws:");
    assert.equal(local.hostname, "127.0.0.1");
    local.port = String(port);
    super(local, {
      protocols: typeof protocols === "string" ? [protocols] : protocols,
      headers: { Origin: location.origin },
    } as unknown as string[]);
  }
}
Object.assign(globalThis, { location, window: globalThis, WebSocket: LoopbackSocket });

type Pilot = {
  kit: number;
  queue?: QueueInfo;
  room?: RoomInfo;
  session: Session;
};
const pilots: Pilot[] = [];
const mission = 3 + (Math.floor(Date.now() / 86400000) % 12);
assert.equal(dailyMission(), mission);

function enter(kit: number): Pilot {
  const pilot: Pilot = {
    kit,
    session: findMatch(
      kit,
      (q) => {
        pilot.queue = q;
      },
      (info) => {
        if (info.status === "lobby") assert.deepEqual(info.connected, [true, true]);
        pilot.room = info;
      },
    ),
  };
  pilots.push(pilot);
  return pilot;
}

async function until(label: string, ready: () => boolean, timeout = 9_000) {
  const deadline = Date.now() + timeout;
  while (!ready()) {
    assert(
      Date.now() < deadline,
      "Timeout during " +
        label +
        ". " +
        pilots
          .map((p) => p.room?.message || p.room?.status || p.queue?.status || "connecting")
          .join(", "),
    );
    await sleep(25);
  }
}

async function waitForPartner(p: Pilot) {
  await until("queue entry", () => p.queue?.status === "waiting");
  assert.equal(p.room, undefined);
  assert.equal(p.queue!.mission, mission);
  const remaining = p.queue!.expires - Date.now();
  assert(remaining > 0 && remaining <= 61_000, "Expected a one-minute queue deadline");
}

async function pair(first: number, second: number) {
  const a = enter(first);
  await waitForPartner(a);
  const b = enter(second);
  await until("seating", () => a.room?.status === "lobby" && b.room?.status === "lobby");
  assert.notEqual(a.room!.side, b.room!.side);
  for (const p of [a, b]) {
    const room = p.room!;
    assert.equal(p.queue?.status, "matching");
    assert.equal(room.mission, mission);
    assert.deepEqual(room.connected, [true, true]);
    assert.deepEqual(room.ready, [false, false]);
    assert.equal(room.kits[room.side], p.kit);
    assert.deepEqual(room.kits, a.room!.kits);
  }
  return [a, b];
}

async function launch(a: Pilot, b: Pilot) {
  a.session.ready();
  await until("first vote", () => !!b.room?.ready[a.room!.side]);
  assert.equal(b.room!.status, "lobby");
  b.session.ready();
  await until("launch", () => a.room?.status === "playing" && b.room?.status === "playing");
  const start = a.session.sample()!;
  assert.equal(start.mission, mission);
  assert.deepEqual(
    start.pilots.map((p) => p.kit),
    a.room!.kits,
  );
  for (const p of [a, b]) {
    const side = p.room!.side;
    p.session.input({ x: side ? 1 : -1, y: 0, dash: !side, overload: false });
  }
  await until("movement on both screens", () =>
    [a, b].every((p) => {
      const s = p.session.sample()!;
      return (
        s.pilots[0].cooldown > 0 &&
        s.pilots[0].x < start.pilots[0].x &&
        s.pilots[1].x > start.pilots[1].x
      );
    }),
  );
}

try {
  const canceled = enter(5);
  await waitForPartner(canceled);
  canceled.session.close();
  await sleep(150);
  const [a, b] = await pair(1, 2);
  assert.equal(canceled.room, undefined);
  const [c, d] = await pair(3, 4);
  console.log("Queue cancellation and two separate daily lobbies passed.");
  await launch(a, b);
  assert.deepEqual(c.room?.ready, [false, false]);
  assert.equal(d.session.sample(), null);
  await launch(c, d);
  const time = c.session.sample()!.time;
  a.session.close();
  await until("partner departure", () => b.room?.status === "error");
  assert.match(b.room!.message, /disconnected/i);
  await until("unaffected second room", () => c.session.sample()!.time > time + 0.1);
  d.session.close();
  await until("second room closure", () => c.room?.status === "error");
  console.log(
    "Mission",
    mission,
    "matched the UTC date. Controls, kits, isolation and shutdown passed.",
  );
  if (process.argv.includes("--timeout")) {
    const waiting = enter(0);
    await waitForPartner(waiting);
    const expires = waiting.queue!.expires;
    await until("queue expiry", () => waiting.room?.status === "error", 70_000);
    assert(
      Date.now() >= expires - 1000 && Date.now() < expires + 6500,
      "Unexpected queue lifetime",
    );
    assert.match(waiting.room!.message, /No wingmate found/i);
    console.log("The waiting pilot received an expiry notice.");
  }
} finally {
  for (const p of pilots) p.session.close();
}
