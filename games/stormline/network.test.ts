import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import {
  applyVote,
  connect,
  createCode,
  dailyMission,
  difficultyOf,
  findMatch,
  newLobby,
  parseInput,
  protocol,
  roomPattern,
  type QueueInfo,
  type RoomInfo,
} from "./network.ts";

test("Stormline codes encode every mission without ambiguous characters", () => {
  for (let difficulty = 0; difficulty < 27; difficulty++) {
    for (let i = 0; i < 50; i++) {
      const code = createCode(difficulty);
      assert.match(code, roomPattern);
      assert.equal(difficultyOf(code), difficulty);
      assert.doesNotMatch(code, /[IO01]/);
    }
  }
  for (const code of ["", "ABC", "ABCDEF!", "ABCD01", "abcdef", "ABCDEF/join"])
    assert.doesNotMatch(code, roomPattern);
  for (const invalid of [-1, 0.5, NaN, Infinity, 27]) assert.throws(() => createCode(invalid));
});

test("Storm room prefixes encode the twelve remix chapters separately", () => {
  for (const [index, prefix] of Array.from("ABCDEFGHJKLMNPQRSTUVWXYZ23456789").entries())
    assert.equal(difficultyOf(prefix + "ABCDE"), index < 27 ? index : index % 15);
});

test("original room codes keep all three difficulty bands for V1 clients", () => {
  for (const [mode, prefix] of ["ABCDEFGHJK", "LMNPQRSTUVW", "XYZ23456789"].entries())
    for (const c of prefix) assert.equal(difficultyOf(c + "ABCDF", true), mode);
});

test("kits belong to the sending pilot and lock when that pilot votes", () => {
  const lobby = newLobby(3);
  const kit = (raw: string) => applyVote(lobby, 1, raw, false, false);
  for (const raw of ["kit:0", "kit:6", "kit:-1", "kit:00", "kit:1.5", "kit:5:0", '{"kit":3}'])
    assert.equal(kit(raw), null);
  for (const n of [1, 2, 3, 4, 5, 0]) {
    assert.equal(kit("kit:" + n), "update");
    assert.deepEqual(lobby.kits, [0, n]);
  }
  assert.equal(kit("kit:3"), "update");
  assert.equal(kit("ready"), "update");
  assert.equal(kit("kit:1"), null);
  assert.equal(kit("ready"), null);
  assert.equal(applyVote(lobby, 0, "kit:5", false, false), "update");
  assert.equal(applyVote(lobby, 0, "ready", false, false), "start");
  assert.deepEqual(lobby.kits, [5, 3]);
  assert.deepEqual(lobby.ready, [false, false]);
  assert.equal(applyVote(lobby, 0, "kit:1", false, true), null);
});

test("campaign advancement requires a server-confirmed win and two matching votes", () => {
  for (let mission = 0; mission < 27; mission++) {
    const lobby = newLobby(mission);
    assert.equal(applyVote(lobby, 0, "next", false, false), null);
    assert.equal(applyVote(lobby, 0, "next", true, true), null);
    if (mission < 3 || mission === 14 || mission === 26) {
      assert.equal(applyVote(lobby, 1, "next", true, false), null);
      assert.deepEqual(lobby, newLobby(mission));
      continue;
    }
    assert.equal(applyVote(lobby, 0, "next", true, false), "update");
    assert.equal(applyVote(lobby, 1, "ready", true, false), "update");
    assert.deepEqual(lobby.ready, [true, true]);
    assert.deepEqual(lobby.next, [true, false]);
    assert.equal(lobby.mission, mission);
    assert.equal(applyVote(lobby, 1, "next", true, false), "start");
    assert.deepEqual(lobby, newLobby(mission + 1));
  }
});

test("changing a next vote to retry restarts the same mission", () => {
  const lobby = newLobby(4);
  assert.equal(applyVote(lobby, 0, "ready", true, false), "update");
  assert.equal(applyVote(lobby, 1, "next", true, false), "update");
  assert.equal(applyVote(lobby, 1, "ready", true, false), "start");
  assert.deepEqual(lobby, newLobby(4));
});

test("room inputs normalize diagonal speed and preserve analog control", () => {
  const diagonal = parseInput("[1,-1,true,false]")!;
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.y) - 1) < 1e-6);
  assert.equal(diagonal.dash, true);
  assert.equal(diagonal.overload, false);
  assert.deepEqual(parseInput("[0.25,-0.5,false,true]"), {
    x: 0.25,
    y: -0.5,
    dash: false,
    overload: true,
  });
});

