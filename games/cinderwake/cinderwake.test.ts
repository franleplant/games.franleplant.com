import assert from "node:assert/strict";
import { test } from "node:test";
import {
  Game,
  cost,
  has,
  idle,
  journey,
  priceAt,
  restore,
  stepTime,
} from "./engine.ts";
import {
  bearing,
  dist,
  offset,
  point,
  route,
  seals,
  terrain,
  walkable,
} from "./world.ts";

function duel() {
  const g = new Game(journey(894));
  g.s.world.rocks = [];
  g.s.encounter = 0;
  Object.assign(g.s.p, { x: 0, z: 0 });
  return g;
}

test("cloud passes have reproducible topology, two seals and a physically locked throne", () => {
  for (let act = 0; act < 3; act++) {
    const w = terrain(act, 331);
    assert.deepEqual(w, terrain(act, 331));
    assert.equal(new Set(w.foxes.map((f) => f.home)).size, 3);
    const start = w.isles[0],
      a = w.isles[5],
      b = w.isles[6];
    const midpoint = offset(a, bearing(a, b), dist(a, b) / 2);
    assert.equal(walkable(w, midpoint), false);
    for (const seal of [3, 4]) {
      assert.deepEqual(route(w, start, 6), []);
      w.isles[seal].clear = true;
    }
    assert.equal(walkable(w, midpoint), true);
    assert.equal(seals(w), 2);
    for (const i of w.isles) assert.equal(route(w, start, i.id).at(-1), i.id);
  }
});

test("map steering joins every bridge from both ends without dropping the hero", () => {
  for (let act = 0; act < 3; act++)
    for (const seed of [113, 999712241]) {
      const s = journey(seed);
      s.world = terrain(act, seed);
      for (const isle of s.world.isles) isle.clear = true;
      const g = new Game(s);
      for (const { a, b } of s.world.bridges)
        for (const [start, end] of [
          [a, b],
          [b, a],
        ]) {
          const from = s.world.isles[start],
            to = s.world.isles[end];
          Object.assign(s.p, { x: from.x, z: from.z });
          g.go(end);
          for (let j = 0; j < 480 && g.navigate.length; j++) {
            g.player(idle, 1 / 60);
            assert.ok(walkable(s.world, s.p));
          }
          assert.ok(
            dist(to, s.p) < 0.2,
            `blocked at ${start} to ${end} in act ${act}`,
          );
        }
    }
});

test("a route rejoins the road from the far side of a boulder", () => {
  const s = journey(103);
  const g = new Game(s);
  s.world.rocks = [{ x: 2.7, z: 0, r: 1.08, tree: false }];
  Object.assign(s.p, { x: 5, z: 0 });
  g.go(3);
  for (let i = 0; i < 700 && g.navigate.length; i++) g.player(idle, 1 / 60);
  assert.ok(dist(s.p, s.world.isles[3]) < 0.19);
});

test("a timed step returns a strike, grants fire and leaves the attacker stunned", () => {
  const g = duel(),
    s = g.s,
    e = g.spawn(1, { x: 0, z: 2 });
  g.tick({ ...idle, step: true });
  g.hurt(17, 0, e);
  assert.equal(s.perfect, 1);
  assert.equal(s.p.hp, s.p.max);
  assert.ok(s.p.fire >= 58);
  assert.ok(e.stun > 0);
  g.hurt(12, 0, e);
  assert.equal(s.perfect, 1);
  for (let j = 0; j < 50; j++) g.player(idle, 1 / 60);
  g.hurt(12, 0);
  assert.equal(s.p.hp, s.p.max - 12);
});

test("projectiles reflect back, travel and damage the shooter", () => {
  const g = duel(),
    s = g.s,
    e = g.spawn(2, { x: 0, z: 4 });
  s.p.parry = 0.15;
  g.shoot({ x: 0, z: 0.85 }, Math.PI, 10, 12);
  for (let i = 0; i < 18; i++) g.missiles(1 / 60);
  assert.equal(s.p.hp, s.p.max);
  assert.ok(e.hp < e.max);
  assert.equal(s.perfect, 1);
});

test("Draw hits behind the hero and wind blades pierce once per target", () => {
  const g = duel(),
    s = g.s;
  s.bag[5] = 1;
  const a = g.spawn(3, { x: 0, z: 1.5 }),
    b = g.spawn(3, { x: 0, z: -2 });
  for (let i = 0; i < 36; i++) g.player({ ...idle, draw: true }, 1 / 60);
  assert.equal(a.hp, a.max);
  g.player(idle, 1 / 60);
  assert.ok(a.hp < a.max && b.hp < b.max);
  const hp = a.hp;
  for (let i = 0; i < 10; i++) g.missiles(1 / 60);
  assert.equal(a.hp, hp - 18);
});

