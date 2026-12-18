import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { battle, fps, waveTicks } from "./sim.ts";

const wasm = readFileSync(new URL("engine.wasm", import.meta.url));
function game(seed = 42) {
  const sim = battle(wasm);
  sim.reset(seed);
  return sim;
}

test("A fresh knight is surrounded and sweeps and crits without input", () => {
  const sim = game();
  assert.ok(sim.read().enemies.length >= 20);
  let crit = false,
    cleave = false;
  for (let i = 0; i < 8 * fps; i++) {
    sim.advance();
    const s = sim.read();
    crit ||= s.effects.some((e) => e.value < 0);
    cleave ||= s.effects.some((e) => e.kind === 2);
  }
  assert.ok(crit && cleave);
  assert.ok(sim.read().kills >= 20);
});

test("Frost roots the whole pack, doubles Storm damage and cannot be spammed", () => {
  const frozen = game(),
    normal = game();
  const before = frozen.read();
  frozen.advance(1);
  normal.advance();
  assert.deepEqual(
    frozen.read().enemies.map((e) => e.radius),
    before.enemies.map((e) => e.radius),
  );
  assert.ok(frozen.read().enemies.every((e) => e.ice > 0));
  for (const sim of [frozen, normal]) sim.advance(2);
  const hits = (sim: ReturnType<typeof game>) =>
    sim
      .read()
      .effects.filter((e) => e.kind === 5)
      .map((e) => e.value);
  assert.equal(hits(frozen).length, 8);
  assert.deepEqual(
    hits(frozen),
    hits(normal).map((v) => 2 * v),
  );
  frozen.advance(1);
  assert.equal(frozen.read().cooldown[1], 10 * fps - 2);
  assert.ok(!frozen.read().effects.some((e) => e.kind === 4));
});

test("Meteor impacts the marked packs after a delay, even across a reload", () => {
  const sim = game();
  sim.advance(0);
  assert.equal(sim.read().effects.filter((e) => e.kind === 3).length, 3);
  assert.equal(sim.read().kills, 0);
  for (let i = 0; i < 6; i++) sim.advance();
  const copy = game(7);
  assert.ok(copy.restore(sim.save()));
  for (let i = 0; i < 6; i++) {
    sim.advance();
    copy.advance();
  }
  assert.deepEqual(copy.read(), sim.read());
  assert.equal(sim.read().effects.filter((e) => e.kind === 7).length, 3);
  assert.ok(sim.read().effects.some((e) => e.kind === 8 && e.target < 0));
});

test("Leveling suspends time, offers three distinct blessings and records only one choice", () => {
  const sim = game();
  for (let i = 0; i < 20 * fps; i++) sim.advance();
  const s = sim.read();
  assert.equal(s.level, 2);
  assert.equal(new Set(s.choices).size, 3);
  assert.ok(s.choices.every((n) => n >= 0 && n < 9));
  sim.advance(1);
  sim.choose(3);
  assert.deepEqual(sim.read(), s);
  const copy = game(7);
  assert.ok(copy.restore(sim.save()));
  assert.deepEqual(copy.read(), s);
  sim.choose(1);
  sim.choose(2);
  assert.equal(sim.read().ranks[s.choices[1]], 1);
  assert.equal(
    sim.read().ranks.reduce((a, b) => a + b),
    1,
  );
  sim.advance(3);
  assert.equal(sim.read().tick, s.tick + 1);
  assert.ok(copy.restore(sim.save()));
  assert.deepEqual(copy.read(), sim.read());
});

test("Heal restores health and absorbs incoming damage. Death stops time and reset clears the run", () => {
  const sim = game(1);
  let healed = false,
    absorbed = false;
  for (let i = 0; i < 150 * fps; i++) {
    const s = sim.read();
    if (!s.hp) break;
    if (s.choices[0] >= 0) sim.choose(0);
    if (!healed && s.hp < 220) {
      sim.advance(3);
      const after = sim.read();
      assert.equal(
        after.hp,
        Math.min(after.maxHp, s.hp + Math.floor(s.maxHp * 0.4)),
      );
      assert.equal(after.ward, 2 * fps);
      healed = true;
    } else sim.advance();
    absorbed ||= sim.read().effects.some((e) => e.kind === 9 && e.value === 0);
  }
  assert.ok(healed && absorbed);
  const end = sim.read();
  assert.equal(end.hp, 0);
  sim.advance(3);
  assert.deepEqual(sim.read(), end);
  sim.reset(42);
  assert.deepEqual(sim.read(), game().read());
});

test("Timed casts survive a boss wave and replay deterministically", () => {
  const sim = game(5);
  const kinds = new Set<number>();
  let defeated = false;
  for (let i = 0; i < 4 * waveTicks; i++) {
    const s = sim.read();
    assert.ok(s.hp > 0);
    if (s.choices[0] >= 0) sim.choose(0);
    for (const enemy of s.enemies) {
      kinds.add(enemy.kind);
      if (enemy.kind === 5) assert.equal(s.wave, 3);
    }
    defeated ||= s.effects.some((e) => e.target === -5);
    const skill =
      i % fps === 0
        ? [3, 1, 0, 2].find(
            (n) => s.cooldown[n] === 0 && (n !== 3 || s.hp < 0.7 * s.maxHp),
          )
        : undefined;
    sim.advance(skill);
  }
  assert.deepEqual([...kinds].sort(), [1, 2, 3, 4, 5]);
  assert.ok(defeated);
  assert.ok(sim.read().wave >= 4);
  const copy = game();
  assert.ok(copy.restore(sim.save()));
  assert.deepEqual(copy.read(), sim.read());
});

test("Malformed or impossible action journals cannot hang restoration", () => {
  const sim = game();
  const start = sim.save();
  for (const bad of [
    { ticks: -1 },
    { ticks: 10 ** 8 },
    { ticks: 900 },
    { ticks: 9, actions: [4] },
    { ticks: 9, actions: [1, 1] },
    { ticks: 2, actions: [9] },
  ])
    assert.equal(sim.restore({ ...start, ...bad }), false);
});