test("retry a failed handshake once, never reopen an occupied or closed room", () => {
  const connections: Socket[] = [];
  const updates: RoomInfo[] = [];
  const old = globalThis.WebSocket;
  class Socket {
    static OPEN = 1;
    readyState = 3;
    onclose!: (event: { code: number }) => void;
    onmessage!: (event: { data: string }) => void;
    constructor() {
      connections.push(this);
    }
    close() {}
  }
  const timers: (() => void)[] = [];
  const window = {
    setInterval: () => 0,
    setTimeout: (callback: () => void) => timers.push(callback),
  };
  Object.assign(globalThis, {
    WebSocket: Socket,
    window,
    location: new URL("https://example.test"),
  });
  try {
    const join = () => connect("ABCDEF", false, (info) => updates.push(info));
    join();
    connections[0].onclose({ code: 1006 });
    assert.equal(updates.length, 0);
    timers.shift()!();
    connections[1].onclose({ code: 1006 });
    assert.equal(updates[0].status, "error");
    join();
    connections[2].onclose({ code: 4000 });
    assert.equal(timers.length, 0);
    const canceled = join();
    connections[3].onclose({ code: 1006 });
    canceled.close();
    timers.shift()!();
    assert.equal(connections.length, 4);
    join();
    connections[4].onmessage({
      data: JSON.stringify({ status: "lobby", side: 1, connected: [true, true] }),
    });
    connections[4].onclose({ code: 1006 });
    assert.equal(timers.length, 0);
    assert.equal(updates.at(-1)?.status, "error");
  } finally {
    globalThis.WebSocket = old;
    for (const key of ["window", "location"]) Reflect.deleteProperty(globalThis, key);
  }
});

test("rooms discard malformed packets, simulated state and invalid actions", () => {
  for (const raw of [
    "{",
    "null",
    '{"score":99999}',
    "[1,1,0,0]",
    "[1,2,true,false]",
    "[1e999,0,true,false]",
    "[null,1,true,false]",
    '["1",1,true,false]',
    "[1,0,true,false,1000]",
    " ".repeat(129) + "[1,0,false,false]",
  ])
    assert.equal(parseInput(raw), null);
});

test("the daily rotates through the twelve campaign chapters at midnight UTC", () => {
  const day = 86_400_000;
  const start = Math.floor(Date.UTC(2026, 11, 18) / (day * 12)) * day * 12;
  for (let i = 0; i < 12; i++) {
    assert.equal(dailyMission(start + i * day), 3 + i);
    assert.equal(dailyMission(start + (i + 1) * day - 1), 3 + i);
  }
  assert.equal(dailyMission(start + 12 * day), 3);
});

// A queued pilot uses two connections during handoff. Drive them separately
// so a late callback on one cannot undo a cancellation or a successful match.
function dailyClient(t: TestContext) {
  const connections: Socket[] = [];
  const updates: RoomInfo[] = [];
  const queueUpdates: QueueInfo[] = [];
  const original = globalThis.WebSocket;
  class Socket {
    static OPEN = 1;
    readyState = Socket.OPEN;
    url: URL;
    protocols: string[];
    sent: string[] = [];
    onmessage?: (event: { data: string }) => void;
    onclose?: (event: { code: number; reason: string }) => void;
    constructor(url: string, protocols: string | string[]) {
      this.url = new URL(url);
      this.protocols = Array.isArray(protocols) ? protocols : [protocols];
      connections.push(this);
    }
    receive(data: unknown) {
      this.onmessage?.({ data: JSON.stringify(data) });
    }
    send(data: string) {
      assert.equal(this.readyState, Socket.OPEN);
      this.sent.push(data);
    }
    close() {
      this.readyState = 3;
    }
    disconnect(code = 1000, reason = "") {
      this.close();
      this.onclose?.({ code, reason });
    }
  }
  Object.assign(globalThis, {
    WebSocket: Socket,
    window: globalThis,
    location: new URL("https://example.test/stormline/"),
  });
  t.after(() => {
    globalThis.WebSocket = original;
    for (const key of ["window", "location"]) Reflect.deleteProperty(globalThis, key);
  });
  const session = findMatch(
    4,
    (q) => queueUpdates.push(q),
    (room) => updates.push(room),
  );
  t.after(() => session.close());
  const queue = connections[0];
  const mission = dailyMission(),
    expires = Date.now() + 60_000;
  const token = "1234567890abcdef".repeat(2);
  queue.receive({ status: "waiting", mission, expires });
  function match(host: boolean, selectedMission = mission) {
    queue.receive({
      status: "matching",
      mission: selectedMission,
      expires: Date.now() + 10_000,
      token,
      host,
    });
    return connections[1];
  }
  function lobby(side: 0 | 1, both: boolean): RoomInfo {
    return {
      ...newLobby(mission),
      kits: [4, 4],
      status: "lobby",
      side,
      connected: [true, both],
      message: "",
    };
  }
  return { connections, session, queue, updates, queueUpdates, match, token, lobby };
}

test("canceling a daily search ignores late matches and socket errors", (t) => {
  const { session, connections, queue, updates, queueUpdates, match } = dailyClient(t);
  assert.equal(queue.url.pathname, "/stormline/room/daily");
  assert.equal(queueUpdates.at(-1)?.status, "waiting");
  session.close();
  session.close();
  assert.equal(queue.readyState, 3);
  match(true);
  queue.disconnect(1006);
  assert.equal(connections.length, 1);
  assert.equal(queueUpdates.at(-1)?.status, "waiting");
  assert.deepEqual(updates, []);
});

