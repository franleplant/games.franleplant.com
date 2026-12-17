import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Flight,
  neutral,
  fresh,
  restore,
  towable,
  clamp,
  type Save,
  type Ship,
  type Input,
} from "./sim.ts";
import { chapters, ending, mods } from "./story.ts";

const step = 1 / 90;
function run(f: Flight, seconds: number, i: Partial<Input> = {}) {
  for (let j = 0; j < Math.round(seconds / step) && f.status === "live"; j++)
    f.step(step, { ...neutral(), ...i });
}
function ep(chapter = 0, leg = 0, story = false) {
  return new Flight({
    ...fresh(story),
    chapter,
    leg,
    mods: Array(chapter).fill(0),
  });
}
function target(f: Flight, enemy: Ship, time: number, how: Partial<Input>) {
  run(f, time, { target: enemy, ...how });
}
test("all event lists are reachable and scheduled in order", () => {
  assert.equal(chapters.length, 6);
  assert.equal(mods.length, 5);
  for (const c of chapters) {
    assert.equal(c.legs.length, 4);
    for (const l of c.legs) {
      const times = l.events.map((e) => e[0]);
      assert.deepEqual(
        times,
        times.toSorted((a, b) => a - b),
        l.name,
      );
      if (l.seconds > 0) assert.ok(times.at(-1)! <= l.seconds);
    }
  }
});
test("flight integrates velocity, limits diagonal movement and respects bounds", () => {
  const f = ep();
  run(f, 0.1, { x: 1, y: 1 });
  assert.ok(f.x > 0 && f.x < 2);
  run(f, 1.4, { x: 1, y: 1 });
  assert.equal(f.x, 24);
  assert.equal(f.y, 12);
  run(f, 2.5, { x: -1, y: -1 });
  assert.equal(f.x, -24);
  assert.equal(f.y, -12);
  const x = f.dist;
  run(f, 1, { boost: true });
  assert.ok(f.dist - x > 70);
  assert.ok(f.energy < 82);
});
test("gates reward accurate flight once and restore boost and shield", () => {
  const f = ep();
  run(f, 3.65);
  f.energy = f.shield = 0;
  run(f, 0.4);
  assert.equal(f.save.rings, 1);
  assert.equal(f.energy, 100);
  assert.ok(f.shield >= 24);
  const m = ep();
  run(m, 4, { x: 1 });
  assert.equal(m.save.rings, 0);
});
test("dodging a near shot reflects damage and grants shields once", () => {
  const f = ep();
  f.shield = 8;
  f.sinceHit = 1;
  const e = f.add("wing", 0, 0, 56, 3);
  f.shots.push({ x: 0, y: 0, z: 6, vx: 0, vy: 0, vz: -30, damage: 22 });
  run(f, 0.25, { roll: true });
  assert.equal(f.save.deflect, 1);
  assert.equal(e.hp, 2);
  assert.equal(f.shield, 13);
  run(f, 0.5, { roll: true });
  assert.ok(f.roll < 0 && f.rollCD > 0);
});
test("heat lockout blocks fire then vents, and armor cannot be shot through", () => {
  const f = ep();
  f.spawn("prison");
  const s = f.actors[0];
  target(f, s, 4.18, { fire: true });
  assert.equal(s.hp, s.max);
  assert.ok(f.vent > 0);
  const n = f.over;
  target(f, s, 0.7, { fire: true });
  assert.equal(f.over, n);
  target(f, s, 1.2, { tow: true });
  assert.equal(s.armor, 0);
  target(f, s, 1.6, { fire: true });
  assert.ok(s.dead);
  const box = f.actors.find((a) => a.type === "box")!;
  target(f, box, 1.2, { tow: true });
  assert.ok(box.dead);
});
test("multi-lock holds until release, fires one salvo and respects cooldown", () => {
  const f = ep();
  f.spawn("wing", 2);
  const [a, b] = f.actors;
  target(f, a, 0.2, { paint: true });
  target(f, b, 0.1, { paint: true });
  assert.equal(f.locks.length, 2);
  assert.equal(f.missiles.length, 0);
  run(f, step);
  assert.equal(f.missiles.length, 4);
  target(f, b, 0.12, { paint: true });
  assert.equal(f.locks.length, 0);
  run(f, 1);
  assert.ok(a.dead && b.dead);
  assert.equal(f.save.kills, 2);
});
test("capture a fuel cell and use it to destroy red armor", () => {
  const f = ep(4, 0);
  run(f, 1.1);
  const [armor, cell] = f.actors;
  target(f, armor, 0.4, { fire: true });
  assert.equal(armor.hp, 1);
  target(f, cell, 1.2, { tow: true });
  assert.equal(f.fuel, true);
  target(f, armor, 0.1, { paint: true });
  run(f, 1);
  assert.equal(f.fuel, false);
  assert.equal(armor.dead, true);
});
test("cloaked ships are intangible between pulses", () => {
  const f = ep(3, 0);
  run(f, 0.3);
  const s = f.actors[0];
  target(f, s, 0.4, { fire: true });
  assert.equal(s.hp, s.max);
  run(f, step, { ping: true });
  assert.ok(s.lit > 0);
  target(f, s, 0.8, { fire: true });
  assert.ok(s.dead);
  run(f, 3.25);
  assert.ok(f.actors.some((a) => a.lit < 0) && f.pingCD > 0);
});
test("hull, convoy and timed exits can fail independently", () => {
  const hull = ep(0, 1);
  run(hull, 35);
  assert.equal(hull.status, "lost");
  assert.equal(hull.hull, 0);
  const escort = ep(2, 0);
  run(escort, 19);
  assert.equal(escort.status, "lost");
  assert.equal(escort.ark, 0);
  const race = ep(3, 2);
  run(race, 49);
  assert.equal(race.status, "lost");
  assert.match(race.reason, /wave/);
});
test("checkpoint isolates failed rescues and loot, storage validation rejects invalid data", () => {
  const a = fresh();
  const f = new Flight(a);
  f.spawn("pod");
  target(f, f.actors[0], 1.5, { tow: true });
  assert.deepEqual(f.save.crew, [0]);
  assert.deepEqual(a.crew, []);
  assert.deepEqual(restore(JSON.stringify(f.save)), f.save);
  for (const obj of [
    { ...a, chapter: 12 },
    { ...a, mods: [0] },
    { ...a, leg: 6 },
    { ...a, crew: [12] },
  ])
    assert.equal(restore(JSON.stringify(obj)), undefined);
  assert.equal(restore("!bad"), undefined);
});
test("a missed rescue expires and the pilot can still finish", () => {
  const f = ep();
  f.spawn("pod");
  run(f, 19);
  assert.equal(f.save.crew.length, 0);
  assert.ok(!f.actors.some((a) => a.type === "pod"));
});
test("last light is once per flight, shields recover after a delay", () => {
  const f = ep(5);
  f.save.mods[4] = 1;
  f.damage(500, "test");
  assert.equal(f.hull, 35);
  run(f, 4.7);
  assert.ok(f.shield > 0);
  f.damage(500, "test");
  assert.equal(f.hull, 0);
});
test("Pilot races need deliberate steering, Story still accepts boost alone", () => {
  let runs = 0;
  for (const [c, level] of chapters.entries())
    for (const [leg, scene] of level.legs.entries()) {
      if (scene.mode !== "race") continue;
      runs++;
      const pilot = ep(c, leg);
      pilot.save.mods[3] = 1;
      run(pilot, 54, { boost: true });
      assert.equal(pilot.raceGates, 0);
      assert.equal(pilot.status, "lost");
      const story = ep(c, leg, true);
      run(story, 54, { boost: true });
      assert.equal(story.requiredGates, 0);
      assert.equal(story.status, "won");
    }
  assert.equal(runs, 3);
});
function fly(f: Flight, rescue: boolean) {
  // Exercise the public controls at a human-scale decision interval. No direct damage or teleportation.
  let fireDelay = 0;
  while (f.status === "live" && f.t < 125) {
    const i = neutral();
    const gate =
      (rescue && f.actors.find((s) => s.type === "pod")) ||
      f.actors.find((s) => s.type === "gate" && s.z > 0);
    i.x = clamp(((gate?.x ?? Math.cos(f.t * 1.3) * 18) - f.x) * 0.28, -1, 1);
    i.y = clamp(((gate?.y ?? Math.sin(f.t * 1.3) * 10) - f.y) * 0.28, -1, 1);
    i.roll =
      f.shots.some((s) => s.z < 10) ||
      f.actors.some(
        (e) => (e.type === "spin" || e.type === "wall") && e.z < 13 && e.z > 0,
      );
    i.echo = f.save.charge >= 100 && f.visibleEnemies.length > 0;
    i.ping = f.actors.some((s) => s.lit < 0);
    i.boost =
      f.leg.mode === "race" ||
      f.actors.some((s) => s.type === "rock" && s.z < 18);
    const tow = f.actors.find(
      (s) =>
        towable(s) &&
        (rescue || s.type !== "pod") &&
        !(f.fuel && s.type === "ammo"),
    );
    const bomb = f.fuel && f.missionTarget;
    const priority = [
      "torpedo",
      "bomber",
      "duel",
      "gun",
      "hub",
      "fang",
      "prison",
      "wing",
      "shade",
      "mines",
      "mirror",
    ];
    const enemy = f.visibleEnemies.sort(
      (a, b) => priority.indexOf(a.type) - priority.indexOf(b.type),
    )[0];
    i.target = bomb || tow || enemy;
    i.tow = !!tow && !bomb;
    i.fire = !i.tow && !!enemy && !bomb;
    i.paint = !i.tow && !!i.target && fireDelay <= 0 && f.missileCD <= 0;
    if (i.paint) fireDelay = 0.45;
    else fireDelay -= 0.1;
    run(f, 0.1, i);
  }
}
for (const rescue of [true, false])
  test(
    "full Pilot campaign " +
      (rescue ? "with every rescue" : "without passengers"),
    () => {
      let s: Save = fresh();
      for (let c = 0; c < chapters.length; c++) {
        for (let l = 0; l < 4; l++) {
          s.chapter = c;
          s.leg = l;
          const f = new Flight(s);
          fly(f, rescue);
          assert.equal(
            f.status,
            "won",
            f.leg.name +
              " " +
              f.reason +
              " " +
              f.actors.map((e) => e.type).join(","),
          );
          s = restore(JSON.stringify(f.save))!;
        }
        if (c < 5) s.mods.push(rescue ? 0 : 1);
      }
      assert.equal(s.crew.length, rescue ? 6 : 0);
      assert.ok(s.kills > 100 && s.rings > 14 && s.deflect > 0);
      assert.notDeepEqual(
        ending(true, s.crew.length),
        ending(false, s.crew.length),
      );
      assert.notDeepEqual(ending(true, 0), ending(true, 6));
    },
  );
