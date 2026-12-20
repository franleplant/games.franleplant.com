import assert from "node:assert/strict";
import { test } from "node:test";
import { Fight, dist, start } from "./combat.ts";
import { FightClock } from "./clock.ts";
import { Controls, Movement } from "./selection.ts";
import { duelHint, finishingCut, recovering } from "./rhythm.ts";

const firstFight = () => new Fight(start(false, false, 4223), { x: 9, z: 5.48 });
const neutral = { x: 0, z: 0 };
function until(f: Fight, done: () => boolean) {
  for (let t = 0; t < 900 && !done(); t++) f.tick(1 / 120, neutral);
  assert.ok(done());
}

test("a single directional keydown walks immediately and either physical key can sustain it", () => {
  const movement = new Movement();
  for (const [key, arrow, x, z] of [
    ["KeyW", "ArrowUp", 0, -1],
    ["KeyA", "ArrowLeft", -1, 0],
    ["KeyS", "ArrowDown", 0, 1],
    ["KeyD", "ArrowRight", 1, 0],
  ] as const) {
    const f = firstFight();
    const before = { ...f.hero };
    assert.equal(movement.down(key), true);
    f.tick(1 / 60, movement.direction);
    assert.equal(Math.sign(f.hero.x - before.x), x);
    assert.equal(Math.sign(f.hero.z - before.z), z);
    movement.down(arrow);
    movement.up(key);
    assert.deepEqual(movement.direction, { x, z });
    movement.clear();
    assert.deepEqual(movement.direction, neutral);
  }
  assert.equal(movement.down("Space"), false);
});

test("a second thumb can't hijack the stick and a lost touch leaves no drift", () => {
  const movement = new Movement();
  movement.steer(9, 2, 3);
  assert.deepEqual(movement.direction, neutral);
  movement.steer(9, 30, -40);
  assert.equal(movement.steer(2, -8, 0), undefined);
  assert.equal(movement.release(2), false);
  assert.deepEqual(movement.direction, { x: 0.6, z: -0.8 });
  movement.clear();
  assert.equal(movement.release(9), false);
  assert.deepEqual(movement.direction, neutral);
});

test("walking scales with thumb travel while aiming and keyboard speed stay full", () => {
  const move = new Movement();
  const walk = () => {
    const f = firstFight();
    const from = { ...f.hero };
    for (let i = 0; i < 30; i++) f.tick(1 / 120, move.walk);
    const travelled = dist(from, f.hero);
    assert.ok(Math.abs(f.hero.step - (18 * travelled) / 7) < 1e-8);
    return travelled;
  };
  move.down("KeyW");
  const full = walk();
  assert.ok(Math.abs(full - 1.75) < 1e-8);
  move.down("KeyD");
  assert.ok(Math.abs(walk() - full) < 1e-8);
  for (const radius of [34, 37.05, 48]) {
    for (const px of [4, 7, 9, 15, radius * 0.7, 54]) {
      move.steer(1, 0, -px, radius);
      const speed = Math.max(0, Math.min(1, (px - 7) / (radius * 0.7 - 7)));
      assert.ok(Math.abs(walk() - full * speed) < 1e-8);
      assert.equal(move.direction.z, px <= 7 ? 0 : -1);
    }
  }
});

test("a second tap on the same rim dashes once, never on a drag, release loss or regrip", () => {
  const move = new Movement();
  const first = () => {
    move.clear();
    move.steer(1, 0, -32, 38, 0);
    assert.equal(move.takeDash(), false);
  };
  const second = (time = 210, z = -30) => {
    move.steer(2, 3, z, 38, time);
    return move.takeDash();
  };
  first();
  move.release(1, 64);
  assert.ok(second());
  assert.ok(!move.takeDash());
  for (const cancel of [
    () => move.release(1),
    () => move.release(1, 190),
    () => {
      move.steer(1, 2, 0);
      move.release(1, 70);
    },
    () => {
      move.release(1, 70);
      move.clear();
    },
  ]) {
    first();
    cancel();
    assert.ok(!second());
  }
  first();
  move.release(1, 70);
  assert.ok(!second(300));
  first();
  move.release(1, 70);
  assert.ok(!second(150, 30));
});

test("a two-thumb flank initiated 200 ms after the first prompt lands at 30–144 Hz", () => {
  const move = new Movement();
  move.steer(1, 0, -32, 37.05);
  for (const bounds of [
    { x: 3.765, z: 7.4 },
    { x: 9, z: 5.48 },
  ]) {
    for (const fps of [30, 60, 90, 120, 144]) {
      const f = new Fight(start(false, false, 4223), bounds);
      const clock = new FightClock();
      const frame = () => clock.advance(f, 1 / fps, move.walk);
      clock.advance(f, 0.25, neutral);
      for (let i = 0; i < fps && !f.canFlank; i++) frame();
      assert.ok(f.canFlank);
      for (let i = 0; i < Math.ceil(fps * 0.2); i++) frame();
      assert.ok(f.canFlank);
      const u = f.rival!;
      if (bounds.x === 9) assert.ok(dist(f.hero, u) > 4.5);
      f.begin();
      f.mark(u.id);
      for (let i = 0; i < Math.ceil(fps * 0.065); i++) frame();
      f.release();
      for (let i = 0; i < Math.ceil(fps * 0.12); i++) frame();
      assert.ok(u.stun > 0);
      assert.equal(f.run.score, 238);
      assert.equal(f.damageTaken, 0);
    }
  }
});

