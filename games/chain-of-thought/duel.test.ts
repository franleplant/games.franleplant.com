import { test } from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { Armory } from "./armor.ts";
import { Fight, dist, pos, start, valid } from "./combat.ts";
import { DuelCamera } from "./cinema.ts";

const idle = { x: 0, z: 0 };
const wide = { x: 9, z: 5.48 },
  portrait = { x: 3.9, z: 7.4 };
function duel(stage = 0, bounds = wide, assist = false) {
  return new Fight({ ...start(assist, false, 4223), stage, duel: true }, bounds);
}
function waitFor(f: Fight, condition: () => boolean) {
  for (let i = 0; i < 500 && !condition(); i++) f.tick(0.01, idle);
  assert.ok(condition(), "timed out waiting for a duel cue");
}
function step(f: Fight, frames: number) {
  for (let i = 0; i < frames; i++) f.tick(0.01, idle);
}

test("holding attack on a lit parry keeps every boss cue live", () => {
  for (const stage of [0, 1, 4]) {
    const f = duel(stage);
    waitFor(f, () => f.canParry);
    f.begin();
    assert.ok(f.canParry);
    f.parry();
    assert.equal(f.parries, 1);
    assert.ok(!f.canParry);
  }
});
test("a landed strike cannot be parried on its outgoing frames", () => {
  const f = duel(),
    u = f.rival!;
  waitFor(f, () => !!f.damageTaken);
  assert.equal(f.damageTaken, 1);
  assert.ok(u.swing > 0);
  assert.ok(!f.canParry);
  f.parry();
  assert.equal(f.parries, 0);
});
test("two cuts require two separate parries and finish in sword range", () => {
  const f = duel(),
    u = f.rival!;
  f.fox!.round = 1;
  for (const i of [1, 2]) {
    waitFor(f, () => f.canParry);
    step(f, 13);
    assert.ok(f.parry());
    assert.ok(Math.abs(dist(f.hero, u) - 2.05) < 0.001);
    assert.equal(f.parries, i);
    assert.equal(u.stun > 0, i === 2);
    assert.equal(f.events.at(-1)?.kind, i === 1 ? "clash" : "parry");
    assert.ok(!f.parry());
  }
});
test("red is committed to the original location, resizes with the roof and expires at impact", () => {
  for (const dodge of [true, false]) {
    const f = duel();
    f.fox!.round = 2;
    waitFor(f, () => !!f.fox?.danger);
    f.resize(portrait);
    assert.deepEqual(f.fox!.danger!.to, pos(f.hero));
    const target = pos(f.hero);
    step(f, 22);
    assert.ok(f.fox!.height > 2);
    assert.ok(!f.canParry);
    if (dodge) assert.ok(f.evade({ x: 3.1, z: target.z }));
    else f.parry();
    waitFor(f, () => f.events.some((e) => e.kind === "slam"));
    assert.ok(!f.fox!.danger);
    assert.ok(dist(f.rival!, target) < 0.001);
    assert.equal(f.damageTaken, dodge ? 0 : 1);
    step(f, 22);
    assert.equal(!!f.rival!.stun, dodge);
    assert.equal(f.events.filter((e) => e.kind === "slam").length, 1);
  }
});
test("Fox can be beaten with the displayed cues, then awards Foxfire, never a campaign checkpoint", () => {
  for (const bounds of [portrait, wide])
    for (const assist of [false, true]) {
      const f = duel(0, bounds, assist);
      const camera = new PerspectiveCamera(
        bounds === portrait ? 49 : 35,
        bounds === portrait ? 0.46 : 1.78,
        0.1,
        100,
      );
      const follow = new DuelCamera(),
        aim = new Vector3();
      let parry = 0,
        red = 0,
        taps = 0;
      for (let i = 0; i < 4200 && f.result === "fight"; i++) {
        if (f.canParry) {
          if (++parry === 18) f.parry();
        } else parry = 0;
        if (f.fox?.danger) {
          if (++red === 20) f.evade({ x: f.hero.x + (f.hero.x > 0 ? -4 : 4), z: f.hero.z });
        } else red = 0;
        if (f.rival?.stun) {
          if ([17, 51, 85].includes(++taps)) f.quick();
        } else taps = 0;
        f.tick(0.01, idle);
        follow.frame(camera, aim, f, 0.01, f.clash ? 1 : 0, 0);
        assert.ok(camera.position.distanceTo(aim) > 5);
        if (f.decided) {
          assert.ok(!f.evade(idle));
          assert.ok(!f.parry());
        }
      }
      assert.ok(f.secondPhase && f.parries >= 3 && f.chain >= 3);
      assert.equal(f.damageTaken, 0);
      assert.equal(f.result, "clear");
      assert.equal(valid(f.run), false);
      const armory = new Armory(null);
      assert.equal(armory.earn(f.run), "Foxfire");
      assert.equal(armory.earn(f.run), undefined);
      assert.ok(!armory.unlocked.has(3));
    }
});
test("Stormcoil reforms its crown after each exposed strike in standard duels", () => {
  const f = duel(1),
    storm = f.storm!;
  storm.head.hp = storm.head.max / 2 + 1;
  f.quick(storm.nodes[0].id);
  waitFor(f, () => !f.dash);
  f.quick(storm.head.id);
  waitFor(f, () => storm.shielded && !f.dash);
  for (const hp of [12, 6, 0]) {
    waitFor(f, () => f.canParry);
    f.parry();
    assert.ok(!storm.shielded);
    f.quick();
    waitFor(f, () => !f.dash);
    assert.equal(storm.head.hp, hp);
    assert.equal(storm.shielded, hp > 0);
  }
});
test("the Architect catches a single slash while casting and can be opened up close", () => {
  const f = duel(4),
    boss = f.boss!;
  f.units = [boss];
  boss.age = 1;
  boss.wind = 0.66;
  f.quick();
  waitFor(f, () => !f.dash);
  assert.equal(boss.hp, boss.max);
  assert.ok(dist(boss, f.hero) > 2);
  waitFor(f, () => f.canParry);
  f.parry();
  assert.ok(!f.guarding && boss.stun);
  f.quick();
  waitFor(f, () => !f.dash);
  assert.equal(boss.hp, boss.max - 1);
});
