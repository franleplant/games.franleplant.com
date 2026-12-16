import assert from "node:assert/strict";
import { test } from "node:test";
import { Run, finalWave } from "./game.ts";

function arena() {
  return new Run(540, 310, () => {});
}

test("Moonfang waits for the first cut and rewards the opening double", () => {
  const run = arena();
  for (let i = 0; i < 600; i++) run.step(1 / 60);
  assert.equal(run.time, 0);
  run.dash(run.enemies[1]);
  assert.equal(run.defeated, 2);
  assert.equal(run.score, 800);
  assert.equal(run.combo, 2);
  for (let i = 0; i < 60; i++) run.step(1 / 60);
  assert.equal(run.group, 2);
});

test("A thorn blocks the rest of a slash, removes one heart and resets the chain", () => {
  const run = arena();
  run.player = { x: 30, y: 110 };
  run.enemies = [
    run.make("wisp", { x: 100, y: 110 }),
    run.make("mage", { x: 300, y: 110 }),
  ];
  run.thorns.push({ x: 180, y: 110 });
  run.dash({ x: 310, y: 110 });
  assert.equal(run.defeated, 1);
  assert.equal(run.hearts, 2);
  assert.equal(run.combo, 0);
  assert.equal(run.player.x, 180);
});

test("A single cut can parry a fireball, break armor and heal on three kills", () => {
  const run = arena();
  run.hearts = 1;
  run.player = { x: 25, y: 180 };
  run.enemies = [80, 130, 240].map((x) => run.make("wisp", { x, y: 180 }));
  run.enemies.push(run.make("guard", { x: 320, y: 180 }));
  run.shots = [{ x: 180, y: 180, vx: 120, vy: 0 }];
  run.dash({ x: 360, y: 180 });
  assert.equal(run.hearts, 2);
  assert.equal(run.defeated, 3);
  assert.equal(run.enemies[0].hp, 1);
  assert.equal(run.shots.length, 0);
});

test("The Oni Lord needs four openings and cannot be hit between groups", () => {
  const run = arena();
  run.wave = finalWave;
  run.group = 1;
  const lord = run.make("lord", { x: 220, y: 110 });
  run.enemies = [lord, run.make("wisp", { x: 100, y: 110 })];
  run.player = { x: 24, y: 110 };
  run.dash(lord);
  assert.equal(lord.hp, 4);
  for (let n = 1; n <= 4; n++) {
    run.group = n;
    run.cooldown = 0;
    run.dash(lord);
    assert.equal(lord.hp, 4 - n);
    if (n < 4) {
      run.cooldown = 0;
      run.dash(lord);
      assert.equal(lord.hp, 4 - n);
    }
  }
  assert.equal(run.outcome, "win");
});

test("A successful boss cut gives time to clear the returning shield", () => {
  const run = arena();
  run.wave = finalWave;
  run.group = 1;
  const lord = run.make("lord", { x: 270, y: 94 });
  lord.age = 3;
  run.enemies = [lord];
  run.player = { x: 94, y: 94 };
  run.dash(lord);
  for (let i = 0; i < 90; i++) run.step(1 / 120);
  assert.equal(run.hearts, 3);
  assert.equal(lord.hp, 3);
});