test("earned reach expires and cannot backstab through a wound or from the front", () => {
  for (const action of ["late", "hurt", "turn", "interrupted"]) {
    const f = firstFight();
    const u = f.rival!;
    until(f, () => u.wind > 0);
    const spot = (r: number) => ({
      x: u.x + Math.sin(u.face + Math.PI / 2) * r,
      z: u.z + Math.cos(u.face + Math.PI / 2) * r,
    });
    Object.assign(f.hero, spot(5));
    assert.equal(f.canFlank, false);
    Object.assign(f.hero, spot(4.4));
    f.tick(1 / 120, neutral);
    Object.assign(f.hero, spot(5));
    assert.ok(f.canFlank);
    if (action === "late") for (let i = 0; i < 25; i++) f.tick(1 / 120, neutral);
    if (action === "hurt") f.hurt(true);
    if (action === "turn") Object.assign(f.hero, u.aim);
    if (action === "interrupted") {
      f.quick();
      f.hurt(true);
      until(f, () => !f.dash);
      assert.equal(u.hp, u.max);
    }
    assert.equal(f.canFlank, false);
  }
});

test("the opening Fox yields at walking speed after a close dodge, then plants for the bind", () => {
  const f = new Fight(start(false, false, 4223), { x: 3.765, z: 7.4 });
  const u = f.rival!;
  for (let i = 0; i < 10; i++) f.tick(1 / 120, neutral);
  assert.ok(f.evade({ x: 2.134, z: -1.464 }));
  for (let i = 0; i < 96; i++) {
    const from = { ...u };
    f.tick(1 / 120, neutral);
    assert.ok(dist(from, u) <= 6.4 / 120 + 1e-8);
  }
  assert.ok(dist(u, f.hero) >= 1.6 && dist(u, f.hero) <= 1.84);
  until(f, () => f.canParry);
  assert.ok(f.parry());
  assert.equal(f.parries, 1);
  assert.ok(Math.abs(dist(u, f.hero) - 2.05) < 1e-8);
});

test("combat bindings swap in pairs, reject reserved keys and survive a save", () => {
  const controls = new Controls();
  controls.bind("cut", "F");
  controls.bind("parry", "W");
  controls.bind("evade", "1");
  assert.equal(controls.action("KeyF"), "cut");
  assert.equal(controls.action("Digit1"), "evade");
  assert.equal(controls.action("Space"), "parry");
  assert.equal(controls.action("ShiftLeft"), undefined);
  assert.equal(controls.instructions("F then Space or Shift"), "Space then F or 1");
  const restored = new Controls(JSON.parse(JSON.stringify(controls.keys)));
  assert.deepEqual(restored.keys, controls.keys);
  for (const invalid of [
    null,
    {},
    { ...controls.keys, cut: "Space" },
    { ...controls.keys, cut: "M" },
  ])
    assert.deepEqual(new Controls(invalid).keys, new Controls().keys);
});

test("taking the first flurry never advertises a break, but catching the next gold does", () => {
  const f = firstFight();
  until(f, () => recovering(f));
  assert.ok(f.damageTaken > 0);
  assert.equal(f.parries, 0);
  while (recovering(f)) {
    assert.match(duelHint(f, false)!, /Hit .*F/);
    assert.doesNotMatch(duelHint(f, true)!, /broken|three times/i);
    f.tick(1 / 120, neutral);
  }
  until(f, () => f.canParry);
  f.parry();
  assert.equal(recovering(f), false);
  assert.match(duelHint(f, true)!, /three times/);
});

test("the first combo counts accepted taps through lock, queue and final-cut slowdown", () => {
  const f = firstFight();
  until(f, () => f.canParry);
  f.parry();
  assert.ok(f.quick());
  assert.match(duelHint(f, true)!, /twice more/);
  assert.ok(f.quick());
  assert.match(duelHint(f, true)!, /finish/);
  until(f, () => f.combo === 1 && !f.hasQueuedCut);
  assert.ok(f.quick());
  while (f.rival) {
    assert.equal(finishingCut(f), true);
    assert.equal(duelHint(f, true), "");
    f.tick(1 / 120, neutral);
  }
  until(f, () => f.wave === 2);
  assert.ok(f.merit.waveBonus > 0);
  assert.doesNotMatch(f.message, /Untouched|wave bonus/i);
});

test("cancelling a charge clears its release prompt and leaves no buffered attack", () => {
  const f = firstFight();
  until(f, () => f.canParry);
  f.parry();
  f.begin();
  f.mark(f.rival!.id);
  until(f, () => f.drawReady);
  assert.match(duelHint(f, true)!, /Lift now/);
  f.cancelInput();
  f.release();
  assert.equal(f.focus, 0);
  assert.equal(f.drawTime, 0);
  assert.ok(!f.dash && !f.buffered && !f.hasQueuedCut);
  assert.doesNotMatch(duelHint(f, true)!, /Lift/);
});
