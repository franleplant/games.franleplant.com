import assert from "node:assert/strict";
import { test } from "node:test";
import { Run, distance } from "./game.ts";
import { gardens } from "./gardens.ts";
import { save, costume, type Records } from "./records.ts";

const idle = { x: 0, z: 0 };
function wait(r: Run, seconds: number) {
  for (let frame = 0; frame < Math.ceil(seconds * 90); frame++) r.tick(1 / 90, idle);
}
function hop(r: Run, id: number) {
  const to = r.steps[id];
  for (let i = 0; i < 750; i++) {
    if (r.ground === to) return;
    r.tick(1 / 90, { ...idle, target: id });
  }
  assert.fail(`No landing from ${r.ground.id} to ${id} at ${r.time.toFixed(1)}`);
}

// Directions follow the authored island order, including round trips from every
// optional butterfly. Use the same movement and cooldowns as the playable game.
const tours = [
  [2, 4, 2, 1, 6, 8, 10, 12, 11, 9, 7, 3, 5, 3, 7, 9, 11, 13, 14],
  [3, 0, 4, 5, 6, 7, 6, 5, 4, 0, 1, 2, 8, 9, 10, 11, 10, 9, 12, 13, 15, 16, 17],
  [1, 3, 7, 8, 7, 3, 9, 11, 13, 2, 1, 4, 5, 6, 5, 4, 10, 12, 14, 15, 18, 20, 21],
  [
    3, 1, 4, 6, 7, 13, 12, 11, 14, 15, 16, 10, 5, 8, 9, 8, 5, 10, 17, 18, 19, 18, 17, 21, 22, 23,
    24,
  ],
  [
    1, 4, 13, 12, 14, 15, 16, 17, 23, 25, 24, 19, 20, 21, 22, 21, 20, 19, 8, 9, 10, 6, 5, 2, 0, 3,
    7, 18, 25, 26, 27,
  ],
  [
    1, 2, 4, 6, 8, 6, 4, 10, 12, 14, 16, 14, 12, 18, 20, 21, 20, 19, 13, 11, 5, 7, 9, 7, 5, 11, 13,
    15, 17, 15, 13, 23, 25, 26, 27, 28,
  ],
];
for (const [index, g] of gardens.entries()) {
  test(g.name + " can be completed with all three butterflies", () => {
    const r = new Run(index);
    assert.equal(r.available(r.steps.at(-2)!), false);
    assert.equal(r.available(r.steps.at(-1)!), false);
    for (const id of tours[index]) {
      hop(r, id);
      const s = r.ground;
      if ((s.kind === "bell" && !s.lit) || s.wisp) {
        wait(r, r.charge + 0.01);
        r.chime();
      }
      if (s.kind === "wing" || s.kind === "bell") wait(r, 0.7);
    }
    assert.equal(r.wings, 3);
    assert.equal(r.bells, 3);
    assert.ok(r.won);
    const elapsed = r.time;
    wait(r, 1);
    assert.equal(r.time, elapsed);
  });
}

test("Holding forward reaches the first shrine and a mid-hop chime rings it exactly once", () => {
  const r = new Run(0);
  wait(r, 3);
  assert.equal(r.time, 0);
  for (let i = 0; i < 45; i++) r.tick(1 / 90, { x: 0, z: -1 });
  assert.ok(r.flight);
  assert.ok(r.player.y > 1);
  r.chime();
  wait(r, 2);
  r.chime();
  assert.equal(r.bells, 1);
  assert.equal(r.cues.filter((c) => c === "bell").length, 1);
  assert.ok(!r.canReach(r.steps.at(-2)!));
});

test("A lily carries the rabbit while it waits for the next landing", () => {
  const r = new Run(1);
  hop(r, 1);
  const offset = distance(r.player, r.ground);
  wait(r, 2);
  assert.ok(Math.abs(distance(r.player, r.ground) - offset) < 1e-8);
  hop(r, 2);
  assert.equal(r.ground.id, 2);
});
test("Sinking rocks send the rabbit back to its last safe island with finds intact", () => {
  const r = new Run(3);
  hop(r, 3);
  hop(r, 1);
  wait(r, 3);
  assert.equal(r.falls, 1);
  assert.equal(r.ground.id, 3);
  assert.equal(r.wings, 1);
  assert.ok(r.steps[1].hidden);
  wait(r, 2);
  assert.ok(r.canReach(r.steps[1]));
});

test("Wisps cause a recovery unless scattered, and respawn gives temporary protection", () => {
  const r = new Run(2);
  hop(r, 1);
  wait(r, 3.9);
  assert.equal(r.falls, 1);
  assert.equal(r.ground.id, 1);
  r.chime();
  assert.ok(r.ground.disabled > 0);
  wait(r, 2.3);
  assert.equal(r.falls, 1);
});

test("Replays keep independent records for time, clean finishes and butterfly count", () => {
  const records: Records = [];
  const r = new Run(0);
  r.time = 51;
  r.wings = 3;
  r.falls = 1;
  save(records, r);
  assert.equal(records.length, 0);
  r.won = true;
  save(records, r);
  r.time = 42;
  r.wings = 2;
  r.falls = 0;
  save(records, r);
  assert.deepEqual(records[0], { time: 42, wings: 3, clean: true });
  r.level = 1;
  r.wings = 3;
  save(records, r);
  assert.equal(costume(records), 1);
});
