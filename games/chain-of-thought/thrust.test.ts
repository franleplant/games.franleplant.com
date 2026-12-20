import { test } from "node:test";
import assert from "node:assert/strict";
import { Fight, start, pos } from "./combat.ts";
import { FightClock, interval } from "./clock.ts";
import { duelHint } from "./rhythm.ts";

const idle = { x: 0, z: 0 };
const roofs = [
  { x: 9, z: 5.48 },
  { x: 3.9, z: 7.4 },
];

function duel(stage = 6, assist = false, roof = roofs[0]) {
  return new Fight({ ...start(assist, false, 4224), stage, duel: true, charge: 2 }, roof);
}
function until(f: Fight, ready: () => boolean) {
  for (let i = 0; i < 720 && !ready(); i++) f.tick(interval, idle);
  assert.ok(ready(), "Expected the next exchange");
}
function parry(f: Fight) {
  until(f, () => f.canParry);
  assert.ok(f.parry());
}
function dodge(f: Fight) {
  assert.ok(f.evade({ x: f.hero.x + (f.hero.x > 0 ? -4 : 4), z: f.hero.z }));
}
function tap(f: Fight) {
  assert.ok(f.quick());
  until(f, () => !f.dash && !f.buffered);
}
function cross(f: Fight) {
  f.begin();
  f.auto(idle);
  until(f, () => f.drawReady);
  f.release();
  until(f, () => !f.dash);
}
function meteor(f: Fight) {
  tap(f);
  tap(f);
  assert.ok(f.rise());
  const air = f.airInput!;
  air.press();
  until(f, () => air.ready);
  f.release();
  until(f, () => !f.dash);
  assert.ok(air.perfect);
}

test("thrust spends two links and leaves a full return parry at every display cadence", () => {
  for (const roof of roofs) {
    const play = (fps: number) => {
      const f = duel(6, false, roof),
        clock = new FightClock();
      const wait = (seconds: number) => {
        for (let i = 0; i < Math.round(fps * seconds); i++) clock.advance(f, 1 / fps, idle);
      };
      wait(1);
      assert.ok(f.canParry && f.pairedBlades);
      assert.match(duelHint(f, true)!, /then Cut to thrust/);
      f.parry();
      wait(1 / 6);
      assert.ok(f.canThrust);
      assert.match(duelHint(f, false)!, /Space.*2 links/);
      f.quick();
      assert.ok(f.dash?.thrust && !f.canThrust);
      assert.equal(f.run.charge, 1);
      wait(1 / 3);
      assert.equal(f.rival!.hp, 28);
      assert.ok(f.thrusting && f.canParry);
      assert.match(duelHint(f, true)!, /Parry now/);
      wait(1 / 6);
      assert.ok(f.canParry);
      f.parry();
      assert.ok(f.rival?.stun && !f.thrusting);
      assert.equal(f.thrusts, 1);
      assert.equal(f.parries, 2);
      assert.equal(f.run.charge, 2);
      assert.equal(f.damageTaken, 0);
      return [pos(f.hero), pos(f.rival), f.run.score, f.events.map((e) => e.kind)];
    };
    const first = play(30);
    for (const fps of [60, 90, 120, 144]) assert.deepEqual(play(fps), first);
  }
});

test("a thrust can break a third sword, but failing to meet the second still costs a heart", () => {
  for (const route of ["safe", "thrust", "miss"]) {
    const f = duel();
    until(f, () => !!f.rival?.wind);
    tap(f); // provoke a third sword by cutting into a closed guard
    assert.equal(f.throne!.next, 2);
    parry(f);
    if (route !== "safe") tap(f);
    if (route === "miss") {
      until(f, () => !!f.damageTaken);
      assert.equal(f.damageTaken, 1);
      assert.equal(f.run.charge, 1);
      assert.ok(!f.crossTarget && !f.thrusting);
    } else {
      parry(f);
      if (route === "safe") {
        assert.ok(!f.crossTarget && f.canThrust);
        parry(f);
      }
      assert.equal(f.crossTarget, f.rival);
      assert.equal(f.throne!.next, 0);
      assert.equal(f.parries, route === "safe" ? 3 : 2);
      assert.equal(f.run.charge, route === "safe" ? 5 : 2);
      assert.equal(f.damageTaken, 0);
    }
  }
});

