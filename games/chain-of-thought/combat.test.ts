import { Armory } from "./armor.ts";
import { daySeed } from "./memory.ts";
import { trace, turn } from "./spectral.ts";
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
function sentries() {
  const f = fight();
  f.units = [];
  f.serial = 0;
  f.pack("bbb");
  return f;
}
function cut(f: Fight, ids: number[]) {
  f.begin();
  for (const id of ids) f.mark(id);
  f.release();
  for (let i = 0; i < 220 && (f.dash || f.buffered); i++) f.tick(0.01, idle);
}
test("swept targets keep order, cannot repeat and a solo hit earns no link", () => {
  const f = sentries();
  const [a, b, c] = f.units;
  cut(f, [b.id, b.id, c.id, a.id]);
  assert.deepEqual(f.trail.slice(1), [b, c, a].map(pos));
  assert.equal(f.run.charge, 2);
  assert.equal(f.run.kills, 3);
  assert.equal(f.chain, 3);
  tick(f, 120);
  cut(f, [f.units[0].id]);
  assert.equal(f.run.charge, 2);
  assert.ok(f.lock > 0.15 && f.lock < 0.25);
  f.evade(idle);
  assert.equal(f.dash?.id, 0);
});
test("rapid taps cannot be chained into permanent invulnerability", () => {
  const f = sentries();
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
test("the opening rival reaches the player in the first two seconds and counters button mashing", () => {
  for (const b of [roof, { x: 3.9, z: 8 }]) {
    const f = new Fight(start(false, false, 8), b);
    const rival = f.rival!;
    assert.equal(rival.hp, 4);
    for (let i = 0; i < 200; i++) {
      if (i % 12 === 0) f.quick(rival.id);
      tick(f, 1);
    }
    assert.ok(f.events.some((e) => e.kind === "armor"));
    assert.ok(f.damageTaken > 0);
    assert.equal(rival.hp, 4);
    assert.equal(f.run.charge, 0);
    assert.equal(f.combo, 0);
  }
});
test("a cut stops in sword range through impact and recovery on both roof layouts", () => {
  for (const bounds of [roof, { x: 3.9, z: 8 }]) {
    const f = new Fight(start(), bounds);
    const rival = f.rival!;
    assert.ok(rival.x - f.hero.x > 1.5);
    for (let i = 0; i < 170 && !f.canParry; i++) tick(f, 1);
    assert.ok(f.canParry);
    f.parry();
    f.quick(rival.id);
    let previous = pos(f.hero);
    for (let i = 0; i < 46; i++) {
      tick(f, 1);
      assert.ok(dist(f.hero, previous) < 0.45);
      assert.ok(dist(f.hero, rival) > 1.5);
      previous = pos(f.hero);
    }
    assert.equal(rival.hp, 3);
  }
});
test("a locked flurry delivers three blows, with a wider parry window and shorter flurry on Story", () => {
  for (const assist of [true, false]) {
    const f = new Fight(start(assist), roof),
      rival = f.rival!;
    f.units = [rival];
    for (let i = 0; i < 500 && !rival.stun; i++) tick(f, 1);
    assert.equal(f.events.filter((e) => e.kind === "fire").length, assist ? 2 : 3);
    assert.equal(f.parryWindow, assist ? 0.36 : 0.25);
    assert.ok(rival.stun > 0);
  }
});
test("a parry during a cut cancels the flurry and three quick strikes deal 1, 1, 2", () => {
  const f = fight(),
    rival = f.rival!;
  for (let i = 0; i < 170 && !f.canParry; i++) tick(f, 1);
  assert.ok(f.canParry);
  f.quick(rival.id);
  tick(f, 3);
  assert.ok(f.dash);
  assert.ok(f.parry());
  assert.equal(f.parry(), false);
  assert.equal(f.parries, 1);
  assert.deepEqual([rival.flurry, rival.wind, rival.swing], [0, 0, 0]);
  assert.ok(f.hitstop > 0.09 && rival.stun > 1);
  assert.ok(f.quick(rival.id));
  assert.equal(f.quick(rival.id), false);
  tick(f, 25);
  assert.equal(rival.hp, 3);
  assert.ok(Math.abs(dist(f.hero, rival) - 1.84) < 0.001);
  // A measured .115 s cut, .05 s of impact and .18 s recovery.
  tick(f, 35);
  assert.equal(rival.hp, 2);
  f.quick();
  tick(f, 41);
  assert.equal(f.combo, 3);
  assert.equal(f.rival, undefined);
  assert.equal(f.run.life, f.run.max);
  assert.equal(f.run.charge, 2);
  assert.ok(f.events.some((e) => e.kind === "finisher"));
  tick(f, 90);
  assert.equal(f.combo, 0);
});
test("pausing cancels a buffered tap without breaking a sword chain in progress", () => {
  const f = sentries();
  const [a, b, c] = f.units;
  f.begin();
  f.mark(a.id);
  f.mark(b.id);
  f.release();
  assert.ok(f.quick(c.id));
  f.cancelInput();
  tick(f, 90);
  assert.deepEqual(
    f.units.map((u) => u.id),
    [c.id],
  );
  assert.ok(f.linked);
});
test("parrying too early leaves the first strike dangerous, even with repeated key presses", () => {
  const f = fight();
  tick(f, 90);
  assert.ok(f.parry());
  assert.equal(f.parries, 0);
  tick(f, 35);
  assert.ok(f.parryable(f.rival!));
  assert.equal(f.canParry, false);
  assert.equal(f.parry(), false);
  tick(f, 17);
  assert.equal(f.run.life, 5);
});
test("parry deflects only incoming projectiles and grants one reward per volley", () => {
  const f = fight(4),
    h = f.hero;
  const incoming = { x: h.x, z: h.z - 1.7, vx: 0, vz: 6, life: 1 };
  const passing = { ...incoming, x: h.x + 2 };
  f.bolts = [incoming, { ...incoming, z: h.z - 1.4 }, passing];
  assert.ok(f.canParry);
  f.parry();
  assert.deepEqual(f.bolts, [passing]);
  assert.equal(f.run.charge, 1);
  assert.equal(f.parries, 1);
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
test("pending rewards survive a reload once, and invalid parry counts cannot enter a save", () => {
  const j = {
    ...start(),
    reward: { time: 12.4, hits: 2, reversals: 1, parries: 3 },
  };
  assert.ok(valid(j));
  assert.ok(!valid({ ...j, reward: { ...j.reward, parries: -1 } }));
  assert.ok(!valid({ ...j, reward: { ...j.reward, parries: 1.1 } }));
  assert.ok(!valid({ ...j, stage: 4 }));
  assert.equal(advance(j, 0).reward, undefined);
  assert.equal(j.reward.parries, 3);
});
function stormDuel() {
  return new Fight({ ...start(false, false, 2), stage: 1, duel: true }, roof);
}
test("Stormcoil adapts to the last conductor and rewards switching and overloading", () => {
  const f = stormDuel(),
    w = f.storm!,
    [a, b] = w.nodes,
    h = w.head;
  assert.equal(h.max, 36);
  assert.ok(!valid(f.run));
  cut(f, [h.id]);
  assert.equal(h.hp, h.max);
  cut(f, [a.id, h.id]);
  assert.equal(h.hp, 33);
  cut(f, [a.id, h.id]);
  assert.equal(h.hp, 33);
  cut(f, [a.id, b.id, h.id]);
  assert.equal(h.hp, 28);
  assert.equal(w.guarded, b.id);
  assert.equal(f.run.charge, 3);
});
test("tap an orb and then the head within a second to link, abandoned orb taps expire", () => {
  const f = stormDuel(),
    w = f.storm!;
  cut(f, [w.open[0].id]);
  assert.ok(w.valid(undefined));
  cut(f, [w.head.id]);
  assert.equal(w.head.hp, 33);
  cut(f, [w.open[0].id]);
  tick(f, 120);
  assert.ok(!w.valid(undefined));
  cut(f, [w.head.id]);
  assert.equal(w.head.hp, 33);
});
test("Stormcoil only becomes exposed when Burst interrupts a cast or a parry catches its beam", () => {
  for (const action of ["burst", "parry"]) {
    const f = stormDuel(),
      w = f.storm!;
    const act = () => {
      if (action === "burst") {
        f.run.charge = f.cost;
        f.burst();
      } else f.parry();
    };
    act();
    assert.equal(w.exposed, 0);
    for (let i = 0; i < 195 && !f.canParry; i++) tick(f, 1);
    assert.ok(w.beam && f.canParry);
    act();
    assert.ok(w.exposed > 0);
    assert.equal(w.shots.length, 0);
    cut(f, [w.head.id]);
    assert.equal(w.head.hp, 30);
    assert.equal(w.exposed, 0);
    cut(f, [w.head.id]);
    assert.equal(w.head.hp, 30);
  }
});
test("Stormcoil's crown rises at half health and the campaign dragon leads with a bite", () => {
  for (const action of ["parry", "burst", "story", "campaign"]) {
    const f = stormDuel(),
      w = f.storm!;
    f.run.assist = action === "story";
    f.run.duel = action !== "campaign";
    w.head.hp = w.head.max / 2 + 1;
    cut(f, [w.open[0].id, w.head.id]);
    assert.ok(w.rage);
    const half = w.head.max / 2;
    if (action === "story") {
      assert.ok(!w.shielded);
      cut(f, [w.open[0].id, w.head.id]);
      assert.equal(w.head.hp, half - 3);
      continue;
    }
    assert.ok(w.shielded);
    assert.ok(f.run.charge >= f.cost);
    cut(f, [w.open[0].id, w.head.id]);
    assert.equal(w.head.hp, half);
    if (action === "campaign") {
      assert.ok(w.bite && w.shielded);
      continue;
    }
    for (let i = 0; i < 210 && !f.canParry; i++) tick(f, 1);
    assert.ok(f.canParry);
    if (action === "burst") f.burst();
    else f.parry();
    assert.ok(!w.shielded);
    assert.ok(w.exposed);
    cut(f, [w.head.id]);
    assert.equal(w.head.hp, half - 6);
  }
});
test("a missed beam damages on schedule through an offensive vault, with a safe sidestep available", () => {
  for (const escape of [true, false]) {
    const f = stormDuel(),
      w = f.storm!;
    tick(f, 140);
    assert.ok(f.canParry && w.beam);
    if (escape) f.evade({ x: 7, z: f.hero.z });
    else f.quick(w.head.id);
    tick(f, 43);
    assert.equal(f.run.life, escape ? 6 : 5);
    assert.equal(w.exposed, 0);
  }
});
test("all ten trials are beatable on a narrow and wide roof with chains, parries and evasion", () => {
  for (const bounds of [roof, { x: 3.9, z: 8 }]) {
    let j = start(false, false, 1);
    for (let stage = 0; stage < chapters.length; stage++) {
      assert.ok(valid(j), "checkpoint " + stage);
      const f = new Fight(j, bounds);
      let reaction = 0,
        lock = 0,
        cue = 0;
      for (let i = 0; i < 14000 && f.result === "fight"; i++) {
        if (f.canParry) {
          if (++cue === 14) f.parry();
        } else cue = 0;
        if (f.danger && (f.throne || f.fox))
          f.evade({ x: f.hero.x + (f.hero.x > 0 ? -4 : 4), z: f.hero.z });
        if (!f.dash && !f.buffered && !f.focus && f.units.length && ++reaction >= 15) {
          if (f.rival?.stun) f.quick(f.rival.id);
          else if (
            f.run.charge >= f.cost &&
            (!f.storm || f.storm.charge > 0) &&
            !f.throne &&
            !f.fox
          )
            f.burst();
          else if (f.storm?.exposed) f.quick(f.storm.head.id);
          else if (!f.fox && !f.throne) {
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
          f.evade({
            x: f.hero.x + (f.hero.x > 0 ? -4 : 4),
            z: f.hero.z + (f.hero.z > 0 ? -4 : 4),
          });
        }
        if (f.focus) {
          if (++lock % 23 === 0) f.auto(idle);
          if (lock >= 23 * (Math.min(f.units.length, f.capacity) - 1) + 10) f.release();
        }
        f.tick(0.01, idle);
        assert.ok(Number.isFinite(dist(f.hero, idle)));
      }
      assert.equal(f.result, "clear", "trial " + stage);
      if (stage === 0) assert.ok(f.parries >= 1);
      if (stage === 1) assert.equal(f.storm?.head.hp, 0);
      if (stage === 4 || stage === 6 || stage >= 8) assert.ok(f.secondPhase);
      if (stage === 6 || stage === 9) assert.equal(f.sovereign, stage === 6 ? "moth" : "warden");
      j = advance(f.run, [0, 3, 5, 6, 8, 10, 12, 14, 16][stage]);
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

function defense(bounds = roof, assist = false) {
  return new Fight({ ...start(assist, false, 20261218), stage: 2, memory: true }, bounds);
}

test("Last Memory changes at midnight UTC and never qualifies as a campaign save", () => {
  assert.equal(daySeed(new Date("2026-12-18T20:59:59-03:00")), 20261218);
  assert.equal(daySeed(new Date("2026-12-18T21:00:00-03:00")), 20261219);
  const a = defense(),
    b = defense();
  assert.ok(!valid(a.run));
  tick(a, 510);
  tick(b, 510);
  assert.deepEqual(a.units, b.units);
  assert.equal(a.memory?.integrity, 3);
  const story = defense(roof, true);
  tick(story, 510);
  assert.equal(story.memory?.integrity, 6);
});

test("defense deadlines and focus slow together on both arena shapes", () => {
  for (const b of [roof, { x: 3.7, z: 7.8 }]) {
    const f = defense(b);
    f.begin();
    tick(f, 100);
    assert.ok(Math.abs(f.memory!.time - 0.4) < 1e-6);
    assert.ok(Math.abs(f.units[0].breach! - 4.45) < 1e-6);
    f.release();
    tick(f, 440);
    assert.equal(f.memory!.breaches, 0);
    tick(f, 10);
    assert.equal(f.memory!.breaches, 1);
    tick(f, 2000);
    assert.equal(f.result, "lost");
    assert.equal(f.memory!.integrity, 0);
    assert.equal(f.run.life, f.run.max);
  }
});
test("crossing twice in one cut costs one seal even after Burst and an early escape", () => {
  const f = defense();
  f.units = [];
  f.add("blade", { x: 0, z: -3 });
  f.add("blade", { x: 0, z: 3 });
  f.begin();
  for (const u of f.units) f.mark(u.id);
  assert.ok(f.risking);
  f.release();
  tick(f, 65);
  assert.ok(f.threat?.sealed);
  f.run.charge = 4;
  f.burst();
  assert.equal(f.echoes.length, 1);
  f.evade({ x: 4, z: 4 });
  tick(f, 161);
  assert.equal(f.run.life, f.run.max);
  assert.equal(f.memory!.breaches, 1);
  assert.equal(f.reversals, 0);
});
test("at 120 Hz a reversal remains committed even at the opening of the white flash", () => {
  const f = defense();
  f.units = [];
  f.add("blade", { x: 0, z: -4 });
  cut(f, [f.serial]);
  const e = f.threat!;
  const before = f.run.score;
  e.time = e.delay - 0.267;
  assert.ok(f.canReverse(e));
  assert.ok(f.evade({ x: 5, z: 0 }));
  assert.equal(f.threat, undefined);
  for (let i = 0; i < 62; i++) f.tick(1 / 120, idle);
  assert.ok(e.reversed);
  assert.equal(f.reversals, 1);
  assert.equal(f.memory!.integrity, 4);
  assert.equal(f.run.score, before + 1000);
});
test("the committed cut interrupts imminent breaches and keeps the previewed route", () => {
  const f = defense();
  f.units = [];
  for (const p of [
    { x: 1.34, z: 0 },
    { x: -3, z: 3 },
  ]) {
    f.add("blade", p);
    f.units.at(-1)!.breach = 0.05;
  }
  f.begin();
  for (const u of f.units) f.mark(u.id);
  const preview = f.risking;
  f.release();
  tick(f, 68);
  assert.equal(f.run.kills, 2);
  assert.equal(f.memory!.breaches, 0);
  assert.equal(f.echoes[0].crossing, preview);
});
test("a vanished mark does not discard later targets or count a kill", () => {
  const f = sentries();
  f.begin();
  for (const u of f.units) f.mark(u.id);
  f.release();
  f.units.shift();
  tick(f, 85);
  assert.equal(f.run.kills, 2);
  assert.equal(f.trail.length, 3);
});
test("a dash blocked by the edge leaves keyboard targeting intact", () => {
  const f = fight();
  f.hero.x = roof.x;
  f.begin();
  f.auto(idle);
  assert.equal(f.evade({ x: 100, z: f.hero.z }), false);
  assert.ok(f.focus && f.marks.length === 1);
});
test("damage lands as the enemy reaches the player and the previous heading holds on impact", () => {
  const f = fight();
  f.units = [];
  f.add("blade", { x: 0, z: f.hero.z - 3.2 });
  const u = f.units[0],
    h = f.hero;
  f.attack(u);
  f.enemy(u, 0.025);
  assert.equal(f.run.life, 6);
  assert.ok(u.z > u.launch.z && u.z < h.z);
  f.enemy(u, 0.132);
  assert.equal(f.run.life, 5);
  const g = sentries();
  g.begin();
  for (const v of g.units) g.mark(v.id);
  g.release();
  const first = g.hero.face;
  for (let i = 0; i < 30 && !g.hitstop; i++) g.tick(0.01, idle);
  assert.ok(g.hitstop > 0 && g.dash);
  assert.equal(first, g.hero.face);
  assert.ok(Math.abs(turn(3.1, -3.1, 0.5) - Math.PI) < 1e-6);
});
test("phantoms follow the recorded distances and the predicted escape, in either direction", () => {
  const e = {
    path: [idle, { x: 3, z: 0 }],
    prediction: { x: 3, z: 5 },
    time: 0,
    delay: 1,
    fired: false,
  };
  assert.deepEqual(pos(trace(e, 0.5)), { x: 3, z: 1 });
  assert.deepEqual(pos(trace({ ...e, reversed: true }, 0)), e.prediction);
  assert.deepEqual(pos(trace({ ...e, reversed: true }, 1)), idle);
});
test("cosmetic rewards are distinct, persistent in a session and cannot equip locked suits", () => {
  const j = start();
  const a = new Armory(null);
  a.equip(4);
  assert.equal(a.equipped, 0);
  assert.equal(a.earn({ ...j, endless: true }), undefined);
  assert.equal(a.earn(j), "Frostbite");
  assert.equal(a.earn(j), undefined);
  assert.equal(a.earn({ ...j, stage: 4 }), "Nightshade");
  assert.equal(a.earn({ ...j, stage: 4, duel: true }), "Sunbreaker");
  assert.equal(a.earn({ ...j, stage: 2, memory: true }), "Golden Crane");
  a.equip(4);
  assert.equal(a.equipped, 4);
  assert.equal(a.unlocked.size, 5);
  assert.equal(a.earn({ ...j, duel: true, stage: 1 }), "Jade Tempest");
  assert.equal(a.unlocked.size, 6);
  assert.deepEqual(j.mods, []);
});
test("Last Memory is winnable on both layouts by chaining, waiting and dashing on white", () => {
  for (const b of [roof, { x: 3.9, z: 8 }]) {
    const f = defense(b);
    let delay = 0;
    for (let i = 0; i < 9500 && f.result === "fight"; i++) {
      if (!f.dash && f.echoes.some((e) => f.canReverse(e) && e.delay - e.time < 0.13)) {
        f.evade({
          x: f.hero.x + (f.hero.x > 0 ? -4 : 4),
          z: f.hero.z + (f.hero.z > 0 ? -4 : 4),
        });
      } else if (
        f.ready &&
        !f.focus &&
        f.units.length &&
        !f.echoes.some((e) => !e.fired && !e.counter)
      ) {
        f.begin();
        f.auto(idle);
        delay = 0;
      }
      if (f.focus) {
        if (++delay % 23 === 0) f.auto(idle);
        if (delay >= 23 * (Math.min(f.capacity, f.units.length) - 1) + 13) f.release();
      }
      f.tick(0.01, idle);
    }
    assert.equal(f.result, "clear");
    assert.ok(f.reversals > 8);
    assert.equal(f.memory!.remaining, 0);
    const score = f.run.score;
    tick(f, 20);
    assert.equal(f.run.score, score);
  }
});
