import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Fight, start } from "./combat.ts";
import { FightClock, interval } from "./clock.ts";

const still = { x: 0, z: 0 };
function replay(stage: number, mode: string) {
  const f = new Fight(
    {
      ...start(false, mode === "endless", 4223),
      stage,
      duel: mode === "duel",
      memory: mode === "memory",
    },
    { x: 9, z: 5.48 },
  );
  const trace = createHash("sha256");
  let red = 0,
    gold = 0;
  for (let tick = 0; tick < 3600 && f.result === "fight"; tick++) {
    gold = f.canParry ? gold + 1 : 0;
    red = f.danger ? red + 1 : 0;
    if (gold === 18) f.parry();
    if (red === 20) f.evade({ x: f.hero.x + (f.hero.x > 0 ? -4 : 4), z: f.hero.z });
    const move =
      mode === "endless"
        ? {
            x: tick % 900 < 450 ? 0.3 : -0.41,
            z: tick % 480 < 240 ? 0.84 : -0.92,
          }
        : still;
    if (tick % 41 === 0 && !f.dash && !f.buffered && (!f.rival || f.rival.stun) && !f.danger) {
      if (f.run.charge >= f.cost && (!f.storm || f.storm.charge > 0)) f.burst();
      else {
        f.begin();
        const w = f.storm;
        const n = w ? (w.exposed ? 1 : w.groundable ? 3 : 2) : f.rival || f.boss?.stun ? 1 : 4;
        // Take the live entry side in the Stormcoil duel. Repeating a
        // neutral hold is covered separately by the blind cadence tests.
        const aim = w?.directed ? { x: w.side === "right" ? 1 : -1, z: 0 } : move;
        for (let i = 0; i < n; i++) f.auto(aim);
        f.release();
      }
    }
    f.tick(interval, move);
    // Quantize below a tenth of a millimetre. Rust and JS libm may
    // differ in the last few bits of a bearing or square root.
    const xy = (p: typeof still) => [Math.round(p.x * 10000), Math.round(p.z * 10000)];
    trace.update(
      JSON.stringify([
        tick,
        xy(f.hero),
        f.result,
        f.run.life,
        f.run.score,
        f.run.charge,
        f.combo,
        f.chain,
        f.parries,
        f.damageTaken,
        f.wave,
        f.secondPhase,
        f.marks,
        f.events.map((e) => e.kind),
        f.units.map((u) => [u.id, u.hp, xy(u)]),
        f.bolts.map(xy),
      ]),
    );
    f.events.length = 0;
  }
  if (mode === "duel" && stage === 1) assert.equal(f.result, "clear");
  if (!stage && (mode === "duel" || mode === "campaign")) {
    // Both stationary routes still clear through deliberate double parries.
    assert.equal(f.result, "clear");
    assert.equal(f.damageTaken, 0);
    assert.equal(f.backcut.landed, 0);
    assert.equal(f.parries, mode === "duel" ? 7 : 3);
  }
  return trace.digest("hex");
}

const cases: [number, string, string][] = [
  // Scores include counters on contact and clear bonuses. Renewable
  // summons never advance the scored chain. The first and third trials
  // exercise the shared guard and its reaction to isolated cuts.
  // Round two's paired draw starts at tick 343 and lasts 910 ms.
  [0, "duel", "6bc232ba04400e9cf18b589d958bc737d932c47cad1e14bec2c15b72926072a6"],
  [1, "duel", "9c27f30af2cde34e20890146b4a460e2c347cd1ceb70738e240ee65ddd01047f"],
  [4, "duel", "2fda64d98b42f9a63464e4eeeca5b6f983850a17ae02d0ca68212046975522d8"],
  // The returning Fox commits both swords at tick 603 in wave three.
  [0, "campaign", "40bc187acfe057782ed6497a4fbd92e0d68a5f5290d5311fc5788f3458a1682d"],
  [2, "campaign", "e770344b1cb720ae2062e82b48bcb0d940b12ddf70e56d9e3fcc1b1ec24445a2"],
  // The endless trace includes partial stick deflections and full diagonals.
  [5, "endless", "38ab05902c8019e51162d82dc67508e490b8d6d0493d179b6a0ff120d42d9b83"],
  [0, "memory", "04ce60a79c888f7f500b759438410a196a3a8176e17f9aca88b8b21ea12d64b8"],
];
for (const [stage, mode, digest] of cases)
  test(`120 Hz replay of ${mode} stage ${stage} matches its reference trace`, () => {
    const hash = replay(stage, mode);

    assert.equal(hash, digest);
  });

test("display cadence leaves fixed-tick movement and timer expiry unchanged", () => {
  const run = (fps: number) => {
    const f = new Fight(start(false, false, 112), { x: 9, z: 5.48 });
    const clock = new FightClock();
    for (let i = 0; i < fps * 3; i++) {
      clock.advance(f, 1 / fps, {
        x: i < fps ? 1 : -1,
        z: i < fps * 2 ? -0.28 : 0.18,
      });
      const sample = { ...f.hero };
      clock.interpolate(sample, 0);
    }
    return [f.time, f.hero, f.units, f.run, f.events];
  };
  const reference = run(60);
  for (const fps of [30, 90, 120, 144]) assert.deepEqual(run(fps), reference);
});
