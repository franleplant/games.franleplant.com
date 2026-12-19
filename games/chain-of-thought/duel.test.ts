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

test("Stormcoil holds its beam on the roof and a linked cut vaults from the side of its jaw", () => {
  for (const bounds of [wide, portrait]) {
    const f = duel(1, bounds),
      storm = f.storm!;
    waitFor(f, () => !!storm.beam);
    const { from, to, radius } = storm.beam!;
    assert.ok(Math.abs(to.x) <= bounds.x + 1.001 && Math.abs(to.z) <= bounds.z + 1.001);
    assert.ok(f.onLine(from, to, radius));
    f.begin();
    f.auto(idle);
    f.auto(idle);
    f.release();
    waitFor(f, () => !!f.dash?.vault);
    assert.deepEqual(f.dash!.from, pos(f.hero));
    assert.ok(Math.abs(f.hero.x - storm.head.x) > 1.5);
    assert.ok(dist(storm.head, f.hero) > 2.4);
    assert.equal(storm.head.hp, 33);
  }
});

test("Stormcoil locks the bite on cast and drops the shield for a clean dodge", () => {
  for (const dodge of [false, true]) {
    const f = duel(1),
      storm = f.storm!;
    storm.head.hp = 18;
    storm.rage = storm.shielded = true;
    f.quick();
    assert.ok(!f.dash && !f.marks.length);
    waitFor(f, () => f.canParry);
    f.parry();
    f.quick();
    waitFor(f, () => f.danger);
    f.resize(portrait);
    const bite = storm.bite!;
    assert.deepEqual(bite.to, pos(f.hero));
    assert.ok(!f.canParry && storm.shielded);
    if (dodge) assert.ok(f.evade({ x: 3.6, z: f.hero.z }));
    else f.parry();
    waitFor(f, () => f.events.some((e) => e.kind === "slam"));
    assert.ok(Math.abs(dist(storm.head, bite.to) - 1.8) < 0.02);
    assert.equal(f.damageTaken, dodge ? 0 : 1);
    assert.equal(storm.shielded, !dodge);
    assert.equal(!!storm.exposed, dodge);
    if (dodge) {
      f.quick();
      waitFor(f, () => !!f.dash?.vault);
      assert.ok(Math.abs(f.hero.z - bite.from.z - 2.44) < 0.001);
      assert.equal(storm.head.hp, 6);
    }
    waitFor(f, () => !storm.bite);
    assert.deepEqual(pos(storm.head), bite.from);
    assert.equal(f.events.filter((e) => e.kind === "slam").length, 1);
  }
});

test("intercepting the Architect's thrust keeps the blade crossing in front of the player", () => {
  for (const bounds of [wide, portrait]) {
    const f = duel(4, bounds),
      boss = f.boss!;
    waitFor(f, () => !!f.judgement);
    const face = boss.face;
    waitFor(f, () => f.canParry);
    f.hero.z = boss.z + 2.55;
    step(f, 22);
    assert.ok(f.canParry);
    assert.ok(boss.z < f.hero.z);
    f.parry();
    assert.ok(f.clash && !f.judgement && boss.stun);
    assert.ok(Math.cos(boss.face - face) > 0.99);
    assert.ok(Math.abs(dist(boss, f.hero) - 3.72) < 0.01);
    assert.equal(f.damageTaken, 0);
  }
});

test("the mirror break forces a red sweep, then a parryable thrust and a clean finishing cut", () => {
  for (const dodge of [false, true]) {
    const f = duel(4),
      boss = f.boss!;
    f.hit(boss, 100);
    f.units = [boss];
    f.crossfire();
    f.shoot(boss, 0, 6);
    waitFor(f, () => f.danger);
    assert.equal(f.rifts.length + f.bolts.length, 0);
    assert.ok(f.judgement?.red && !f.canParry);
    f.hit(boss, 10, true);
    assert.equal(boss.hp, 14);
    if (dodge) f.evade({ x: -4, z: f.hero.z });
    else f.parry();
    waitFor(f, () => f.canParry);
    assert.ok(f.judgement && !f.judgement.red);
    assert.equal(f.damageTaken, dodge ? 0 : 1);
    f.parry();
    assert.ok(boss.stun > 0);
    boss.hp = 1;
    f.echoes.push({
      path: [pos(boss), pos(f.hero)],
      time: 0,
      delay: 1.1,
      fired: false,
      sealed: true,
    });
    f.quick();
    waitFor(f, () => !f.boss);
    assert.equal(f.echoes.length, 0);
    assert.ok(f.decided);
    waitFor(f, () => f.result === "clear");
  }
});