test("a pre-held cut, empty tap, dodge or insufficient links never pays for a thrust", () => {
  for (const action of ["hold", "empty", "evade", "poor"]) {
    const f = duel();
    if (action === "poor") f.run.charge = 0;
    until(f, () => f.canParry);
    if (action === "hold") {
      f.begin();
      f.auto(idle);
    }
    f.parry();
    if (action === "empty") f.begin();
    if (action === "evade") assert.ok(f.evade({ x: 4, z: f.hero.z }));
    if (action === "poor") assert.ok(!f.canThrust);
    f.release();
    assert.ok(!f.thrusting && !f.dash?.thrust);
    assert.equal(f.run.charge, action === "poor" ? 1 : 3);
  }
});

test("the Fox crosses her blades for a repeated Meteor and leaves a reversible shadow", () => {
  const f = duel(0);
  parry(f);
  meteor(f);
  assert.equal(f.rival!.hp, 10);
  parry(f);
  parry(f);
  assert.equal(f.prediction, "Meteor");
  meteor(f);
  assert.equal(f.rival!.hp, 2);
  until(f, () => f.echoes.some((e) => e.shadow && f.canReverse(e)));
  assert.ok(f.evade({ x: 0, z: 0 }));
  until(f, () => f.result === "clear");
  assert.equal(f.reversals, 1);
  assert.equal(f.damageTaken, 0);
});

test("the Moth answers repeated Crosscuts with two dives, switching to Meteor bypasses the guard", () => {
  for (const route of ["repeat", "switch", "story"]) {
    const f = duel(6, route === "story");
    parry(f);
    parry(f);
    cross(f);
    until(f, () => f.danger);
    dodge(f);
    parry(f);
    assert.equal(f.prediction, route === "story" ? undefined : "Crosscut");
    if (route === "switch") meteor(f);
    else cross(f);
    assert.equal(f.rival!.hp, route === "story" ? 22 : route === "switch" ? 16 : 24);
    if (route === "repeat") {
      until(f, () => f.danger);
      dodge(f);
      until(f, () => f.throne?.move === "feint");
      until(f, () => f.danger);
      dodge(f);
      parry(f);
      assert.ok(f.crossTarget);
      assert.equal(f.damageTaken, 0);
    }
  }
});

test("a predicted Warden finish earns a short toll, reversing it cancels one returning sword", () => {
  for (const reverse of [true, false]) {
    const f = duel(9);
    parry(f);
    cross(f);
    parry(f);
    parry(f);
    assert.equal(f.prediction, "Crosscut");
    cross(f);
    until(f, () => f.echoes.some((e) => e.bell && f.canReverse(e)));
    if (reverse) dodge(f);
    until(f, () => !!f.rival?.wind);
    assert.equal(f.throne!.next, reverse ? 0 : 1);
    assert.equal(f.reversals, reverse ? 1 : 0);
  }
});

test("a flanked rival covers that shoulder during the next wind and leaves the other side open", () => {
  for (const assist of [false, true]) {
    const f = duel(6, assist);
    const u = f.rival!;
    const shoulder = (side: number) => ({
      x: u.x + Math.sin(u.face + side * 2) * 2,
      z: u.z + Math.cos(u.face + side * 2) * 2,
    });
    until(f, () => u.wind > 0);
    assert.ok(f.evade(shoulder(1)));
    until(f, () => f.ready);
    assert.ok(f.canFlank);
    tap(f);
    assert.equal(u.hp, u.max - 1);
    cross(f);
    until(f, () => f.danger);
    dodge(f);
    until(f, () => u.wind > 0);
    assert.equal(f.coveredSide, assist ? 0 : 1);
    Object.assign(f.hero, shoulder(1));
    assert.equal(f.canFlank, assist);
    Object.assign(f.hero, shoulder(-1));
    assert.ok(f.canFlank);
    tap(f);
    assert.equal(f.crossTarget, u);
    assert.equal(f.parries + f.damageTaken, 0);
  }
});