test("launching a foe can cause a cliff kill, a wall slam or a transfer of momentum", () => {
  const g = duel(),
    s = g.s;
  const fall = g.spawn(0, { x: 0, z: 7.61 });
  fall.vz = 12;
  g.move(fall, 0, 0.3, true);
  assert.equal(s.falls, 1);
  assert.equal(s.kills, 1);
  g.kill(fall);
  assert.equal(s.kills, 1);
  s.world.rocks.push({ x: 4, z: 0, r: 1, tree: false });
  const wall = g.spawn(3, { x: 2, z: 0 });
  wall.vx = 18;
  g.move(wall, 0.3, 0, true);
  assert.equal(wall.hp, wall.max - 16);
  assert.ok(wall.vx < 0);
  const a = g.spawn(0, { x: 0, z: -3 }),
    b = g.spawn(0, { x: 0, z: -4 });
  a.vz = -20;
  g.enemy(a, 1 / 60);
  assert.ok(b.vz < 0 && b.hp < b.max);
});

test("step does not cross the island edge or hit the same target twice", () => {
  const g = duel(),
    s = g.s;
  const e = g.spawn(1, { x: 0, z: 1.4 });
  g.player({ ...idle, step: true }, 1 / 60);
  for (let i = 0; i < 11; i++) g.player(idle, 1 / 60);
  assert.equal(e.hp, e.max - 11);
  for (let i = 0; i < 300; i++) g.player({ x: 0, z: 1, step: true }, 1 / 60);
  assert.ok(s.p.z < 8);
});

test("daily relic choices are independent of combat duration and attack rolls", () => {
  const still = new Game(journey(20261217, 0, "daily"));
  const moving = new Game(journey(20261217, 0, "daily"));
  for (let i = 0; i < 79; i++) moving.rng();
  for (const isle of still.s.world.isles)
    assert.deepEqual(still.offers(isle.id), moving.offers(isle.id));
  assert.notDeepEqual(still.offers(1), still.offers(2));
});
test("a second Firefly increases burn damage", () => {
  const burn = (rank: number) => {
    const g = duel();
    const enemy = g.spawn(3, { x: 0, z: 2 });
    g.s.bag[0] = rank;
    g.hit(enemy, 1, 0, 1, 0);
    const before = enemy.hp;
    g.enemy(enemy, 1 / 60);
    return before - enemy.hp;
  };
  assert.ok(burn(1) > 0);
  assert.ok(burn(2) > burn(1));
});
test("school powers, duplicate limits, nova cost and step cooldown stack", () => {
  const g = duel(),
    s = g.s;
  for (const id of [3, 3, 1, 6, 6, 7, 10, 9, 8]) g.loot(id);
  assert.ok(has(s, 0) && has(s, 1) && has(s, 2) && !has(s, 3));
  assert.equal(cost(s), 60);
  assert.ok(stepTime(s) < 0.88);
  for (let i = 0; i < 60; i++) {
    const offer = g.offers();
    assert.equal(new Set(offer).size, 3);
    assert.ok(!offer.includes(3) && !offer.includes(6));
  }
  g.wave(s.world.isles[0]);
  g.hurt(25, 1);
  assert.equal(s.p.hp, s.p.max);
  assert.equal(s.p.shield, 0);
});

test("merchant rejects overspending, repeat purchases and forged choices", () => {
  const g = duel(),
    s = g.s;
  s.store = [1, 4, 11];
  s.coins = 290;
  g.show("shop");
  assert.equal(g.buy(-1), false);
  assert.equal(g.buy(0), false);
  assert.ok(g.buy(1));
  assert.equal(priceAt(s, 1), 95);
  assert.ok(g.buy(2));
  assert.equal(g.buy(2), false);
  assert.equal(s.coins, 165);
  assert.ok(g.buy(1));
  assert.equal(g.buy(1), false);
  assert.equal(s.coins, 70);
  g.show("gift");
  s.choices = [1, 3, 9];
  g.choose(15);
  assert.equal(s.panel, "gift");
  assert.equal(s.bag[15], 0);
});

test("a cleared fox den gives one rescue only, three dens earn a revival", () => {
  const s = journey(473);
  const g = new Game(s);
  for (const f of s.world.foxes) {
    s.world.isles[f.home].clear = true;
    Object.assign(s.p, { x: f.x, z: f.z });
    g.tick(idle);
    g.tick(idle);
  }
  assert.equal(s.foxes, 3);
  assert.equal(s.hearts, 2);
  assert.equal(s.coins, 45);
});

test("defeat resets the unfinished arena and restores the checkpoint", () => {
  const g = duel(),
    s = g.s;
  s.encounter = 3;
  s.visited = 3;
  s.checkpoint = 1;
  s.world.isles[1].clear = true;
  s.world.isles[3].wave = 2;
  g.spawn(3, s.world.isles[3]);
  g.hurt(999, 0);
  assert.equal(s.panel, "revive");
  g.choose();
  assert.equal(s.world.isles[3].wave, 0);
  assert.equal(s.enemies.length, 0);
  assert.equal(dist(s.world.isles[1], s.p), 0);
  assert.equal(s.hearts, 0);
  g.hurt(999, 0);
  assert.equal(s.panel, "lost");
});

