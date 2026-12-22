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
    [30, 3],
    [38, 1],
    [68, 2],
    [98, 3],
    [106, 1],
    [133, 4],
    [148, 2],
    [198, 3],
    [206, 1],
    [247, 2],
    [285, 4],
    [300, 2],
    [336, 3],
  ],
  [
    [30, 2],
    [38, 1],
    [66, 3],
    [128, 1],
    [136, 2],
    [144, 1],
    [169, 3],
    [229, 1],
    [254, 4],
    [269, 2],
    [326, 3],
  ],
  [
    [30, 2],
    [76, 3],
    [84, 1],
    [115, 4],
    [131, 2],
    [181, 3],
    [189, 1],
    [215, 4],
    [247, 1],
    [255, 2],
    [300, 3],
  ],
  [
    [30, 3],
    [38, 1],
    [65, 2],
    [98, 3],
    [106, 1],
    [124, 4],
    [156, 2],
    [171, 3],
    [179, 1],
    [210, 2],
    [248, 4],
    [263, 3],
    [271, 1],
    [294, 2],
    [332, 4],
    [347, 3],
    [355, 1],
    [383, 2],
    [421, 4],
  ],
  [
    [30, 2],
    [73, 3],
    [88, 1],
    [125, 4],
    [157, 1],
    [165, 2],
    [212, 3],
    [261, 1],
    [286, 4],
    [302, 2],
    [337, 3],
  ],
  [
    [30, 2],
    [38, 1],
    [64, 3],
    [91, 1],
    [120, 2],
    [158, 4],
    [173, 2],
    [220, 3],
    [228, 1],
    [255, 4],
    [287, 2],
    [302, 3],
    [310, 1],
    [330, 4],
    [362, 2],
    [377, 3],
  ],
  [
    [30, 3],
    [38, 1],
    [64, 2],
    [101, 4],
    [116, 2],
    [173, 3],
    [181, 1],
    [210, 4],
    [241, 2],
    [256, 3],
    [264, 1],
    [289, 4],
    [320, 2],
    [335, 3],
    [343, 1],
    [374, 4],
    [405, 2],
    [420, 3],
  ],
  [
    [30, 3],
    [77, 4],
    [108, 1],
    [116, 2],
    [172, 3],
    [221, 4],
    [252, 1],
    [268, 3],
    [314, 4],
    [345, 1],
    [353, 2],
    [398, 3],
  ],
  [
    [82, 4],
    [113, 1],
    [121, 2],
    [129, 3],
    [186, 1],
    [210, 2],
    [225, 3],
    [233, 1],
    [263, 2],
    [300, 4],
    [315, 3],
    [364, 1],
    [388, 2],
    [403, 3],
    [411, 1],
    [435, 4],
    [468, 1],
    [484, 3],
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
    for (let n = 0; n < 640; n++) {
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
  assert.equal(award(8, 600, 0), 3);
  assert.equal(award(8, 601, 0), 2);
  assert.equal(award(8, 600, 1), 2);
  assert.equal(award(8, 601, 1), 1);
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
  const data = new Map([["ash:trial:2:2", old]]);
  const records = trialRecords({
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  });
  assert.equal(records.get(2), undefined);
  records.record(2, { time: 330, medal: 1 });
  assert.deepEqual(records.get(2), { time: 330, medal: 1 });
  assert.equal(data.get("ash:trial:2:2"), old);
  assert.ok(data.has("ash:trial:3:2"));
});
