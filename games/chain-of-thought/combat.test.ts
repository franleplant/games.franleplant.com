import { test } from "node:test";
import assert from "node:assert/strict";
import { Fight, advance, chapters, dist, nearLine, pos, start, valid } from "./combat.ts";
const roof = { x: 9, z: 5.6 };
const idle = { x: 0, z: 0 };
function tick(f: Fight, n: number, dir = idle) {
  for (let i = 0; i < n; i++) f.tick(0.01, dir);
}
function fight(stage = 0) {
  return new Fight({ ...start(false, false, 3), stage }, roof);
}
function cut(f: Fight, ids: number[]) {
  f.begin();
  for (const id of ids) f.mark(id);
  f.release();
  for (let i = 0; i < 220 && (f.dash || f.buffered); i++) f.tick(0.01, idle);
}
test("swept targets keep order, cannot repeat and only links charge the meter", () => {
  const f = fight();
  const [a, b, c] = f.units;
  cut(f, [b.id, b.id, c.id, a.id]);
  assert.deepEqual(f.trail.slice(1), [b, c, a].map(pos));
  assert.equal(f.run.charge, 2);
  assert.equal(f.run.kills, 3);
  assert.equal(f.chain, 3);
  tick(f, 120);
  cut(f, [f.units[0].id]);
  assert.equal(f.run.charge, 2);
  assert.ok(f.lock > 0.5);
  f.evade(idle);
  assert.equal(f.dash?.id, 0);
});
test("rapid taps cannot be chained into permanent invulnerability", () => {
  const f = fight();
  cut(f, [1]);
  tick(f, 17);
  assert.equal(f.hero.inv, 0);
  assert.ok(f.lock > 0);
  f.begin();
  f.mark(2);
  f.release();
  assert.equal(f.buffered, true);
  tick(f, 76);
  assert.equal(f.run.kills, 2);
  assert.equal(f.run.charge, 0);
});
test("a complete drawn path damages a stationary player on replay", () => {
  const f = fight(2);
  f.units = [];
  f.add("blade", idle);
  cut(f, [f.serial]);
  tick(f, 151);
  assert.equal(f.run.life, 5);
  assert.ok(f.echoes[0].fired);
});
test("last-moment evasion reflects the echo, heals no damage and awards charge", () => {
  const f = fight(2);
  f.units = [];
  f.add("guard", idle);
  cut(f, [f.serial]);
  tick(f, 124);
  f.evade({ x: 4, z: 4 });
  tick(f, 28);
  assert.equal(f.run.life, 6);
  assert.equal(
    f.units.some((u) => u.kind === "guard"),
    false,
  );
  assert.equal(f.run.charge, 2);
  assert.equal(f.message, "Reversal  +500");
});
test("repeated escapes teach a new segment, changing direction breaks the prediction", () => {
  const f = fight(3);
  f.units = [];
  for (let i = 0; i < 2; i++) {
    f.watching = true;
    f.learn({ x: 3, z: f.hero.z });
  }
  f.add("blade", idle);
  cut(f, [f.serial]);
  const e = f.echoes[0];
  assert.deepEqual(e.prediction, { x: 5, z: 0 });
  const p = { x: 3, z: 0 };
  assert.ok(nearLine(p, e.path[0], e.path[1]) > 0.87);
  assert.equal(f.inPath(e, p), true);
  f.resize({ x: 4.5, z: 8 });
  assert.equal(e.prediction!.x, 2.5);
  f.learn({ x: -2, z: 0 });
  assert.equal(f.repetitions, 1);
});
test("Burst spends links, destroys bolts and cancels the replay", () => {
  const f = fight(2);
  f.units = [];
  f.add("eye", idle);
  cut(f, [f.serial]);
  f.run.charge = 3;
  f.bolts.push({ x: 0, z: 0, vx: 4, vz: 2, life: 1 });
  f.burst();
  assert.equal(f.echoes.length, 1);
  f.run.charge++;
  f.burst();
  assert.equal(f.echoes.length + f.bolts.length + f.run.charge, 0);
});
test("Architect keeps casting through a solo slash but a three-link finisher interrupts", () => {
  const f = fight(4);
  f.units = [];
  f.add("god", idle);
  f.bossTimer = 10;
  const boss = f.boss!;
  boss.age = 1;
  boss.wind = 0.61;
  cut(f, [boss.id]);
  assert.ok(boss.wind > 0);
  tick(f, 55);
  assert.ok(f.events.some((e) => e.kind === "fire"));
  assert.equal(boss.hp, 17);
  f.add("blade", { x: -2, z: 1 });
  f.add("blade", { x: 2, z: 1 });
  boss.wind = 0.83;
  cut(f, [boss.id + 1, boss.id + 2, boss.id]);
  assert.equal(f.message, "Cast broken");
  assert.equal(boss.hp, 14);
});
test("a saved build survives retries, while corrupt checkpoints fail validation", () => {
  const j = advance(start(), 1);
  const f = new Fight(j, roof);
  f.hurt();
  f.run.mods.push(3);
  assert.ok(valid(j));
  assert.equal(j.max, 8);
  assert.equal(j.life, 8);
  assert.deepEqual(j.mods, [1]);
  assert.ok(!valid({ ...j, stage: 5 }));
  assert.ok(!valid({ ...j, mods: [8] }));
  assert.ok(!valid({ ...j, life: -1 }));
  assert.ok(!valid({ ...j, charge: NaN }));
});
test("the five trials are beatable on a narrow and wide roof with deliberate chains", () => {
  for (const bounds of [roof, { x: 3.9, z: 8 }]) {
    let j = start(false, false, 1);
    for (let stage = 0; stage < chapters.length; stage++) {
      const f = new Fight(j, bounds);
      for (let i = 0; i < 14000 && f.result === "fight"; i++) {
        if (f.run.charge >= f.cost && f.units.length) f.burst();
        if (i % 90 === 0 && f.ready && f.units.length) f.begin();
        if (f.focus && [0, 23, 46, 69].includes(i % 90)) f.auto(idle);
        if (i % 90 === 78) f.release();
        f.tick(0.01, idle);
        assert.ok(Number.isFinite(dist(f.hero, idle)));
      }
      assert.equal(f.result, "clear", "trial " + stage);
      j = advance(f.run, [0, 3, 5, 6][stage]);
    }
  }
});
test("endless keeps scaling after the story and produces a boss every third round", () => {
  const j = start(false, true, 2);
  for (let stage = 0; stage < 12; stage++) {
    const f = new Fight({ ...j, stage }, roof);
    assert.equal(f.waves.at(-1)!.includes("D"), stage % 3 === 2);
  }
});
