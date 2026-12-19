import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { MotionExports } from "./spirits.ts";

const module = new WebAssembly.Module(readFileSync(new URL("motion.wasm", import.meta.url)));

function spirit() {
  const solver = new WebAssembly.Instance(module).exports as MotionExports;
  const pose = new Float64Array(solver.memory.buffer, solver.pose(), 30);
  return { solver, pose };
}

test("each spirit keeps finite transforms in a fixed memory page through all actions", () => {
  assert.deepEqual(WebAssembly.Module.imports(module), []);
  for (let id = 0; id < 4; id++) {
    const { solver, pose } = spirit();
    const memory = solver.memory.buffer;
    assert.equal(memory.byteLength, 65536);
    for (let i = 0; i < 1200; i++) {
      const action = Math.floor(i / 60) % 5;
      solver.animate(id, i / 60, i % 29 ? 1 / 60 : 0.5, i % 2, action, (i % 60) / 60, i);
      assert.ok(pose.every(Number.isFinite));
      assert.ok(pose[0] >= 0 && pose[1] >= 0);
      assert.ok(pose[10] > 0 && pose[10] <= 1);
      assert.ok(Math.abs(pose[11]) <= 0.85);
    }
    assert.equal(solver.memory.buffer, memory);
  }
});

test("plant crouches, knockout spins and disappears, and the victor jumps with raised arms", () => {
  const { solver, pose } = spirit();
  solver.animate(0, 0, 0, 0, 0, 0, 0);
  assert.equal(pose[1], 0.0089);
  const height = pose[1];
  solver.animate(0, 0, 0, 0, 1, 0.14, 0);
  assert.ok(pose[1] < height);
  solver.animate(0, 0, 0, 0, 3, 0.325, 0);
  assert.equal(pose[3], 5);
  assert.ok(pose[2] > 0.3 && pose[1] > 0);
  solver.animate(0, 0, 0, 0, 3, 0.65, 0);
  assert.equal(pose[0], 0);
  assert.equal(pose[1], 0);
  solver.animate(0, 0, 0, 0, 4, Math.PI / 18, 0);
  assert.ok(pose[1] > height && pose[2] > 0.2);
  assert.ok(pose[17] < -2 && pose[23] > 2);
});

test("a ghost's dash leaves independent spring motion that settles after stopping", () => {
  const hero = spirit(),
    ghost = spirit();
  hero.solver.animate(2, 0, 0, 0, 0, 0, 0);
  const rest = hero.pose.slice();
  for (let i = 0; i < 12; i++) ghost.solver.animate(2, i / 60, 1 / 60, 1, 2, 0, 0);
  assert.deepEqual(hero.pose, rest);
  ghost.solver.animate(2, 0, 1 / 60, 0, 0, 0, 0);
  for (const i of [12, 26, 29]) assert.ok(Math.abs(ghost.pose[i] - rest[i]) > 0.01);
  for (let i = 0; i < 240; i++) ghost.solver.animate(2, 0, 1 / 60, 0, 0, 0, 0);
  assert.ok(ghost.pose.every((value, i) => Math.abs(value - rest[i]) < 0.00001));
});
