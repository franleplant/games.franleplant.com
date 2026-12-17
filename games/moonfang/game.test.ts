import assert from "node:assert/strict";
import { test } from "node:test";
import { Run, finalWave } from "./game.ts";
import { DashKeys } from "./keyboard.ts";

function arena() {
  return new Run(540, 310, () => {});
}

test("Direction taps and diagonal chords produce one dash without Space", () => {
  const keys = new DashKeys();
  keys.press("ArrowLeft");
  assert.deepEqual(keys.release("ArrowLeft"), { x: -1, y: 0 });
  keys.press("KeyW");
  keys.press("KeyD");
  assert.equal(keys.release("KeyW"), undefined);
  assert.deepEqual(keys.release("KeyD"), { x: 1, y: -1 });
  assert.equal(keys.release("KeyD"), undefined);
});

test("Space can aim alone or combine with movement without a second cut on release", () => {
  const keys = new DashKeys();
  keys.press("Space");
  assert.deepEqual(keys.release("Space"), { x: 0, y: 0 });
  keys.press("KeyW");
  keys.press("Space");
  assert.deepEqual(keys.release("Space"), { x: 0, y: -1 });
  assert.equal(keys.release("KeyW"), undefined);
  keys.press("KeyA");
  keys.clear();
  assert.equal(keys.release("KeyA"), undefined);
});

test("Mouse, touch and keyboard can take the opening double in either orientation", () => {
  for (const [w, h] of [
    [540, 310],
    [310, 660],
  ]) {
    for (const input of ["mouse", "touch", "space", "up", "diagonal"]) {
      const g = new Run(w, h, () => {});
      const enemy = g.enemies[1];
      const target =
        input === "touch" || input === "mouse"
          ? g.pointerTarget(
              { x: enemy.x + (input === "touch" ? 26 : 19), y: enemy.y },
              input === "touch" ? 18 : 9,
            )
          : g.direction(
              input === "diagonal" ? 1 : 0,
              input === "space" ? 0 : -1,
            );
      g.dash(target);
      assert.equal(g.defeated, 2, input);
    }
  }
});

test("A buffered dash follows the selected spirit as it moves during cooldown", () => {
  const g = arena();
  g.intro = false;
  g.cooldown = 0.25;
  g.enemies = [g.make("wisp", { x: 225, y: 88 })];
  g.dash(g.direction(0, -1));
  g.enemies[0].x += 64;
  for (let i = 0; i < 34; i++) g.step(1 / 120);
  assert.equal(g.defeated, 1);
  assert.equal(g.queued, undefined);
});

test("Keyboard targeting skips a blocked route and a shielded boss", () => {
  const g = arena();
  g.intro = false;
  g.player = { x: 100, y: 100 };
  const clear = g.make("wisp", { x: 390, y: 220 });
  g.enemies = [
    g.make("lord", { x: 155, y: 130 }),
    g.make("mage", { x: 205, y: 100 }),
    clear,
  ];
  g.thorns = [{ x: 165, y: 100 }];
  assert.equal(g.direction(1, 0), clear);
  assert.equal(g.direction(0, 0), clear);
});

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
