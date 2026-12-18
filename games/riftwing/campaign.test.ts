import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  badgeCount,
  beamLane,
  dive,
  fly,
  maxHull,
  passage,
  refit,
  sortie,
  targets,
  unlocked,
  validSortie,
  vulnerable,
  type Sortie,
} from "./campaign.ts";
import { clamp, F, javascript, reset, rust, type Engine } from "./sim.ts";

const bytes = readFileSync(new URL("engine.wasm", import.meta.url));
const count = 2048;
function setup(stage = 1) {
  const e = javascript(),
    s = sortie(),
    f = e.data;
  reset(f, count);
  f[F.stage] = stage;
  if (stage >= 2) s.kit.push("optics");
  if (stage >= 3) s.kit.push("arc");
  return { e, s, f };
}
function tick(s: Sortie, e: Engine, pulse = false, roll = false) {
  fly(s, e, count, 0, 0, pulse, roll);
}
function pilot(s: Sortie, e: Engine, n: number) {
  const f = e.data;
  if (s.phase === "refit") refit(s, f, 0);
  const goal =
    s.phase === "approach" && (f[F.stage] !== 2 || s.cache)
      ? passage(f, s)
      : (targets(s, f).find((t) => t.hp) ?? s.body);
  const lane = beamLane(s, f);
  const roll = lane?.ticks === 7 || dive(f)?.ticks === 8;
  fly(
    s,
    e,
    n,
    clamp(goal.x - f[F.x], 100),
    clamp(goal.y - f[F.y], 100),
    s.counter || !!f[F.locked],
    roll,
  );
}

test("each combat phase and reward agrees across engines and drone densities", async () => {
  const a = await rust(bytes),
    b = javascript();
  const left = sortie(),
    right = sortie();
  reset(a.data, count);
  reset(b.data, 16384);
  const phases = new Set<string>();
  for (let i = 0; i < 12000 && !a.data[F.won] && a.data[F.hull]; i++) {
    const level = a.data[F.stage];
    phases.add(left.phase + level);
    if (i % 60 === 0 || left.phase === "refit") {
      assert.ok(validSortie(JSON.parse(JSON.stringify(left)), level));
      assert.deepEqual(left, right);
      assert.deepEqual(a.data.slice(0, F.swarm), b.data.slice(0, F.swarm));
    }
    pilot(left, a, count);
    pilot(right, b, 16384);
  }
  assert.equal(phases.size, 12);
  assert.equal(a.data[F.won], 1);
  assert.deepEqual(left, right);
  assert.deepEqual(a.data.slice(0, F.swarm), b.data.slice(0, F.swarm));
  assert.equal(left.rescued, 6);
  assert.ok(badgeCount(left.marks) >= 6);
  assert.ok(unlocked(left.marks));
  assert.ok(!unlocked([3, 3, 0]));
  assert.ok(unlocked([7, 3, 0]));
});

test("the last missed mine counts as a hit even when a bonus repairs the damage", () => {
  const { e, s, f } = setup(3);
  f[F.age] = 995;
  s.wave = 5;
  s.successes = 5;
  f[F.x] = 800;
  f[F.y] = -300;
  tick(s, e);
  assert.equal(s.hits, 1);
  assert.equal(f[F.hull], 6);
  assert.equal(s.phase, "refit");
  assert.equal(s.marks[2], 2);
  const score = f[F.score];
  tick(s, e);
  tick(s, e);
  assert.equal(f[F.score], score);
  refit(s, f, 1);
  refit(s, f, 2);
  assert.deepEqual(s.kit, ["optics", "arc", "slip"]);
  assert.equal(s.phase, "boss");
  assert.equal(validSortie({ ...s, kit: ["slip", "optics", "arc"] }, 3), false);
});

test("an early double intercept creates a recoverable supply crate instead of an empty target", () => {
  const { e, s, f } = setup(2);
  f[F.age] = 120;
  s.wing = [1, 0];
  const [target] = targets(s, f);
  f[F.x] = target.x;
  f[F.y] = target.y;
  tick(s, e);
  assert.ok(s.cache);
  assert.equal(vulnerable(s, f), false);
  f[F.age] = 339;
  f[F.x] = s.spot.x;
  f[F.y] = s.spot.y;
  f[F.hull] = 4;
  f[F.cooldown] = 150;
  tick(s, e);
  assert.equal(s.cache, false);
  assert.equal(f[F.hull], 5);
  assert.equal(f[F.cooldown], 0);
  assert.equal(s.rescued, 1);
});

test("a telegraphed beam never changes axis when Leviathan crosses half health", () => {
  const { e, s, f } = setup(3);
  s.phase = "refit";
  refit(s, f, 0);
  f[F.age] = 98;
  s.core = 341;
  f[F.x] = 600;
  f[F.y] = -300;
  s.cross = { x: 0, y: -300 };
  tick(s, e);
  assert.ok(s.core <= 340);
  assert.equal(beamLane(s, f)?.horizontal, false);
  assert.equal(f[F.hull], 6);
  f[F.age] = 253;
  tick(s, e);
  assert.equal(beamLane(s, f)?.both, true);
  assert.equal(beamLane(s, f)?.ticks, 74);
  f[F.age] = 355;
  tick(s, e);
  assert.equal(beamLane(s, f)?.ticks, 74);
});

test("roll dodges a beam and has a cooldown, Last stand prevents only one fatal hit", () => {
  const { e, s, f } = setup(3);
  s.phase = "refit";
  refit(s, f, 2);
  f[F.hull] = 1;
  f[F.age] = 97;
  tick(s, e, false, true);
  assert.equal(f[F.hull], 1);
  assert.equal(s.reserve, true);
  tick(s, e, false, true);
  assert.equal(s.roll, 27);
  f[F.shield] = 0;
  tick(s, e);
  assert.equal(f[F.hull], 3);
  assert.equal(s.reserve, false);
  f[F.shield] = 0;
  f[F.hull] = 1;
  tick(s, e);
  assert.equal(f[F.hull], 0);
});

test("a timed counter pierces armour and repairs hull, Pulse scores actual damage", () => {
  const { s, e, f } = setup();
  s.phase = "refit";
  refit(s, f, 2);
  f[F.hull] = 3;
  f[F.shots + 2] = 600;
  tick(s, e, true);
  assert.equal(s.perfect, 1);
  assert.equal(s.core, 440);
  assert.equal(f[F.hull], 4);
  assert.equal(f[F.score], 1350);
  f[F.cooldown] = 0;
  f[F.age] = 120;
  f[F.x] = 840;
  f[F.y] = 270;
  tick(s, e, true);
  assert.equal(f[F.score], 2100);
  assert.equal(s.core, 365);
  assert.equal(maxHull(sortie(true)), 4);
});

test("clearing the Viper batteries stops their attacks and opens the core", () => {
  const { s, e, f } = setup(2);
  s.phase = "refit";
  refit(s, f, 0);
  f[F.age] = 39;
  tick(s, e);
  s.wing = [1, 1];
  s.selected = 0;
  s.focus = 1;
  const [gun] = targets(s, f);
  f[F.x] = gun.x;
  f[F.y] = gun.y;
  assert.equal(vulnerable(s, f), false);
  tick(s, e);
  assert.deepEqual(s.wing, [0, 0]);
  assert.equal(vulnerable(s, f), true);
  for (let i = 0; i < 6; i++) tick(s, e);
  for (let i = F.shots; i < F.leaders; i += 6) assert.equal(f[i + 2], 0);
});
