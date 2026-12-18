import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  badgeCount,
  beamLane,
  centerRadius,
  dive,
  driveLength,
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
  assert.equal(s.charge, 1);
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

test("a precise pass earns charge that survives refits and drives the next lock", () => {
  const { s, f, e } = setup();
  for (const wave of [0, 1, 2, 3, 4, 5]) {
    f[F.age] = (wave + 1) * 140 - 1;
    const gate = passage(f, s);
    f[F.x] = gate.x + (wave === 0 ? centerRadius + 10 : 0);
    f[F.y] = gate.y;
    tick(s, e);
    assert.equal(s.charge, Math.min(3, wave));
  }
  assert.equal(s.phase, "refit");
  refit(s, f, 0);
  tick(s, e);
  assert.equal(s.charge, 3);
  assert.equal(s.overdrive, 0);
  f[F.age] = 80;
  f[F.x] = 810;
  f[F.y] = 330;
  tick(s, e);
  assert.equal(s.charge, 0);
  assert.equal(s.overdrive, driveLength);
  assert.equal(s.core, 538);
  s.overdrive = 1;
  tick(s, e);
  assert.equal(s.core, 537);
});

test("grazing a volley counts once and only a well-timed roll can earn charge through a shield", () => {
  for (const variant of ["near", "hit", "roll", "early", "shield", "far"]) {
    const { s, e, f } = setup();
    const x = variant === "near" ? 205 : variant === "far" ? 400 : 0;
    if (variant === "shield") f[F.shield] = 64;
    if (variant === "early") {
      tick(s, e, false, true);
      for (let i = 0; i < 15; i++) tick(s, e);
    }
    for (const p of [F.shots, F.shots + 6]) {
      f[p] = x;
      f[p + 2] = 120;
    }
    tick(s, e, false, variant === "roll");
    tick(s, e);
    tick(s, e);
    assert.equal(f[F.hull], variant === "hit" ? 5 : 6, variant);
    assert.equal(s.grazes, Number(variant === "near" || variant === "roll"), variant);
    assert.equal(s.charge, s.grazes);
  }
});

test("all six routes have distinct relay paths and mine openings on the visible grid", () => {
  const { f } = setup();
  const paths = new Set<string>();
  const minefields = new Set<string>();
  for (let route = 0; route < 6; route++) {
    const s = sortie(false, route);
    const path = [],
      gaps = [];
    for (s.wave = 0; s.wave < 6; s.wave++) {
      f[F.stage] = 1;
      f[F.age] = (s.wave + 1) * 140;
      const relay = passage(f, s);
      path.push([relay.x, relay.y]);
      f[F.stage] = 3;
      const gap = passage(f, s);
      assert.ok([-750, 0, 750].includes(gap.x));
      assert.equal(Math.abs(gap.y), 315);
      gaps.push([gap.x, gap.y]);
    }
    paths.add(JSON.stringify(path));
    minefields.add(JSON.stringify(gaps));
  }
  assert.equal(paths.size, 6);
  assert.equal(minefields.size, 6);
});

test("Elite shortens the approach, adds flak, and telegraphs the first double beam accurately", () => {
  const { e, f } = setup();
  const s = sortie(false, 3, true);
  const gate = passage(f, s);
  assert.ok(gate.duration < 140 && gate.r < 365);
  f[F.age] = 19;
  tick(s, e);
  assert.equal(s.shots, 3);
  s.phase = "refit";
  f[F.stage] = 3;
  s.kit.push("optics", "arc");
  refit(s, f, 0);
  f[F.age] = 23;
  tick(s, e);
  const lane = beamLane(s, f)!;
  assert.equal(lane.both, true);
  assert.equal(lane.ticks, 74);
  for (let i = 0; i < lane.ticks; i++) tick(s, e);
  assert.deepEqual(s.body, { x: lane.x, y: lane.y });
});

test("old checkpoints resume on the original route, invalid new fields are rejected", () => {
  const saved = JSON.parse(JSON.stringify(sortie()));
  for (const key of ["elite", "route", "charge", "overdrive", "grazes"]) delete saved[key];
  assert.ok(validSortie(saved, 1));
  assert.deepEqual(saved, sortie());
  assert.equal(validSortie({ ...saved, route: 6 }, 1), false);
  assert.equal(validSortie({ ...saved, charge: 4 }, 1), false);
  assert.equal(validSortie({ ...saved, overdrive: -1 }, 1), false);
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

test("Viper’s left battery leads the fighter while its right battery fires a fan", () => {
  const { s, e, f } = setup(2);
  s.phase = "refit";
  refit(s, f, 0);
  f[F.age] = 42;
  f[F.vx] = 20;
  tick(s, e);
  assert.equal(s.shots, 1);
  // With 59 ticks of flight remaining, the round should land ahead of the jet.
  const aim = f[F.shots] + 59 * f[F.shots + 3];
  assert.ok(Math.abs(aim - 480) < 60);
  f[F.age] = 97;
  tick(s, e);
  assert.equal(s.shots, 6);
  const first = F.shots + 6;
  const last = first + 4 * 6;
  assert.ok(f[first + 3] < f[last + 3]);
  assert.ok(f[first + 4] < f[last + 4]);
});

test("the fighter keeps steering and finishes its roll and Pulse while a carrier explodes", () => {
  const { s, e, f } = setup();
  s.phase = "refit";
  refit(s, f, 0);
  s.core = 1;
  f[F.age] = 80;
  f[F.x] = 800;
  f[F.y] = 320;
  s.overdrive = 50;
  tick(s, e, true, true);
  assert.equal(s.phase, "clear");
  assert.equal(s.roll, 28);
  for (let i = 0; i < 92; i++) fly(s, e, count, -100, 0, false, false);
  assert.ok(f[F.x] < 0);
  assert.equal(s.roll + s.overdrive + f[F.shield] + f[F.pulse], 0);
  assert.equal(f[F.transition], 20);
  assert.equal(f[F.stage], 1);
  for (let i = 0; i < 20; i++) tick(s, e);
  assert.equal(f[F.stage], 2);
  assert.equal(s.phase, "approach");
});
