import assert from "node:assert/strict";
import test from "node:test";
import {
  connect,
  createCode,
  difficultyOf,
  parseInput,
  roomPattern,
  type RoomInfo,
} from "./network.ts";

test("Stormline codes encode the host difficulty without ambiguous characters", () => {
  for (const difficulty of [0, 1, 2]) {
    for (let i = 0; i < 50; i++) {
      const code = createCode(difficulty);
      assert.match(code, roomPattern);
      assert.equal(difficultyOf(code), difficulty);
      assert.doesNotMatch(code, /[IO01]/);
    }
  }
  for (const code of ["", "ABC", "ABCDEF!", "ABCD01", "abcdef", "ABCDEF/join"])
    assert.doesNotMatch(code, roomPattern);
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
