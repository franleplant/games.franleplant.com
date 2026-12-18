import test from "node:test";
import assert from "node:assert/strict";
import { mastery } from "./mastery.ts";

function store(initial: string | null = null) {
  return {
    getItem: () => initial,
    setItem: (_key: string, value: string) => {
      initial = value;
    },
  };
}
test("Mastery points carry over across runs and reloading a checkpoint never pays twice", () => {
  const storage = store();
  const a = mastery(storage);
  assert.equal(a.stats().points, 1);
  assert.equal(a.earn({ kills: 29, stage: 1 }, 113), 0);
  const b = mastery(storage);
  assert.equal(a.earn({ kills: 32, stage: 1 }, 113), 1);
  assert.equal(b.earn({ kills: 32, stage: 1 }, 113), 0);
  const c = mastery(storage);
  assert.equal(c.earn({ kills: 19, stage: 1 }, 113), 0);
  assert.equal(c.earn({ kills: 38, stage: 2 }, 113), 0);
  assert.equal(c.stats().xp, 68);
  assert.equal(c.earn({ kills: 38, stage: 1 }, 114), 1);
  assert.equal(c.stats().xp, 106);
  assert.equal(c.earn({ kills: 38, stage: 2 }, 113), 0);
  assert.equal(c.stats().points, 3);
});
test("A funded skill tree requires roots and refunds entire branches for free", () => {
  const storage = store();
  const a = mastery(storage);
  assert.equal(a.learn(4), false);
  assert.equal(a.learn(1), true);
  assert.equal(a.learn(0), false);
  assert.equal(a.learn(6), false);
  for (let seed = 0; seed < 4; seed++) {
    a.earn({ kills: 930, stage: 20 }, seed);
    assert.equal(a.stats().level, [5, 6, 7, 8][seed]);
  }
  assert.equal(a.stats().xp, 6000);
  for (const id of [0, 4, 5, 6, 7, 3, 10]) assert.equal(a.learn(id), true);
  assert.equal(a.stats().points, 0);
  assert.equal(a.stats().goal, 0);
  const run = a.stats().ranks;
  const b = mastery(storage);
  assert.deepEqual(b.stats().ranks, run);
  assert.equal(b.refund(0), true);
  assert.equal(b.stats().points, 3);
  assert.equal(b.refund(0), false);
  assert.equal(b.refund(6), true);
  assert.equal(b.stats().points, 4);
  assert.equal(run[0], 1);
  assert.deepEqual(b.stats().ranks, [0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0]);
});
test("Corrupt or blocked storage leaves a playable tree", () => {
  const a = mastery(store("{"));
  assert.equal(a.stats().xp, 0);
  const b = mastery(
    store(
      JSON.stringify({
        xp: 50,
        ranks: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
        ledger: 4,
      }),
    ),
  );
  assert.equal(b.stats().points, 2);
  assert.equal(b.stats().ranks[4], 0);
  const c = mastery({
    getItem: () => null,
    setItem: () => {
      throw Error("denied");
    },
  });
  assert.equal(c.learn(3), true);
  c.earn({ kills: 1, stage: 2 }, 73);
  assert.equal(c.learn(11), true);
  assert.equal(c.stats().points, 0);
});