test("a rescue on Pilot requires steering near the capsule", () => {
  const f = ep();
  f.spawn("pod", 19);
  const pod = f.actors[0];
  target(f, pod, 2, { tow: true });
  assert.equal(pod.tow, 0);
  target(f, pod, 0.72, { x: 1, tow: true });
  target(f, pod, 1.3, { tow: true });
  assert.deepEqual(f.save.crew, [0]);
});
test("Echo spends its charge, restores shields and covers both flanks", () => {
  const f = ep();
  f.save.charge = 100;
  f.shield = 0;
  f.spawn("wing", 2);
  run(f, 0.1, { echo: true });
  assert.equal(f.save.charge, 0);
  assert.equal(f.shield, 50);
  assert.ok(
    f.actors.filter((s) => s.type === "wing").every((s) => s.hp < s.max),
  );
  run(f, 1);
  assert.equal(f.save.kills, 2);
  assert.equal(f.save.charge, 0);
  run(f, 7);
  assert.ok(f.echo <= 0);
});
test("salvo upgrades and a rescued courier apply immediately without altering the previous save", () => {
  const save = { ...fresh(), chapter: 3, mods: [1, 1, 0], crew: [0, 1] };
  const f = new Flight(save);
  assert.equal(f.tubes, 7);
  assert.equal(f.rollTime, 1);
  const s = f.add("box", 12, 0, 54, 3);
  target(f, s, 0.8, { tow: true });
  assert.ok(s.dead);
});
test("boss requires destroyed turrets, even a strong missile cannot bypass the shield", () => {
  const f = ep(5, 2);
  run(f, 0.2);
  const hub = f.actors.find((s) => s.type === "hub")!;
  f.hit(hub, 10000);
  assert.equal(hub.hp, hub.max);
  assert.equal(f.bossDead, false);
  assert.equal(f.actors.filter((s) => s.type === "gun").length, 6);
});
test("a destroyed torpedo cannot damage Lark and an escaped one does", () => {
  const f = ep(2, 0);
  run(f, 1.5);
  const s = f.actors[0];
  target(f, s, 0.25, { fire: true });
  assert.ok(s.dead);
  run(f, 6);
  assert.equal(f.ark, 80);
});
