import { test } from "node:test";
import assert from "node:assert/strict";
import { Fight, pos, start, type Bounds } from "./combat.ts";
import { interval } from "./clock.ts";

const idle = { x: 0, z: 0 };
const roofs = [
  { x: 9, z: 5.48 },
  { x: 3.9, z: 7.4 },
];
function encounter(stage: number, roof: Bounds, assist = false) {
  const f = new Fight({ ...start(assist, false, 35), stage }, roof);
  if (stage) {
    f.units = [];
    f.wave = f.waves.length - 1;
    f.spawn();
  }
  return f;
}
function until(f: Fight, done: () => boolean) {
  for (let i = 0; i < 720 && !done(); i++) f.tick(interval, idle);
  assert.ok(done(), "campaign cue timed out");
}
function tap(f: Fight) {
  assert.ok(f.quick());
  until(f, () => !f.dash && !f.buffered);
}
function crosscut(f: Fight) {
  f.begin();
  f.auto(idle);
  until(f, () => f.drawReady);
  f.release();
  until(f, () => !f.dash);
  assert.equal(f.crosscuts, 1);
}

test("the first flash gives a solo opponent and time to react before teaching chains", () => {
  for (const roof of roofs) {
    const f = encounter(0, roof);
    assert.deepEqual(f.units, [f.rival]);
    until(f, () => f.canParry);
    for (let i = 0; i < 36; i++) f.tick(interval, idle);
    assert.ok(f.canParry);
    f.parry();
    assert.equal(f.parryWindow, 0.25);
    for (let i = 0; i < 3; i++) tap(f);
    until(f, () => f.wave === 2);
    assert.equal(f.damageTaken, 0);
    assert.equal(f.units.length, f.capacity);
    assert.ok(f.units.every((u) => u.kind === "blade"));
  }
});

function dragon(roof: Bounds) {
  const f = encounter(1, roof);
  const w = f.storm!;
  w.head.hp = 11;
  f.begin();
  f.auto(idle);
  f.auto(idle);
  f.release();
  until(f, () => f.danger);
  assert.ok(w.bite && w.shielded && w.head.hp === 10);
  return f;
}
test("clearing the campaign bite leaves enough time for a finishing Crosscut", () => {
  for (const roof of roofs) {
    const f = dragon(roof);
    assert.ok(f.evade({ x: -4, z: f.hero.z }));
    until(f, () => !!f.crossTarget);
    crosscut(f);
    assert.equal(f.storm!.head.hp, 0);
    assert.equal(f.counterBonus, 2500);
    assert.equal(f.damageTaken, 0);
    until(f, () => f.result === "clear");
  }
});
test("blind taps cannot evade the bite, but a missed dodge still allows three recoveries", () => {
  for (const choice of ["burst", "parry", "overload"]) {
    const f = dragon(roofs[1]);
    for (let i = 0; i < 110; i++) {
      if (i % 22 === 0) f.quick();
      f.tick(interval, idle);
    }
    assert.equal(f.damageTaken, 1);
    until(f, () => !!f.storm?.groundable);
    if (choice === "overload") {
      f.begin();
      for (let i = 0; i < 3; i++) f.auto(idle);
      f.release();
    } else {
      if (choice === "parry") {
        until(f, () => f.canParry);
        f.parry();
      } else f.burst();
      assert.ok(f.crossTarget);
      crosscut(f);
    }
    until(f, () => f.result === "clear");
    assert.equal(f.damageTaken, 1);
    assert.equal(f.counterBonus, 0);
  }
});

function mirrors(roof: Bounds, assist = false) {
  const f = encounter(4, roof, assist);
  const boss = f.boss!;
  f.units = [boss];
  f.hit(boss, 100);
  for (const mirror of f.units.filter((u) => u.kind === "mirror")) f.hit(mirror, 3);
  f.units = [boss];
  return f;
}
test("a sweep dodge and thrust parry can turn six blades back for a clean ending", () => {
  for (const roof of roofs) {
    const f = mirrors(roof);
    until(f, () => f.danger);
    f.evade({ x: -4, z: f.hero.z });
    until(f, () => f.canParry);
    f.parry();
    assert.ok(f.counterReady);
    tap(f);
    assert.equal(f.counterBonus, 2500);
    const score = f.run.score;
    tap(f);
    assert.ok(f.run.score - score < 2500);
    assert.equal(f.boss!.hp, 12);
    f.run.life = 1;
    f.echoes.push({
      path: [pos(f.hero), pos(f.boss!)],
      delay: 1,
      time: 0,
      fired: false,
    });
    crosscut(f);
    assert.equal(f.boss, undefined);
    assert.equal(f.echoes.length, 0);
    until(f, () => f.result === "clear");
    assert.equal(f.damageTaken, 0);
  }
});
test("staying close after sidestepping the thrust also earns the six-blade counter", () => {
  const f = mirrors(roofs[0]);
  until(f, () => f.danger);
  f.evade({ x: -4, z: f.hero.z });
  until(f, () => f.canParry);
  const h = f.hero,
    u = f.boss!;
  const angle = Math.atan2(h.x - u.x, h.z - u.z);
  assert.ok(f.evade({ x: h.x + Math.cos(angle) * 3, z: h.z - Math.sin(angle) * 3 }));
  until(f, () => !f.judgement);
  assert.ok(f.counterReady);
  crosscut(f);
  assert.equal(f.boss!.hp, 4);
  assert.equal(f.counterBonus, 2500);
  assert.equal(f.parries + f.damageTaken, 0);
});
test("taking the sweep gives a shorter ordinary opening on a successful parry", () => {
  const f = mirrors(roofs[1]);
  until(f, () => f.canParry);
  f.parry();
  assert.equal(f.damageTaken, 1);
  assert.ok(!f.counterReady && f.boss!.stun < 1);
  crosscut(f);
  assert.equal(f.boss!.hp, 10);
  assert.equal(f.counterBonus, 0);
});
test("Story leaves the ranged final phase intact", () => {
  const f = mirrors(roofs[0], true);
  until(f, () => f.boss!.wind > 0);
  assert.ok(!f.judgement && !f.guarding);
  tap(f);
  assert.equal(f.boss!.hp, 13);
});
