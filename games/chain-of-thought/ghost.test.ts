import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { Armory } from "./armor.ts";
import { Fight, valid } from "./combat.ts";
import { clock, duel, GhostRun, opponents, readGhost } from "./ghost.ts";
import { menuKey, PointerGuard } from "./selection.ts";

function storage(t: TestContext) {
  const prior = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    },
  });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, "localStorage", prior);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  return data;
}

test("each race fight uses its practice seed but keeps only the chosen kit and current links", (t) => {
  const data = storage(t);
  for (const assist of [false, true]) {
    const race = new GhostRun(assist);
    let j = duel(0, assist);
    for (const [i, stage] of [0, 1, 4, 6, 9].entries()) {
      const practice = duel(i, assist);
      assert.equal(j.seed, practice.seed);
      assert.equal(j.stage, stage);
      assert.equal(j.assist, assist);
      assert.equal(j.max, assist ? 9 : 6);
      assert.equal(j.life, j.max - i);
      assert.equal(valid(j), false);
      const fight = new Fight(j, { x: 9, z: 5.48 });
      assert.ok(fight.rival || fight.boss || fight.storm);
      if (stage === 4) {
        assert.deepEqual(practice.mods, [0, 3, 5, 6]);
        assert.deepEqual(j.mods, [11, 5]);
      }
      race.clear(10 + i);
      if (stage === 9) {
        assert.equal(race.next(j, true), undefined);
        assert.deepEqual(j.mods, [11, 5, 9, 17]);
        break;
      }
      assert.equal(readGhost(assist), undefined);
      j.charge = 7;
      const wounded = { ...j, life: 1 };
      assert.equal(race.next(wounded, true), undefined);
      assert.equal(race.next(wounded, false)?.life, 3);
      const mend = race.next(j, false)!;
      assert.equal(mend.life, Math.min(j.max, j.life + 2));
      assert.deepEqual(mend.mods, j.mods);
      const steal = race.next(j, true)!;
      assert.equal(steal.charge, 7);
      assert.equal(steal.life, j.life - 1);
      assert.equal(steal.mods.length, j.mods.length + 1);
      j = steal;
    }
    assert.equal(clock(race.total), "1:00.00");
  }
  assert.deepEqual([...data.keys()], ["cot:ghost:1:standard", "cot:ghost:1:story"]);
});

test("the ghost follows the best complete run's cumulative damage and split times", (t) => {
  const data = storage(t);
  const record = new GhostRun(false);
  assert.equal(record.remaining(0), undefined);
  for (const _ of opponents) {
    record.sample(3.25, { hp: 10, max: 20 });
    record.sample(4, { hp: 10, max: 20 });
    record.clear(10);
  }
  assert.ok(record.personalBest);
  assert.equal(record.total, 5000);
  assert.deepEqual(record.rounds[1], [
    [1325, 50],
    [2000, 0],
  ]);
  const next = new GhostRun(false);
  assert.equal(next.remaining(3.24), 100);
  assert.equal(next.remaining(3.25), 50);
  assert.equal(next.remaining(10), 0);
  next.clear(9);
  assert.equal(next.difference, -100);
  assert.equal(next.target, 2000);
  assert.equal(next.remaining(4.24), 100);
  assert.equal(next.remaining(4.25), 50);
  next.clear(12.57);
  assert.equal(next.difference, 157);
  assert.equal(next.segment(1), 1257);
  assert.equal(next.remaining(2), 50);
  assert.deepEqual(readGhost(false), record.rounds);
  assert.equal(readGhost(true), undefined);
  const contender = new GhostRun(false);
  for (const _ of opponents) contender.clear(9);
  assert.ok(contender.personalBest);
  for (let i = 0; i < 3; i++) next.clear(8);
  assert.ok(next.total < record.total && next.total > contender.total);
  assert.ok(!next.personalBest);
  assert.deepEqual(readGhost(false), contender.rounds);
  assert.equal(data.size, 1);
});

test("ignore broken traces and preserve previously selected armor on a full unlock", (t) => {
  const data = storage(t);
  const key = "cot:ghost:1:standard";
  for (const bad of [
    "oops",
    "[]",
    "null",
    ...[
      [
        [1, 60],
        [2, 70],
        [3, 0],
      ],
      [[1, 100]],
      [
        [2, 40],
        [1, 0],
      ],
      [[1, "bad"]],
      [[0, 0]],
      [[2, -1]],
    ].map((f) => JSON.stringify(opponents.map(() => f))),
  ]) {
    data.set(key, bad);
    assert.equal(readGhost(false), undefined);
  }
  data.set("cot:armory", JSON.stringify({ earned: [0, 2, 6], selected: 6 }));
  const closet = new Armory(null);
  assert.equal(closet.earn("ghost"), "Afterimage");
  assert.equal(closet.earn("ghost"), undefined);
  const restored = new Armory(null);
  assert.equal(restored.equipped, 6);
  assert.deepEqual([...restored.unlocked], [0, 2, 6, 9]);
});

test("finishing a fight does not turn attack taps or a held key into a mod choice", () => {
  assert.equal(menuKey("Space", false), 0);
  assert.equal(menuKey("Space", true), 0);
  assert.equal(menuKey("Enter", true), 0);
  assert.equal(menuKey("ArrowLeft", false), -1);
  assert.equal(menuKey("ArrowDown", false), 1);
  assert.equal(menuKey("Enter", false), undefined);
  assert.equal(menuKey("Tab", false), undefined);
  const guard = new PointerGuard();
  assert.ok(guard.accept(0));
  guard.attack(1000);
  for (let t = 1050; t <= 2000; t += 95) assert.ok(!guard.accept(t));
  assert.ok(guard.accept(2290));
});