test("a counter or fully drawn blade pierces a late guardian's ward", () => {
  const g = duel(),
    foe = g.spawn(5, { x: 0, z: 2 });
  foe.phase = 2;
  const hp = foe.hp;
  g.hit(foe, 40, 0, 0, 0);
  assert.ok(hp - foe.hp < 20);
  const current = foe.hp;
  g.hit(foe, 40, 0, 0, 0, "", true);
  g.hit(foe, 40, 0, 0, 0, "RETURN");
  assert.equal(current - foe.hp, 80);
});
test("saves rebuild missing terrain and reject invalid islands", () => {
  const run = journey(54);
  const bad = JSON.parse(JSON.stringify(run));
  bad.world.rocks = null;
  assert.deepEqual(restore(bad)?.world, run.world);
  bad.world.isles[0] = null;
  assert.equal(restore(bad), null);
});
test("save round trips preserve pending offers, damage timers and deterministic future combat", () => {
  const g = new Game(journey(87123, 2, "daily"));
  for (let i = 0; i < 58; i++) g.tick(idle);
  const copy = restore(JSON.parse(JSON.stringify(g.s)));
  assert.ok(copy);
  const next = new Game(copy);
  for (let i = 0; i < 820 && !g.s.panel; i++) {
    g.tick(idle);
    next.tick(idle);
  }
  assert.equal(g.s.panel, "gift");
  assert.deepEqual(g.s, next.s);
  assert.deepEqual(
    restore(JSON.parse(JSON.stringify(g.s)))?.choices,
    g.s.choices,
  );
  assert.equal(restore({ ...copy, bag: [1] }), null);
  assert.equal(restore({ version: 0 }), null);
  assert.equal(restore(null), null);
});

test("an entire normal journey is winnable through the same movement, combat and reward actions", () => {
  const g = new Game(journey(732345));
  const { s } = g;
  const phases = new Set<string>();
  for (let t = 0; t < 30000; t++) {
    if (s.panel) {
      if (s.panel === "won" || s.panel === "lost") break;
      if (s.panel === "shop") while (g.buy(1)) {}
      g.choose(["seal", "gift", "cache"].includes(s.panel) ? s.choices[0] : 0);
      continue;
    }
    const i = s.world.isles;
    const e = s.enemies
      .filter((e) => e.hp > 0)
      .sort((a, b) => dist(s.p, a) - dist(s.p, b))[0];
    if (s.encounter === -1 && i[0].clear) {
      const dst = [9, 1, 7, 3, 5, 4, 8, 2, 6].find((a) => !i[a].clear);
      if (!g.navigate.length) g.go(dst!);
      g.tick(idle);
    } else if (e) {
      for (const foe of s.enemies)
        if (foe.kind >= 5) phases.add(foe.kind + "." + foe.phase);
      const v = dist(s.p, e) > 1.85 ? point(bearing(s.p, e)) : idle;
      const step = s.enemies.some(
        (f) =>
          f.attack && f.attack.time < 0.11 && dist(f, s.p) < f.attack.r + 1,
      );
      const nova =
        s.p.fire >= cost(s) && s.enemies.some((f) => dist(f, s.p) < 5);
      g.tick({ ...v, step, nova });
    } else g.tick(idle);
    g.fx = [];
  }
  assert.equal(s.panel, "won");
  assert.equal(s.trial, 3);
  assert.ok(s.perfect > 0);
  assert.ok(s.kills >= 140);
  assert.equal(phases.size, 9, Array.from(phases).join(" "));
});

test("guardian vows change counter, combo, nova and lethal-hit rules", () => {
  const g = duel(),
    s = g.s;
  s.vows = [0, 0];
  s.p.parry = 0.15;
  const e = g.spawn(3, { x: 0, z: 2 });
  g.hurt(15, 0, e);
  assert.equal(s.shots.filter((q) => q.own).length, 6);
  s.p.fire = cost(s);
  g.player({ ...idle, nova: true }, 1 / 60);
  assert.equal(e.stun, 2);
  const echo = duel();
  echo.s.vows = [1, 1];
  echo.spawn(3, { x: 0, z: 2 });
  echo.shoot({ x: 2, z: 0 }, 0, 10, 10);
  echo.s.p.combo = 2;
  echo.s.p.chain = 1;
  echo.player(idle, 1 / 60);
  assert.equal(echo.s.shots.length, 0);
  echo.s.p.fire = 50;
  echo.hurt(200, 0);
  assert.equal(echo.s.p.hp, 30);
  assert.equal(echo.s.p.fire, 10);
  echo.s.p.inv = 0;
  echo.s.p.fire = 80;
  echo.hurt(200, 0);
  assert.equal(echo.s.panel, "revive");
});
