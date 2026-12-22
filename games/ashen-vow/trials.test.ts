import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bossNames, battle, canCast, canFox, fx, gate } from "./sim.ts";
import { attempt, award, trialRecords } from "./trials.ts";

const bytes = readFileSync(new URL("engine.wasm", import.meta.url));

// Real controls. Each pair identifies the tick just before a tap and
// its key (1–7). Retaps use the same keys as their corresponding spell.
const routes: [number, number][][] = [
  [
    [72, 2],
    [87, 3],
    [128, 4],
    [143, 3],
    [196, 1],
    [228, 4],
    [244, 3],
  ],
  [
    [68, 4],
    [83, 3],
    [130, 1],
    [185, 4],
    [217, 1],
    [233, 3],
  ],
  [
    [66, 1],
    [121, 4],
    [136, 3],
    [182, 1],
    [214, 4],
    [230, 3],
  ],
  [
    [69, 2],
    [84, 3],
    [130, 4],
    [162, 1],
    [177, 3],
    [226, 2],
    [258, 4],
    [273, 3],
  ],
  [
    [63, 1],
    [79, 3],
    [118, 4],
    [150, 1],
    [165, 3],
    [203, 1],
    [235, 4],
    [250, 3],
  ],
  [
    [66, 4],
    [81, 3],
    [128, 2],
    [160, 4],
    [175, 3],
    [213, 1],
    [245, 4],
    [260, 3],
  ],
  [
    [68, 2],
    [99, 4],
    [114, 3],
    [166, 1],
    [197, 4],
    [212, 3],
    [256, 4],
    [287, 1],
    [302, 3],
  ],
  [
    [64, 1],
    [95, 4],
    [110, 3],
    [152, 4],
    [177, 1],
    [192, 3],
    [235, 4],
    [266, 1],
    [281, 3],
  ],
  [
    [69, 4],
    [100, 1],
    [115, 3],
    [150, 1],
    [181, 4],
    [196, 3],
    [236, 2],
    [267, 4],
    [282, 3],
  ],
];

test("All nine keepers can be cleared cleanly for gold with human-spaced inputs", () => {
  const g = battle(bytes);
  assert.equal(routes.length, bossNames.length);
  for (const [id, keys] of routes.entries()) {
    g.startTrial(id);
    const run = attempt(id);
    let seals = 0,
      used = 0;
    const first = g.read();
    assert.equal(first.bossId, id);
    assert.equal(first.stage, id + 1);
    assert.equal(first.charge, 100);
    assert.ok(first.travel < gate);
    for (let n = 0; n < 480; n++) {
      const s = g.read();
      let cast = -1;
      const input = keys[used];
      if (input?.[0] === n) {
        const key = input[1] - 1;
        cast = canFox(s) && s.foxSlot === key ? 7 : key;
        assert.ok(canCast(s, cast), bossNames[id] + " tick " + n);
        used++;
      }
      g.advance(cast);
      const state = g.read();
      run.step(state);
      seals += state.effects.filter((e) => e.kind === fx.break).length;
      assert.ok(state.hp > 0, bossNames[id]);
      assert.equal(state.xp, 0);
      assert.equal(state.bank, 0);
    }
    assert.equal(used, keys.length);
    assert.equal(seals, 2);
    assert.equal(run.hits, 0);
    assert.equal(run.medal, 3, bossNames[id]);
    assert.equal(run.time, run.victory - 30);
    assert.equal(g.read().stage, id + 1);
    assert.equal(g.read().enemies.length, 0);
  }
});

test("Every trial punishes idle play. Retry resets all damage and road progress stays independent", () => {
  const g = battle(bytes);
  g.reset(13);
  g.advance(1);
  const original = g.save(),
    previous = g.read();
  assert.throws(() => g.startTrial(11), RangeError);
  for (let id = 0; id < bossNames.length; id++) {
    g.startTrial(id);
    const first = g.read();
    for (let t = 0; t < 30; t++) g.advance(0);
    assert.equal(g.read().dash, 0);
    assert.equal(g.read().travel, gate);
    for (let t = 30; t < 500; t++) g.advance();
    assert.equal(g.read().hp, 0);
    if (id === 8) assert.ok(g.read().charge < 100); // Eclipse drains charge.
    assert.throws(() => g.save(), /checkpoint/);
    g.startTrial(id);
    assert.deepEqual(g.read(), first);
  }
  assert.equal(g.restore(original), true);
  assert.deepEqual(g.read(), previous);
});

test("Gold requires both speed and no hits. Blocks and healed damage are distinguished", () => {
  assert.equal(award(8, 360, 0), 3);
  assert.equal(award(8, 361, 0), 2);
  assert.equal(award(8, 360, 1), 2);
  assert.equal(award(8, 361, 1), 1);
  const run = attempt(8);
  const blocked = { kind: fx.hit, damage: 0, id: 0, target: 6, x: 234 };
  run.step({ effects: [blocked], hp: 80, tick: 45, travel: gate });
  assert.equal(run.hits, 0);
  run.step({
    effects: [{ ...blocked, damage: 14 }],
    hp: 66,
    tick: 90,
    travel: gate,
  });
  run.step({
    effects: [{ ...blocked, kind: fx.reflect, damage: 15, target: -6 }],
    hp: 80,
    tick: 155,
    travel: gate,
  });
  assert.equal(run.hits, 1);
  assert.equal(run.time, 110);
  assert.equal(run.medal, 2);
});

test("Personal records preserve best time and medal independently, even if local storage fails", () => {
  const data = new Map<string, string>();
  const store = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
  const records = trialRecords(store);
  records.record(1, { time: 305, medal: 3 });
  records.record(1, { time: 250, medal: 2 });
  const reopened = trialRecords(store);
  assert.deepEqual(reopened.get(1), { time: 250, medal: 3 });
  assert.equal(reopened.get(2), undefined);
  data.set("ash:trial:2:1", '{"time": -14,"medal":11}');
  assert.deepEqual(reopened.get(1), { time: 250, medal: 3 });
  const broken = trialRecords({
    getItem: () => {
      throw Error();
    },
    setItem: () => {
      throw Error();
    },
  });
  broken.record(1, { time: 310, medal: 1 });
  assert.deepEqual(broken.get(1), { time: 310, medal: 1 });
});

test("Medals won under the earlier rules stay on disk and never count as current ones", () => {
  const old = '{"time":240,"medal":3}';
  const data = new Map([["ash:trial:1:2", old]]);
  const records = trialRecords({
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  });
  assert.equal(records.get(2), undefined);
  records.record(2, { time: 330, medal: 1 });
  assert.deepEqual(records.get(2), { time: 330, medal: 1 });
  assert.equal(data.get("ash:trial:1:2"), old);
  assert.ok(data.has("ash:trial:2:2"));
});
