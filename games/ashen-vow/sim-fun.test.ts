import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { simulate } from "./balance.ts";
import { battle, fps, fx, gate, outcome, type State } from "./sim.ts";

const runs = 32;
const bytes = readFileSync(new URL("engine.wasm", import.meta.url));

test("each Dash and Tide refund once per pack, even on four simultaneous kills", () => {
  const g = battle(bytes);
  g.advance(0);
  const dash = g.read();
  assert.equal(dash.kills, 4);
  assert.equal(dash.outcomes, outcome.dashReset);
  assert.equal(dash.cooldown[0], 24);
  g.reset(1);
  g.advance(2);
  g.advance(1);
  const tide = g.read();
  assert.equal(tide.outcomes, outcome.conduit);
  assert.ok(!tide.effects.some((e) => e.kind === fx.parry));
  assert.equal(tide.cooldown[2], 102 - 1 - 51);
});

test("Overload splashes dry arrivals and refunds both Dash and Tide in a duel", () => {
  const g = battle(bytes);
  g.advance(1);
  for (let i = 0; i < 34; i++) g.advance();
  const dry = g.read().enemies.filter((e) => !e.soaked && e.x <= 665);
  // A dry Bolt only hits one primary. Two dry victims require a splash.
  g.advance(2);
  const strikes = g.read().effects.filter((e) => e.kind === fx.bolt);
  assert.ok(
    dry.filter((e) => strikes.some((hit) => hit.id === e.id)).length >= 2,
  );

  g.startTrial(0);
  for (let i = 0; i < 65; i++) g.advance();
  g.advance(0);
  g.advance(1);
  assert.equal(g.read().outcomes, outcome.conduit);
  g.advance(2);
  const detonation = g.read();
  assert.equal(detonation.outcomes, outcome.overload);
  assert.deepEqual(
    [...detonation.cooldown],
    [60 - 2 - 24, 90 - 1 - 36, 102, 0],
  );
  assert.ok(detonation.effects.some((e) => e.kind === fx.break));
});

test("a Bloom block shocks the pack, adds charge and refunds other spells once", () => {
  const g = battle(bytes);
  g.reset(5);
  g.advance(2);
  g.advance(1);
  g.advance(3);
  let blocks = 0;
  while (g.read().shield) {
    const before = g.read();
    g.advance();
    const after = g.read();
    if (!(after.outcomes & outcome.blossom)) continue;
    blocks++;
    assert.ok(after.effects.some((e) => e.kind === fx.hit && !e.damage));
    assert.ok(
      after.effects.filter((e) => e.kind === fx.reflect && e.damage).length >=
        2,
    );
    assert.ok(after.charge >= before.charge + 18);
    assert.ok(before.cooldown[1] > 32);
    for (let i = 0; i < 4; i++) {
      const refund = i === 3 ? 0 : Math.round((before.duration[i] * 35) / 100);
      assert.equal(
        after.cooldown[i],
        Math.max(0, before.cooldown[i] - 1 - refund),
      );
    }
  }
  assert.equal(blocks, 1);
});

function metrics() {
  return {
    ticks: 0,
    casts: 0,
    drought: 0,
    longest: 0,
    signatures: 0,
    overloads: 0,
    resets: 0,
    counters: 0,
    formations: 0,
    kinds: 0,
    roads: 0,
  };
}
type Metrics = ReturnType<typeof metrics>;
function sample(m: Metrics, s: State, tideBolt: boolean) {
  m.ticks++;
  if (s.coreCast >= 0) m.casts++;
  m.drought = s.cooldown.every((cd) => cd > 0) ? m.drought + 1 : 0;
  m.longest = Math.max(m.longest, m.drought);
  if (s.effects.some((e) => e.kind >= fx.fury && e.kind <= fx.storm))
    m.signatures++;
  if (tideBolt) m.overloads++;
  if (s.outcomes & outcome.dashReset) m.resets++;
  if (s.outcomes & outcome.blossom) m.counters++;
}

