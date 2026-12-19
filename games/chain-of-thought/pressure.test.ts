import { test } from "node:test";
import assert from "node:assert/strict";
import { Fight, pos, start } from "./combat.ts";

const still = { x: 0, z: 0 };
function duel(stage = 0, assist = false) {
  return new Fight({ ...start(assist, false, 35), stage, duel: true }, { x: 9, z: 5.48 });
}
function until(f: Fight, condition: () => boolean) {
  for (let i = 0; i < 720 && !condition(); i++) f.tick(1 / 120, still);
  assert.ok(condition(), "exchange timed out");
}
function light(f: Fight) {
  assert.ok(f.quick());
  until(f, () => !f.dash && !f.buffered);
}
function draw(f: Fight) {
  f.begin();
  f.auto(still);
  until(f, () => f.drawReady);
  f.release();
  until(f, () => !f.dash);
}
function opening(f: Fight) {
  do {
    until(f, () => f.canParry || !!f.rival?.stun);
    if (f.canParry) f.parry();
  } while (!f.rival?.stun);
}
function predicted(assist = false) {
  const f = duel(0, assist);
  opening(f);
  for (let i = 0; i < 3; i++) light(f);
  assert.equal(f.rival!.hp, 16);
  opening(f);
  return f;
}
test("the Fox quick-draws when challenged and cannot be stun-locked during the windup", () => {
  const f = duel();
  light(f);
  const u = f.rival!,
    wind = u.wind;
  assert.equal(f.fox!.round, 1);
  assert.ok(wind > 0 && f.time < 0.15);
  light(f);
  assert.equal(u.hp, u.max);
  assert.equal(f.fox!.round, 1);
  assert.ok(u.wind > 0 && u.wind < wind);
  until(f, () => f.canParry);
  f.parry();
  assert.ok(u.stun);
});
test("reading a combo presents a real, parryable counter after two safe lights", () => {
  for (const counter of [true, false]) {
    const f = predicted(),
      fox = f.fox!,
      u = f.rival!;
    assert.ok(fox.reading && !fox.riposte && u.stun > 1);
    light(f);
    assert.ok(fox.reading && !fox.riposte && u.stun > 0);
    light(f);
    assert.ok(!fox.reading && fox.riposte && !u.stun && !f.canParry);
    assert.equal(u.hp, 14);
    until(f, () => f.canParry);
    if (counter) {
      f.parry();
      assert.ok(u.stun > 1 && !fox.riposte && !fox.reading);
      assert.equal(f.damageTaken, 0);
    } else {
      light(f);
      until(f, () => f.damageTaken > 0);
      assert.equal(f.damageTaken, 1);
      assert.equal(u.hp, 14);
    }
  }
});
test("an early Crosscut defeats a read, but consecutive heavy exits draw a diving follow-up", () => {
  const f = predicted(),
    fox = f.fox!;
  light(f);
  draw(f);
  assert.equal(f.rival!.hp, 9);
  assert.ok(!fox.riposte && !fox.reading && fox.retreat);
  until(f, () => !!fox.danger);
  f.evade({ x: f.hero.x > 0 ? -4 : 4, z: f.hero.z });
  until(f, () => !!f.rival?.stun);
  draw(f);
  until(f, () => !!fox.danger);
  assert.deepEqual(fox.remaining, ["cut", "cut"]);
  const round = fox.round;
  until(f, () => fox.round === round + 1);
  assert.ok(!fox.danger && f.rival!.wind > 0);
});
test("the assisted duel teaches the same parry without a hidden counter", () => {
  const f = predicted(true);
  assert.ok(!f.fox!.reading);
  for (let i = 0; i < 3; i++) light(f);
  assert.equal(f.rival!.hp, 12);
  assert.equal(f.damageTaken, 0);
});
test("clear a committed blade with movement to earn a short counterattack", () => {
  const f = duel();
  until(f, () => f.canParry);
  const h = pos(f.hero);
  assert.ok(f.evade({ x: h.x + 2, z: h.z + 3.3 }));
  until(f, () => !!f.rival?.stun);
  assert.equal(f.parries + f.damageTaken, 0);
  assert.ok(f.rival!.stun < 1);
  light(f);
  assert.equal(f.rival!.hp, 19);
});
test("the charging crown can be grounded in one sweep from either orb", () => {
  for (const side of [-1, 1]) {
    const f = duel(1),
      w = f.storm!;
    w.head.hp = 18;
    w.rage = w.shielded = true;
    w.guarded = w.nodes[0].id;
    until(f, () => w.groundable);
    f.begin();
    for (let i = 0; i < 3; i++) f.auto({ x: side, z: 0 });
    assert.equal(Math.sign(w.nodes.find((n) => n.id === f.marks[0])!.x), side);
    assert.equal(new Set(f.marks).size, 3);
    assert.equal(f.marks[2], w.head.id);
    f.release();
    until(f, () => f.strikes === 1);
    assert.ok(w.groundable && w.shielded);
    until(f, () => f.strikes === 2);
    assert.ok(w.exposed && !w.shielded && !w.beam);
    until(f, () => !f.dash);
    assert.equal(w.head.hp, 9);
    assert.ok(w.shielded);
    until(f, () => f.danger);
    assert.ok(w.bite);
  }
});
test("a late circuit cannot cancel an already fired beam", () => {
  const f = duel(1),
    w = f.storm!;
  w.rage = w.shielded = true;
  w.head.hp = 18;
  until(f, () => w.charge > 0.9);
  f.begin();
  for (let i = 0; i < 3; i++) f.auto(still);
  f.release();
  until(f, () => !f.dash);
  assert.equal(w.head.hp, 18);
  assert.ok(w.shielded && !w.exposed);
});
test("the Architect overextends only against a close sidestep", () => {
  for (const near of [true, false]) {
    const f = duel(4),
      u = f.boss!;
    f.units = [u];
    until(f, () => !!f.judgement);
    const strike = f.judgement!,
      to = pos(strike.to);
    const fromX = f.hero.x;
    assert.ok(f.evade({ x: fromX + (near ? 4 : 7), z: f.hero.z }));
    until(f, () => !f.judgement);
    assert.deepEqual(strike.to, to);
    assert.equal(f.damageTaken, 0);
    assert.equal(!!u.stun, near);
    if (near) {
      draw(f);
      assert.equal(f.crosscuts, 1);
      assert.ok(u.hp < u.max);
    }
  }
});
test("a close follow-up shortens the Architect's windup and keeps the full parry window", () => {
  const windups = [];
  for (const close of [true, false]) {
    const f = duel(4),
      boss = f.boss!;
    f.hit(boss, 100);
    f.units = [boss];
    until(f, () => f.danger);
    assert.ok(f.evade({ x: close ? 2 : 6, z: close ? 0 : f.hero.z }));
    until(f, () => !!f.judgement && !f.judgement.red);
    const start = f.time;
    until(f, () => f.canParry);
    windups.push(f.time - start);
    const lit = f.time;
    until(f, () => !f.canParry);
    assert.ok(Math.abs(f.time - lit - f.parryWindow) <= 1 / 120);
  }
  assert.ok(windups[0] < windups[1] - 0.1);
});
