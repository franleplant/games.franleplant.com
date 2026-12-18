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
  assert.equal(boss.hp, boss.max - 1);
  f.add("blade", { x: -2, z: 1 });
  f.add("blade", { x: 2, z: 1 });
  boss.wind = 0.83;
  cut(f, [boss.id + 1, boss.id + 2, boss.id]);
  assert.equal(f.message, "Cast broken");
  assert.equal(boss.hp, boss.max - 4);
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
test("the five trials are beatable on a narrow and wide roof with chains and timed evasion", () => {
  for (const bounds of [roof, { x: 3.9, z: 8 }]) {
    let j = start(false, false, 1);
    for (let stage = 0; stage < chapters.length; stage++) {
      const f = new Fight(j, bounds);
      let reaction = 0,
        lock = 0;
      for (let i = 0; i < 14000 && f.result === "fight"; i++) {
        if (!f.dash && !f.buffered && !f.focus && f.units.length && ++reaction >= 15) {
          if (f.run.charge >= f.cost) f.burst();
          else {
            f.begin();
            f.auto(idle);
            lock = 0;
          }
          reaction = 0;
        }
        if (
          !f.dash &&
          f.echoes.some((e) => !e.fired && e.delay - e.time < 0.21 && f.inPath(e, f.hero))
        ) {
          f.evade({ x: f.hero.x + (f.hero.x > 0 ? -4 : 4), z: f.hero.z + (f.hero.z > 0 ? -4 : 4) });
        }
        if (f.focus) {
          if (++lock % 23 === 0) f.auto(idle);
          if (lock >= 23 * (Math.min(f.units.length, f.capacity) - 1) + 10) f.release();
        }
        f.tick(0.01, idle);
        assert.ok(Number.isFinite(dist(f.hero, idle)));
      }
      assert.equal(f.result, "clear", "trial " + stage);
      if (stage === 4) assert.ok(f.secondPhase);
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

test("the Architect cannot skip its shield phase, even if a finisher overkills it", () => {
  const f = new Fight({ ...start(false, false, 7), stage: 4, duel: true }, roof);
  assert.equal(f.waves.length, 1);
  assert.ok(!valid(f.run));
  const boss = f.boss!;
  f.hit(boss, 100);
  assert.equal(boss.hp, 14);
  const mirrors = f.units.filter((u) => u.kind === "mirror");
  assert.equal(mirrors.length, 2);
  f.hit(boss, 12);
  assert.equal(boss.hp, 14);
  for (const m of mirrors) f.hit(m, 3);
  assert.ok(!f.shielded);
  f.hit(boss, 3);
  assert.equal(boss.hp, 11);
});
test("red replays survive Burst, and a reversal can destroy a mirror and repair life", () => {
  const f = fight(3);
  f.units = [];
  f.arrivals = "";
  f.run.mods = [0, 3, 4];
  f.run.life = 3;
  f.add("mirror", idle);
  cut(f, [f.serial]);
  f.run.charge = 8;
  f.burst();
  assert.equal(f.echoes[0].sealed, true);
  tick(f, 132);
  f.evade({ x: 4, z: -2 });
  tick(f, 32);
  assert.equal(f.reversals, 1);
  assert.equal(f.run.life, 4);
  assert.equal(f.units.length, 0);
});
test("the second pack prevents early victory", () => {
  const f = fight();
  f.waves = ["b|gg"];
  f.wave = 0;
  f.units = [];
  f.spawn();
  cut(f, [f.serial]);
  tick(f, 110);
  assert.equal(f.result, "fight");
  assert.deepEqual(
    f.units.map((u) => u.kind),
    ["guard", "guard"],
  );
});
test("charged Aftershock only reaches distant targets at six links", () => {
  const f = fight();
  f.run.mods = [0, 3];
  f.units = [];
  f.add("blade", { x: -9, z: -5 });
  f.run.charge = 3;
  f.burst();
  assert.equal(f.units.length, 1);
  f.run.charge = 6;
  f.burst();
  assert.equal(f.units.length, 0);
});
test("the tell and projectile pattern use the same angles", () => {
  const f = fight(4);
  f.units = [];
  for (const kind of ["eye", "god", "god"] as const) {
    f.add(kind, idle);
    const u = f.units.at(-1)!;
    const preview = f.volley(u);
    f.bolts = [];
    f.attack(u);
    assert.equal(f.bolts.length, preview.length);
    for (const [i, b] of f.bolts.entries()) {
      assert.ok(Math.abs(Math.sin(preview[i].angle) * preview[i].speed - b.vx) < 1e-6);
      assert.ok(Math.abs(Math.cos(preview[i].angle) * preview[i].speed - b.vz) < 1e-6);
    }
  }
  assert.equal(f.bolts.length, 24);
});
test("crossfire locks the previous hero position and respects the warning time", () => {
  for (const move of [false, true]) {
    const f = fight(4);
    f.units = [];
    f.add("god", { x: -8, z: -4 });
    f.bossTimer = 5;
    f.boss!.delay = 4;
    f.crossfire();
    tick(f, 104);
    assert.equal(f.run.life, 6);
    if (move) f.evade({ x: 6, z: 0 });
    tick(f, 25);
    assert.equal(f.run.life, move ? 6 : 5);
  }
});
