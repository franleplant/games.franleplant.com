import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Engine, FUSE_TICKS } from "./engine.ts";
import { BOMB, CRATE, DASH, DOWN, FLOOR, HZ, LEFT, RIGHT, STAR, UP, W } from "./types.ts";

const module = new WebAssembly.Module(readFileSync(new URL("engine.wasm", import.meta.url)));
function start(course: number) {
  const engine = new Engine(module);
  engine.rush(course);
  return engine;
}

// Record only player inputs. The engine handles every turn, pickup and blast.
function run(engine: Engine, ...legs: [ticks: number, direction: number, press?: number][]) {
  for (const [ticks, direction, press = 0] of legs) {
    for (let i = 0; i < ticks; i++) engine.step([direction | (i === 0 ? press : 0), 0, 0, 0]);
  }
  return engine.read();
}

function gold(engine: Engine) {
  const frame = engine.read();
  assert.equal(frame.winner, 0);
  assert.ok(frame.players[0].alive);
  assert.equal(frame.stars, 5);
  assert.ok(frame.items.every((item) => !item));
  assert.ok(frame.tick <= engine.rushGold(frame.rush - 1));
}

test("each course starts solo with five reachable floor pickups and a finite clock", () => {
  for (let course = 0; course < 3; course++) {
    const engine = start(course);
    const frame = engine.read();
    assert.equal(frame.rush, course + 1);
    assert.equal(frame.stars, 0);
    assert.deepEqual(
      frame.players.map((p) => p.alive),
      [true, false, false, false],
    );
    assert.equal(frame.items.filter((item) => item === STAR).length, 5);
    assert.ok(frame.items.every((item, i) => !item || frame.tiles[i] === FLOOR));
    const limit = engine.rushLimit(course);
    assert.ok(0 < engine.rushGold(course) && engine.rushGold(course) < limit && limit < 60 * HZ);
    assert.equal(run(engine, [limit - 1, 0]).winner, -2);
    const timeout = run(engine, [2, 0]);
    assert.equal(timeout.tick, limit);
    assert.equal(timeout.winner, -1);
    assert.ok(timeout.players[0].alive);
    engine.reset(1, 14, 1);
    assert.equal(engine.read().rush, 0);
    assert.ok(engine.read().players.every((p) => p.alive));
  }
});

test("Lotus Loop gold via the center shortcut and both outer straightaways", () => {
  const engine = start(0);
  run(engine, [36, RIGHT, DASH], [30, DOWN], [45, RIGHT], [15, UP]);
  run(engine, [51, DOWN, DASH], [41, LEFT], [50, LEFT, DASH]);
  gold(engine);
});

test("Twin Gates gold by collecting side stars while each gate bomb burns", () => {
  const engine = start(1);
  assert.equal(engine.read().tiles.filter((t) => t === CRATE).length, 2);
  const first = run(engine, [6, RIGHT, DASH], [15, DOWN], [30, DOWN, BOMB], [15, LEFT]);
  assert.equal(first.stars, 1);
  assert.equal(first.bombs.length, 1);
  run(engine, [17, 0], [15, RIGHT], [30, UP], [36, RIGHT, DASH], [45, DOWN]);
  const second = run(engine, [15, DOWN, BOMB], [23, LEFT]);
  assert.equal(second.stars, 3);
  assert.equal(second.bombs.length, 1);
  const clear = run(engine, [34, 0], [23, RIGHT], [15, UP]);
  assert.ok(!clear.tiles.includes(CRATE));
  assert.ok(clear.items.every((item) => !item || item === STAR));
  run(engine, [15, RIGHT], [15, DOWN], [15, RIGHT], [70, UP, DASH]);
  gold(engine);
});

test("Comet Cross gold through the gap between successive center waves", () => {
  const engine = start(2);
  run(engine, [82, RIGHT, DASH], [30, DOWN], [36, LEFT, DASH], [15, DOWN]);
  assert.equal(engine.read().stars, 3);
  run(engine, [45, RIGHT], [30, DOWN], [87, LEFT, DASH]);
  gold(engine);
});

test("Comet Cross gives a full fuse of warning and a stage blast ends the run", () => {
  const engine = start(2);
  const startWave = run(engine, [1, RIGHT, DASH]);
  assert.deepEqual(
    startWave.bombs.map((b) => b.cell),
    [2 * W + 2, 2 * W + 10],
  );
  assert.ok(startWave.bombs.every((b) => b.owner === 4 && b.fuse === FUSE_TICKS));
  assert.equal(startWave.forecast.eta[2], FUSE_TICKS);
  assert.equal(run(engine, [FUSE_TICKS - 1, 0]).winner, -2);
  const hit = run(engine, [1, 0]);
  assert.equal(hit.winner, -1);
  assert.ok(!hit.players[0].alive);
  assert.ok(hit.players.every((p) => !p.kills));
});

function loop(wait = 0) {
  const engine = start(0);
  run(
    engine,
    [wait, 0],
    [36, RIGHT, DASH],
    [30, DOWN],
    [45, RIGHT],
    [15, UP],
    [51, DOWN, DASH],
    [41, LEFT],
    [50, LEFT, DASH],
  );
  return engine.winningRun()!;
}

test("Wasm awards gold, silver and bronze on exact finish ticks and records only the race", () => {
  const best = loop();
  assert.equal(best.inputs.length, 255);
  assert.equal(best.medal, 3);
  assert.equal(best.inputs[0], RIGHT | DASH);
  assert.equal(best.inputs[1], RIGHT);
  assert.equal(loop(45).medal, 3);
  assert.equal(loop(46).medal, 2);
  assert.equal(loop(195).medal, 2);
  assert.equal(loop(196).medal, 1);
  assert.equal(start(0).winningRun(), undefined);
});

test("the saved ghost follows the original run and never alters the racing player or board", () => {
  const { inputs } = loop();
  const solo = start(0),
    live = start(0),
    reference = start(0);
  assert.equal(live.rush(0, inputs), inputs.length);
  assert.equal(live.wasm.ghost_split(5), inputs.length);
  for (const [tick, keys] of inputs.entries()) {
    assert.deepEqual(live.ghost(), reference.player(0));
    const input = tick < 80 ? DOWN : RIGHT;
    live.step([input]);
    solo.step([input]);
    reference.step([keys]);
    assert.deepEqual(live.snapshot(), solo.snapshot());
  }
  assert.equal(live.ghost(), undefined);
  assert.equal(live.read().winner, -2);
  live.reset(7, 14, 1);
  assert.equal(live.wasm.ghost_split(1), 0);
  assert.equal(live.ghost(), undefined);
});

test("corrupt, incomplete, wrong-course and padded replays cannot set a best", () => {
  const { inputs } = loop();
  const engine = start(0);
  for (const untrusted of [
    new Uint8Array(1201),
    inputs.slice(0, -1),
    inputs.with(42, 255),
    inputs.with(83, LEFT | RIGHT),
    new Uint8Array([...inputs, 0]),
  ]) {
    assert.equal(engine.rush(0, untrusted), 0);
    assert.equal(engine.ghost(), undefined);
    assert.deepEqual(engine.snapshot(), start(0).snapshot());
  }
  assert.equal(engine.rush(1, inputs), 0);
  assert.equal(engine.rush(0, inputs), 255);
  assert.equal(engine.wasm.memory.buffer.byteLength, 65536);
});
