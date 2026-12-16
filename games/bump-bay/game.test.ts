import test from "node:test";
import assert from "node:assert/strict";
import { length, newRound, pegs, polar, range, resolve, rings, validMove } from "./game.ts";
import type { Point } from "./game.ts";
import { applyAction, enter, roomPattern, view } from "./room.ts";
import type { Room } from "./room.ts";
import worker from "./worker.ts";
const idle = { x: 0, y: 0 };
const charge = { x: range, y: 0 };
const dodge = { x: 0, y: 162 };
function joined() {
  const host = enter(undefined, "create", "host");
  if (typeof host === "string") assert.fail(host);
  const { room } = host;
  const guest = enter(room, "join", "guest");
  if (typeof guest === "string") assert.fail(guest);
  return room;
}
const play = (room: Room, side: 0 | 1, move: Point, serial = room.serial) =>
  applyAction(room, side, { type: "move", serial, move });

test("a direct hit wins, a sidestep punishes it and a double splash draws", () => {
  const game = newRound();
  assert.equal(resolve(game, [charge, idle]).point, 0);
  assert.equal(resolve(game, [charge, dodge]).point, 1);
  const draw = resolve(game, [charge, { x: -range, y: 0 }]);
  assert.equal(draw.point, "tie");
  assert.deepEqual(draw.game, newRound(2));
  assert.deepEqual(game, newRound());
});

test("tide only advances if both survive and center breaks a final tie", () => {
  const game = newRound();
  const tide = resolve(game, [{ x: -120, y: 0 }, idle], true);
  assert.equal(tide.point, 1);
  assert.deepEqual(tide.frames.at(-1)?.out, [false, false]);
  const last = { ...game, turn: rings.length - 1 };
  assert.equal(resolve(last, [idle, idle]).point, "tie");
  assert.equal(resolve(last, [{ x: 21, y: 0 }, idle]).point, 0);
  assert.equal(resolve(game, [idle, idle]).game.turn, 1);
});

test("a buoy reflects a shot and the replay matches the server simulation", () => {
  const game = newRound();
  const move = { x: 154.5, y: 205.5 };
  const trace = resolve(game, [move, idle], true);
  assert.deepEqual(trace.game, resolve(game, [move, idle]).game);
  assert(trace.frames.some((frame) => frame.hits.some((p) => p.y === 137)));
  assert(trace.frames.at(-1)!.positions[0].y < 0);
  assert.deepEqual(pegs({ ...game, turn: 1 }), pegs(game));
});

test("arbitrary legal shots stay finite and playback does not change results", () => {
  let current = newRound();
  for (let i = 1; i <= 250; i++) {
    const a = polar(i * 8.566, (i * 39) % 347),
      b = polar(i * 2.12, (i * 55) % 347);
    const result = resolve(current, [a, b], true);
    assert.deepEqual(result.game, resolve(current, [a, b]).game);
    for (const p of result.game.positions) {
      assert(Number.isFinite(length(p)));
      if (result.game.winner === null) assert(length(p) <= rings[result.game.turn]);
    }
    current = result.game.winner === null ? result.game : newRound();
  }
});

test("private room admission, stale resume, and duplicate seat protection", () => {
  assert(roomPattern.test("23A4BC"));
  assert(!roomPattern.test("123IO4"));
  assert.equal(typeof enter(undefined, "join", "guest"), "string");
  const room = joined();
  assert.equal(typeof enter(room, "create", "new"), "string");
  assert.equal(typeof enter(room, "join", "new"), "string");
  assert.equal(typeof enter(room, "resume", "new"), "string");
  assert.deepEqual(enter(room, "resume", "guest"), { room, side: 1 });
  assert.equal(applyAction(room, 1, { type: "leave" }), "leave");
});

test("server conceals both seat keys and pending moves, blocks repeats and old turns", () => {
  const room = joined();
  assert.equal(play(room, 0, charge), "update");
  assert.equal(play(room, 0, dodge), null);
  const visible = view(room, 1, [true, true]);
  assert.deepEqual(visible.ready, [true, false]);
  assert.equal(visible.shot, undefined);
  assert(!("keys" in visible || "choices" in visible));
  assert.deepEqual(play(room, 1, idle), { from: newRound(), moves: [charge, idle] });
  assert.deepEqual(room.match.score, [1, 0]);
  assert.equal(play(room, 0, charge, 1), null);
  assert.deepEqual(room.choices, [null, null]);
});

test("move validation rejects untrusted data and only retains the vector", () => {
  const room = joined();
  for (const move of [
    null,
    1,
    "",
    {},
    [1, 0],
    { x: "1", y: 0 },
    { x: Infinity, y: 1 },
    { x: NaN, y: 0 },
    { x: 346, y: 2 },
  ]) {
    assert(!validMove(move));
    assert.equal(applyAction(room, 0, { type: "move", serial: 1, move }), null);
  }
  applyAction(room, 0, { type: "move", serial: 1, move: { ...charge, extra: "unexpected" } });
  assert.deepEqual(room.choices, [charge, null]);
  assert.equal(applyAction(room, 0, { type: "again", serial: 1 }), null);
});

test("three points end a match, rematch needs both votes and preserves seats", () => {
  const room = joined();
  room.match = newRound(1, [2, 1]);
  play(room, 0, charge);
  play(room, 1, idle);
  assert.equal(room.match.winner, 0);
  assert.equal(play(room, 1, idle), null);
  const again = { type: "again", serial: room.serial };
  assert.equal(applyAction(room, 1, again), "update");
  assert.equal(applyAction(room, 1, again), null);
  assert.equal(room.match.winner, 0);
  applyAction(room, 0, again);
  assert.deepEqual(room.match, newRound());
  assert.deepEqual(room.keys, ["host", "guest"]);
  assert.deepEqual(room.replay, [false, false]);
});

test("Worker validates origin, path and WebSocket protocol before routing", async () => {
  let reached = "";
  const env = {
    ARCADE_ORIGIN: "https://games.franleplant.com",
    BAYS: {
      getByName(name: string) {
        return {
          async fetch() {
            reached = name;
            return new Response("ok");
          },
        };
      },
    },
  };
  const headers = {
    Origin: env.ARCADE_ORIGIN,
    Upgrade: "websocket",
    "Sec-WebSocket-Protocol": "bay-v1, key." + "a".repeat(32),
  };
  const url = env.ARCADE_ORIGIN + "/bump-bay/room/23A4BC/create";
  const call = async (path: string, extra: Record<string, string>) =>
    (await worker.fetch(new Request(path, { headers: { ...headers, ...extra } }), env)).status;
  assert.equal(await call(url, { Origin: "http://localhost:4173" }), 403);
  assert.equal(await call(url + "/extra", {}), 404);
  assert.equal(await call(url, { Upgrade: "" }), 426);
  assert.equal(await call(url, { "Sec-WebSocket-Protocol": "unknown" }), 400);
  assert.equal(reached, "");
  assert.equal(await call(url, {}), 200);
  assert.equal(reached, "23A4BC");
});