test("daily cancellation during handoff releases both sockets without entering a lobby", (t) => {
  const { session, queue, updates, match, lobby } = dailyClient(t);
  const pair = match(true);
  session.close();
  assert.equal(queue.readyState, 3);
  assert.equal(pair.readyState, 3);
  pair.receive(lobby(0, true));
  assert.deepEqual(updates, []);
});

test("a malformed match ticket cannot open a room", (t) => {
  const { connections, queue, updates } = dailyClient(t);
  queue.receive({
    status: "matching",
    mission: dailyMission(),
    expires: Date.now() + 10_000,
    host: false,
    // An array stringifies to its only element, but is not a valid token.
    token: ["1234567890abcdef".repeat(2)],
  });
  assert.equal(queue.readyState, 3);
  assert.equal(connections.length, 1);
  assert.equal(updates.at(-1)?.status, "error");
});

test("a search spanning UTC midnight uses the server's chapter at pairing", (t) => {
  const { match, queueUpdates, updates, lobby } = dailyClient(t);
  const mission = dailyMission(Date.now() + 86_400_000);
  const pair = match(false, mission);
  assert.equal(queueUpdates.at(-1)?.mission, mission);
  pair.receive({ ...lobby(1, true), mission });
  assert.equal(updates[0].mission, mission);
});

test("a failed daily room closes the queue and reports exactly one error", (t) => {
  const { queue, updates, match } = dailyClient(t);
  const pair = match(true);
  pair.receive({ status: "error", message: "Seat expired" });
  assert.equal(pair.readyState, 3);
  assert.equal(queue.readyState, 3);
  pair.disconnect();
  queue.disconnect();
  assert.deepEqual(
    updates.map((r) => r.status),
    ["error"],
  );
  assert.ok(updates[0].message);
});

test("the daily watchdog closes a silent room after the search and handoff windows", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { queue, updates, match } = dailyClient(t);
  t.mock.timers.tick(59_999);
  const pair = match(true);
  t.mock.timers.tick(10_000);
  assert.equal(updates.length, 0);
  t.mock.timers.tick(1);
  assert.equal(pair.readyState, 3);
  assert.equal(queue.readyState, 3);
  assert.equal(updates.at(-1)?.status, "error");
});

test("a missing guest after ticket redemption releases the host within 12 seconds", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { queue, updates, match, lobby } = dailyClient(t);
  const pair = match(true);
  pair.receive(lobby(0, false));
  queue.disconnect();
  t.mock.timers.tick(11_999);
  assert.equal(updates.length, 0);
  t.mock.timers.tick(1);
  assert.equal(pair.readyState, 3);
  assert.equal(updates.at(-1)?.status, "error");
});

for (const host of [true, false]) {
  const role = host ? "create" : "join";
  test(`daily ${role} keeps the ticket out of the URL and waits for both players`, (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { session, queue, updates, queueUpdates, match, token, lobby } = dailyClient(t);
    const pair = match(host);
    assert.equal(queueUpdates.at(-1)?.status, "matching");
    assert.ok(!JSON.stringify(queueUpdates).includes(token));
    assert.equal(pair.url.pathname, "/stormline/room/pair/" + role);
    assert.equal(pair.url.search, "?kit=4");
    assert.deepEqual(pair.protocols, [protocol, "key." + token]);
    assert.ok(!queue.sent.includes("seated"));
    if (host) {
      pair.receive(lobby(0, false));
      pair.receive(lobby(0, false));
      assert.equal(queue.sent.filter((m) => m === "seated").length, 1);
    }
    session.ready();
    session.kit(5);
    assert.deepEqual(pair.sent, []);
    assert.deepEqual(updates, []);
    const both = lobby(host ? 0 : 1, true);
    // The queue's clean shutdown may precede the guest's first room update.
    if (!host) queue.disconnect();
    pair.receive(both);
    if (host) queue.disconnect();
    t.mock.timers.tick(70_000);
    assert.deepEqual(updates, [both]);
    session.ready();
    session.kit(5);
    assert.deepEqual(pair.sent, ["ready", "kit:5"]);
    pair.receive({ ...both, status: "playing" });
    session.input({ x: 1, y: 0, dash: true, overload: false });
    assert.equal(pair.sent.at(-1), "[1,0,true,false]");
    session.close();
    assert.equal(pair.readyState, 3);
  });
}

test("a daily search expiring on the server releases the queue and never opens a room", (t) => {
  const { queue, connections, updates, match } = dailyClient(t);
  queue.receive({ status: "error", message: "No pilots found in sixty seconds." });
  queue.disconnect(4000, "Search expired");
  match(true);
  assert.equal(connections.length, 1);
  assert.deepEqual(
    updates.map((r) => r.status),
    ["error"],
  );
  assert.match(updates[0].message, /pilots/);
});
