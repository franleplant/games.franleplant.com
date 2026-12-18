import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { F, capacity, health, javascript, loads, reset, rust, type Engine } from "./sim.ts";
import { comparison, pilot, stats, summary } from "./bench.ts";

const bytes = readFileSync(new URL("engine.wasm", import.meta.url));
const count = loads[0];

function equalFlight(a: Engine, b: Engine, n: number) {
  const length = F.swarm + 6 * n;
  assert.deepEqual(a.data.subarray(0, length), b.data.subarray(0, length));
}

test("the shipped Wasm and JS agree through three carriers, collisions, pulse and victory", async () => {
  const a = await rust(bytes),
    b = javascript();
  const f = a.data;
  reset(f, count);
  reset(b.data, count);
  const stages = new Set<number>();
  let damaged = false;
  for (let i = 0; i < 4000 && !f[F.won]; i++) {
    pilot(a, count);
    pilot(b, count);
    stages.add(f[F.stage]);
    if (f[F.shield] === 90) damaged = true;
    if (i % 40 === 0) equalFlight(a, b, count);
  }
  assert.equal(f[F.won], 1);
  assert.ok(damaged);
  assert.deepEqual([...stages], [1, 2, 3]);
  assert.ok(f[F.score] > 20000);
  equalFlight(a, b, count);
});

test("mixed analog, keyboard and neutral input agree, and defeat stops time", async () => {
  const a = await rust(bytes),
    b = javascript();
  reset(a.data, count);
  reset(b.data, count);
  for (let t = 0; t < 3000; t++) {
    const dx = t < 50 ? 100 : t < 600 ? ((31 * t) % 201) - 100 : 0;
    const dy = t < 50 ? -100 : t < 600 ? ((67 * t) % 201) - 100 : 0;
    for (const e of [a, b]) e.step(count, dx, dy, Number(t === 163));
    if (t === 49) {
      assert.equal(a.data[F.x], 1160);
      assert.equal(a.data[F.y], -600);
    }
    if (t % 50 === 0) equalFlight(a, b, count);
  }
  assert.equal(a.data[F.hull], 0);
  assert.ok(a.data[F.tick] < 3000);
  equalFlight(a, b, count);
});

test("pulse clears flak, deals lock damage once and cannot fire while recharging", async () => {
  for (const engine of [await rust(bytes), javascript()]) {
    const f = engine.data;
    reset(f, count);
    for (let i = 0; i < 180; i++) pilot(engine, count);
    assert.equal(f[F.locked], 1);
    assert.ok(f[F.shots + 6 * 13 + 2] > 0);
    const hp = f[F.hp];
    engine.step(count, 0, 0, 1);
    assert.equal(f[F.hp], hp - 75);
    assert.equal(f[F.shots + 6 * 13 + 2], 0);
    engine.step(count, 0, 0, 1);
    assert.equal(f[F.cooldown], 359);
    assert.equal(f[F.hp], hp - 76);
    reset(f, count);
    assert.equal(f[F.hp], health(1));
    assert.equal(f[F.score], 0);
  }
});

test("both engines advance the last drone at maximum load", async () => {
  const a = await rust(bytes),
    b = javascript();
  assert.equal(capacity, loads.at(-1));
  for (const engine of [a, b]) {
    reset(engine.data, capacity);
    const tail = engine.data.at(-4);
    pilot(engine, capacity);
    assert.notEqual(engine.data.at(-4), tail);
  }
  equalFlight(a, b, capacity);
  assert.throws(() => reset(b.data, capacity + 1), RangeError);
});

test("comparison runs twice per engine and reports elapsed-time FPS and p95", async () => {
  const a = await rust(bytes),
    b = javascript(),
    bench = comparison(a, b, count);
  const passes: string[] = [];
  let results: ReturnType<typeof bench.next> = undefined;
  for (let i = 0; i < 1000 && !results; i++) {
    results = bench.next((e) => {
      if (e.data[F.tick] === 4) passes.push(e.name);
    });
  }
  assert.deepEqual(passes, [a.name, b.name, b.name, a.name]);
  assert.equal(results?.length, 2);
  assert.equal(bench.progress, 1);
  assert.equal(a.data[F.tick], 250);
  assert.equal(b.data[F.tick], 250);
  const measured = stats([2, 4], [...Array(18).fill(10), 20, 50]);
  assert.deepEqual(measured, { ms: 3, fps: 80, p95: 20 });
  assert.match(summary(3, 4), /^Wasm used 25%/);
  assert.match(summary(4, 3), /^JavaScript used 25%/);
  assert.match(summary(0, 1), /resolution/);
});