// Play through defeat with the real input clock and no mastery points,
// checkpoints, memory writes or retries. Include quiet approaches and KOs.
function play(seed: number) {
  const all = metrics(),
    early = metrics(),
    middle = metrics(),
    late = metrics(),
    bosses = metrics();
  let previous = all,
    stage = 0,
    lastCaptain = 0;
  const kinds = new Set<number>();
  const drenched = new Map<number, number>();
  const result = simulate(seed, "chain", 4 * 60 * 60, (s) => {
    if (!s.tick) return;
    const road = s.stage === 1 ? early : s.stage < 4 ? middle : late;
    const section = s.travel === gate ? bosses : road;
    if (previous !== section) section.drought = 0;
    previous = section;
    if (stage !== s.stage) {
      stage = s.stage;
      kinds.clear();
      drenched.clear();
      road.roads++;
      all.roads++;
    }
    // Count captains once even when frozen, or routed on the first tell.
    const captain =
      s.effects.find((e) => e.kind === fx.rout && e.target > 0)?.id ??
      s.enemies.find((e) => e.id === e.leader && e.tell)?.id;
    if (captain && captain !== lastCaptain) {
      lastCaptain = captain;
      road.formations++;
      all.formations++;
    }
    // Attribute only actual Tide setups, excluding rain and Starfall.
    const tideBolt =
      !!(s.outcomes & outcome.overload) &&
      s.effects.some(
        (e) => e.kind === fx.bolt && (drenched.get(e.id) ?? 0) > s.tick,
      );
    for (const e of s.enemies) {
      if (section === road && !kinds.has(e.kind)) {
        kinds.add(e.kind);
        road.kinds++;
        all.kinds++;
      }
      if (!e.soaked) drenched.delete(e.id);
      else if (s.coreCast === 1 && e.soaked === 120)
        drenched.set(e.id, s.tick + e.soaked);
    }
    sample(all, s, tideBolt);
    sample(section, s, tideBolt);
  });
  assert.ok(!result.alive, "unfinished seed " + seed);
  assert.ok(
    result.gates >= 9,
    "all nine keepers must be beatable on seed " + seed,
  );
  assert.ok(result.peak <= 0.48);
  assert.ok(all.casts * 60 * fps >= 20 * all.ticks);
  assert.ok(all.signatures >= 2);
  assert.ok(late.overloads >= late.roads && late.resets >= late.roads);
  assert.ok(late.counters >= late.roads / 4);
  assert.ok(bosses.overloads && bosses.resets && bosses.counters);
  assert.ok(result.signatures.every((n) => n > 0));
  return { all, early, middle, late, bosses, gates: result.gates };
}

function summary(label: string, samples: Metrics[]) {
  const total = (key: keyof Metrics) =>
    samples.reduce((sum, m) => sum + m[key], 0);
  const mean = (key: keyof Metrics) => total(key) / samples.length;
  return {
    section: label,
    "casts/min": (60 * fps * total("casts")) / total("ticks"),
    "max drought s": mean("longest") / fps,
    "ults/run": mean("signatures"),
    "Tide→Bolt/run": mean("overloads"),
    "resets/run": mean("resets"),
    "counters/run": mean("counters"),
    "formations/run": mean("formations"),
    "formations/road": total("formations") / (total("roads") || 1),
    "kinds/road": total("kinds") / (total("roads") || 1),
  };
}

test("Monte Carlo • core skill pace, combo chains and escalation through endless play", () => {
  // Deterministic full-width seeds keep failures reproducible.
  const results = Array.from({ length: runs }, (_, i) =>
    play(Math.imul(i + 1, 0x9e3779b9) >>> 0),
  );
  const early = summary(
      "Road 1",
      results.map((r) => r.early),
    ),
    middle = summary(
      "Roads 2–3",
      results.map((r) => r.middle),
    ),
    late = summary(
      "Roads 4+",
      results.map((r) => r.late),
    ),
    bosses = summary(
      "Boss duels",
      results.map((r) => r.bosses),
    ),
    all = summary(
      "Full run",
      results.map((r) => r.all),
    );
  const rows = [early, middle, late, bosses, all];
  const interval =
    results.reduce((sum, r) => sum + r.all.ticks, 0) /
    fps /
    (runs * all["ults/run"]);
  const gates = results.map((r) => r.gates);
  console.table(
    rows.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([k, v]) => [
          k,
          typeof v === "number" ? v.toFixed(2) : v,
        ]),
      ),
    ),
  );
  console.log(
    runs,
    "runs, gates cleared",
    Math.min(...gates),
    "to",
    Math.max(...gates),
    "seconds/ultimate",
    interval.toFixed(2),
  );
  for (const row of rows) {
    assert.ok(row["casts/min"] >= 20, row.section);
    assert.ok(row["max drought s"] < 2, row.section);
  }
  assert.ok(interval >= 18 && interval <= 25);
  for (const key of ["casts/min", "formations/road", "kinds/road"] as const)
    assert.ok(late[key] > early[key], key);
});
