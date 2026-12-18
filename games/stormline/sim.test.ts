import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  createSim,
  interpolate,
  readState,
  type Input,
  type Vec,
} from "./sim.ts";

const bytes = readFileSync(new URL("engine.wasm", import.meta.url));
const wasm = new WebAssembly.Module(bytes);
const idle: Input = { x: 0, y: 0, dash: false, overload: false };

function circle(frame: number, sign = 1): Input {
  return {
    x: sign * Math.cos(frame / 60),
    y: sign * Math.sin(frame / 60),
    dash: frame % 150 === 1,
    overload: frame % 60 === 1,
  };
}

test("the precompiled Worker module and browser bytes replay identical snapshots", () => {
  assert.deepEqual(WebAssembly.Module.imports(wasm), []);
  const room = createSim(wasm, 2);
  const local = createSim(bytes, 2);
  for (let frame = 0; frame < 7200; frame++) {
    const a = circle(frame),
      b = circle(frame, -1);
    room.advance(a, b);
    local.advance(a, b);
    if (frame % 60 === 0) assert.deepEqual(room.bytes(), local.bytes());
  }
  assert.equal(room.read().status, "won");
  assert.deepEqual(readState(room.bytes().buffer), local.read());
  assert.throws(() => readState(room.bytes().slice(4).buffer), RangeError);
});

test("pilots retain dash heading, cooldown and arena limits, even with held input", () => {
  const sim = createSim(wasm, 1);
  const dash = { ...idle, x: -1, dash: true };
  const start = sim.step(dash, idle).pilots[0];
  assert.equal(start.cooldown, 2);
  assert.ok(start.dash > 0 && start.shield > 0);
  for (let i = 0; i < 11; i++) sim.advance({ ...dash, x: 1 }, idle);
  assert.ok(Math.abs(sim.read().pilots[0].x - 210) < 0.01);
  for (let i = 0; i < 100; i++) sim.advance(dash, idle);
  const wall = sim.read().pilots[0];
  assert.equal(wall.x, 29);
  assert.equal(wall.vx, 0);
  assert.equal(wall.dash, 0);
  assert.ok(wall.cooldown > 0);
});

test("both pilots can trigger a single shared overload that clears hostile shots", () => {
  const sim = createSim(wasm, 2);
  for (let frame = 0; frame < 1800; frame++) {
    const state = sim.step(
      { ...circle(frame), overload: false },
      { ...circle(frame, -1), overload: false },
    );
    if (state.charge < 100 || !state.bullets.some((b) => b.side === 2))
      continue;
    const fire = { ...idle, overload: true };
    const fired = sim.step(fire, fire);
    assert.equal(fired.overload, 4);
    assert.equal(fired.charge, 0);
    assert.ok(fired.bullets.every((b) => b.side !== 2));
    for (let i = 1; i < 240; i++) {
      const current = sim.step(fire, fire);
      assert.equal(current.charge, 0);
      assert.ok(current.overload < 4);
      assert.ok(
        current.pilots.every((p, side) => p.hp >= state.pilots[side].hp),
      );
    }
    assert.equal(sim.step(idle, idle).overload, 0);
    return;
  }
  assert.fail("did not fill the shared meter");
});

test("a dash turns incoming shots into fast return fire without duplicating them", () => {
  const sim = createSim(wasm, 2);
  let prev = sim.read();
  for (let i = 0; i < 6500; i++) {
    const s = sim.step(circle(i));
    const counter = s.bullets.find(
      (b) =>
        b.side === 3 &&
        prev.bullets.some((old) => old.id === b.id && old.side === 2),
    );
    if (counter) {
      assert.ok(s.pilots.some((p) => p.dash > 0));
      assert.equal(s.bullets.filter((b) => b.id === counter.id).length, 1);
      const moved = sim.step(idle).bullets.find((b) => b.id === counter.id);
      if (moved) {
        assert.ok(
          Math.abs(Math.hypot(moved.x - counter.x, moved.y - counter.y) - 13) <
            0.001,
        );
        return;
      }
      prev = sim.read();
    } else prev = s;
  }
  assert.fail("missing counterfire");
});

test("an idle duo loses and terminal state cannot be changed by more input", () => {
  const sim = createSim(wasm, 1);
  for (let i = 0; i < 3600; i++) sim.advance(idle, idle);
  const ended = sim.read();
  assert.equal(ended.status, "lost");
  assert.ok(ended.pilots.every((p) => p.hp === 0));
  assert.deepEqual(sim.step(circle(0), circle(0, -1)), ended);
});

test("in Abyss, a disabled pilot can drift toward a manual rescue but not self-revive", () => {
  const sim = createSim(wasm, 1, 2);
  let state = sim.read();
  for (let i = 0; i < 1500 && state.pilots.every((p) => p.hp > 0); i++)
    state = sim.step(idle, idle);
  const side = state.pilots.findIndex((p) => p.hp === 0);
  assert.notEqual(side, -1);
  for (let i = 0; i < 30; i++) state = sim.step(idle, idle);
  assert.equal(state.pilots[side].revive, 0);
  const approach = (p: Vec, q: Vec) => ({
    ...idle,
    x: Math.sign(q.x - p.x),
    y: Math.sign(q.y - p.y),
  });
  for (let i = 0; i < 200; i++) {
    const [a, b] = state.pilots;
    state = sim.step(approach(a, b), approach(b, a));
    const p = state.pilots[side];
    if (p.hp) {
      assert.equal(p.hp, 4);
      assert.ok(p.shield > 0);
      return;
    }
    assert.ok(Math.hypot(p.vx, p.vy) <= 95.01);
    if (i === 1) assert.ok(Math.hypot(p.vx, p.vy) > 0);
  }
  assert.fail("failed to rescue disabled pilot");
});

test("solo play reaches all enemy types, warnings and three boss phases in every mode", () => {
  for (const difficulty of [0, 1, 2]) {
    const sim = createSim(wasm, 2, difficulty);
    const kinds = new Set<number>(),
      phases = new Set<number>();
    let state = sim.read();
    let warned = false;
    for (let frame = 0; frame < 9000 && state.status === "playing"; frame++) {
      state = sim.step(circle(frame));
      assert.ok(state.combo >= 1 && state.combo <= 9);
      assert.ok(state.charge >= 0 && state.charge <= 100);
      for (const e of state.enemies) {
        kinds.add(e.kind);
        if (e.kind === 2 && e.tell > 0) warned = true;
        if (e.kind === 4) phases.add(Math.ceil((3 * e.hp) / e.maxHp));
      }
    }
    assert.equal(state.status, "won");
    assert.equal(state.wave, 4);
    assert.ok(warned);
    assert.deepEqual(kinds, new Set([0, 1, 2, 3, 4]));
    assert.deepEqual(phases, new Set([1, 2, 3]));
    assert.ok(state.enemies.every((e) => e.kind !== 4));
  }
});

test("snapshots interpolate by id across angle wrap without resurrecting old shots", () => {
  const sim = createSim(wasm, 1);
  const a = sim.step(idle, idle);
  const b = sim.step(idle, idle);
  a.pilots[0].angle = Math.PI - 0.1;
  b.pilots[0].angle = -Math.PI + 0.1;
  b.bullets.reverse();
  b.bullets[0].id += 1000;
  const mid = interpolate(a, b, 0.5);
  assert.ok(Math.abs(mid.pilots[0].angle - Math.PI) < 1e-5);
  assert.deepEqual(mid.bullets[0], b.bullets[0]);
  assert.equal(mid.bullets[1].x, (a.bullets[0].x + b.bullets[1].x) / 2);
});
